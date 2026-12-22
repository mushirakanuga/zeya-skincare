'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const ROOT_DIR = __dirname;
const DEFAULT_PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE = 'zeya_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX = 25;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

/* ==========================================================================
   Password Encryption (scrypt + 16-byte random salt + timingSafeEqual)
   ========================================================================== */
function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`scrypt:${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

function verifyPassword(password, storedHash) {
  return new Promise((resolve, reject) => {
    if (typeof storedHash !== 'string') return resolve(false);
    const parts = storedHash.split(':');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return resolve(false);

    const [, salt, keyHex] = parts;
    const expectedBuffer = Buffer.from(keyHex, 'hex');

    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) return reject(err);
      if (derivedKey.length !== expectedBuffer.length) return resolve(false);
      resolve(crypto.timingSafeEqual(derivedKey, expectedBuffer));
    });
  });
}

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/* ==========================================================================
   SQLite Database & Schema
   ========================================================================== */
function initDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      skin_type TEXT NOT NULL DEFAULT 'Normal',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      user_agent TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
  `);
  return db;
}

/* ==========================================================================
   HTTP & Cookie Helpers
   ========================================================================== */
function getAllowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return null;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return origin;
  }
  return null;
}

function sendJson(res, statusCode, payload, extraHeaders = {}, req = null) {
  const body = JSON.stringify(payload);
  const corsOrigin = req ? getAllowedOrigin(req) : null;
  const corsHeaders = corsOrigin
    ? {
        'Access-Control-Allow-Origin': corsOrigin,
        'Access-Control-Allow-Credentials': 'true',
        Vary: 'Origin'
      }
    : {};
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...corsHeaders,
    ...extraHeaders
  });
  res.end(body);
}

function parseCookies(req) {
  const header = req.headers.cookie;
  const cookies = {};
  if (!header) return cookies;

  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function buildSessionCookie(token, maxAgeSec, req) {
  const isHttps = req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket && req.socket.encrypted);
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAgeSec}`
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function readJsonBody(req, maxBytes = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON payload');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sanitizeUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    skinType: row.skin_type,
    createdAt: row.created_at
  };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VALID_SKIN_TYPES = new Set([
  'Normal',
  'Dry & Dehydrated',
  'Sensitive & Reactive',
  'Combination',
  'Barrier-Compromised'
]);

/* ==========================================================================
   Server Factory (Reusable in production & automated tests)
   ========================================================================== */
function createApp(options = {}) {
  const dbPath = options.dbPath || path.join(ROOT_DIR, 'data', 'zeya.db');
  const db = initDatabase(dbPath);
  const rateBuckets = new Map();

  const stmtInsertUser = db.prepare(
    'INSERT INTO users (name, email, password_hash, skin_type, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  const stmtFindUserByEmail = db.prepare(
    'SELECT id, name, email, password_hash, skin_type, created_at FROM users WHERE email = ?'
  );
  const stmtUpdateProfile = db.prepare(
    'UPDATE users SET name = ?, skin_type = ? WHERE id = ?'
  );
  const stmtFindUserById = db.prepare(
    'SELECT id, name, email, skin_type, created_at FROM users WHERE id = ?'
  );
  const stmtInsertSession = db.prepare(
    'INSERT INTO sessions (id, user_id, expires_at, created_at, user_agent) VALUES (?, ?, ?, ?, ?)'
  );
  const stmtFindSession = db.prepare(`
    SELECT s.id AS session_id, s.expires_at, u.id, u.name, u.email, u.skin_type, u.created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.id = ?
  `);
  const stmtDeleteSession = db.prepare('DELETE FROM sessions WHERE id = ?');
  const stmtPruneExpiredSessions = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');

  stmtPruneExpiredSessions.run(Date.now());

  function checkRateLimit(req) {
    if (options.disableRateLimit) return true;
    const ip = req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = rateBuckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
      return true;
    }
    bucket.count += 1;
    return bucket.count <= RATE_LIMIT_MAX;
  }

  function createSessionForUser(userId, req) {
    const now = Date.now();
    stmtPruneExpiredSessions.run(now);
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = now + SESSION_TTL_MS;
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 200);
    stmtInsertSession.run(tokenHash, userId, expiresAt, now, userAgent);
    return { rawToken, expiresAt };
  }

  function getAuthenticatedSession(req) {
    const cookies = parseCookies(req);
    const rawToken = cookies[SESSION_COOKIE];
    if (!rawToken) return null;

    const tokenHash = hashSessionToken(rawToken);
    const row = stmtFindSession.get(tokenHash);
    if (!row) return null;

    if (row.expires_at <= Date.now()) {
      stmtDeleteSession.run(tokenHash);
      return null;
    }

    return {
      tokenHash,
      expiresAt: row.expires_at,
      user: sanitizeUser(row)
    };
  }

  function serveStatic(reqPath, res) {
    let relative = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
    try {
      relative = decodeURIComponent(relative);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    // Block access to backend, database, tests, or hidden files
    const blockedPrefixes = ['data/', 'data\\', 'tests/', 'tests\\', 'server.js', 'package.json'];
    const normalized = path.normalize(relative);
    if (
      normalized.startsWith('..') ||
      path.isAbsolute(normalized) ||
      normalized.startsWith('.') ||
      blockedPrefixes.some((p) => normalized.toLowerCase().startsWith(p))
    ) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const fullPath = path.join(ROOT_DIR, normalized);
    if (!fullPath.startsWith(ROOT_DIR + path.sep) && fullPath !== ROOT_DIR) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    fs.stat(fullPath, (statErr, stats) => {
      if (statErr || !stats.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(fullPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff'
      });
      fs.createReadStream(fullPath).pipe(res);
    });
  }

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    try {
      // Handle CORS preflight for local dev servers (e.g. VS Code Live Server)
      if (req.method === 'OPTIONS' && pathname.startsWith('/api/')) {
        const corsOrigin = getAllowedOrigin(req);
        const headers = corsOrigin
          ? {
              'Access-Control-Allow-Origin': corsOrigin,
              'Access-Control-Allow-Credentials': 'true',
              'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
              'Access-Control-Allow-Headers': 'Content-Type',
              Vary: 'Origin'
            }
          : {};
        res.writeHead(204, headers);
        res.end();
        return;
      }

      // POST /api/auth/register
      if (req.method === 'POST' && pathname === '/api/auth/register') {
        if (!checkRateLimit(req)) {
          return sendJson(res, 429, { error: 'Too many authentication attempts. Please try again shortly.' }, {}, req);
        }

        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const skinType = VALID_SKIN_TYPES.has(body.skinType) ? body.skinType : 'Normal';

        if (name.length < 2 || name.length > 80) {
          return sendJson(res, 400, { error: 'Please enter your full name (2–80 characters).' }, {}, req);
        }
        if (!EMAIL_REGEX.test(email) || email.length > 160) {
          return sendJson(res, 400, { error: 'Please enter a valid email address.' }, {}, req);
        }
        if (password.length < 8 || password.length > 128) {
          return sendJson(res, 400, { error: 'Password must be between 8 and 128 characters.' }, {}, req);
        }

        const existing = stmtFindUserByEmail.get(email);
        if (existing) {
          return sendJson(res, 409, { error: 'An account with this email address already exists.' }, {}, req);
        }

        const passwordHash = await hashPassword(password);
        const now = Date.now();
        const result = stmtInsertUser.run(name, email, passwordHash, skinType, now);
        const userId = Number(result.lastInsertRowid);
        const userRow = stmtFindUserById.get(userId);
        const { rawToken } = createSessionForUser(userId, req);

        return sendJson(
          res,
          201,
          { authenticated: true, user: sanitizeUser(userRow) },
          { 'Set-Cookie': buildSessionCookie(rawToken, SESSION_TTL_MS / 1000, req) },
          req
        );
      }

      // POST /api/auth/login
      if (req.method === 'POST' && pathname === '/api/auth/login') {
        if (!checkRateLimit(req)) {
          return sendJson(res, 429, { error: 'Too many login attempts. Please wait a few minutes.' }, {}, req);
        }

        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');

        if (!EMAIL_REGEX.test(email) || !password || password.length > 128) {
          return sendJson(res, 400, { error: 'Please enter both a valid email address and password.' }, {}, req);
        }

        const userRow = stmtFindUserByEmail.get(email);
        if (!userRow) {
          return sendJson(res, 401, { error: 'Invalid email address or password.' }, {}, req);
        }

        const isMatch = await verifyPassword(password, userRow.password_hash);
        if (!isMatch) {
          return sendJson(res, 401, { error: 'Invalid email address or password.' }, {}, req);
        }

        // Rotate session: revoke any prior session cookie presented on this request
        const priorSession = getAuthenticatedSession(req);
        if (priorSession) {
          stmtDeleteSession.run(priorSession.tokenHash);
        }

        const { rawToken } = createSessionForUser(userRow.id, req);
        return sendJson(
          res,
          200,
          { authenticated: true, user: sanitizeUser(userRow) },
          { 'Set-Cookie': buildSessionCookie(rawToken, SESSION_TTL_MS / 1000, req) },
          req
        );
      }

      // POST /api/auth/logout
      if (req.method === 'POST' && pathname === '/api/auth/logout') {
        const cookies = parseCookies(req);
        const rawToken = cookies[SESSION_COOKIE];
        if (rawToken) {
          stmtDeleteSession.run(hashSessionToken(rawToken));
        }
        return sendJson(
          res,
          200,
          { authenticated: false, user: null },
          { 'Set-Cookie': buildSessionCookie('', 0, req) },
          req
        );
      }

      // GET /api/auth/me
      if (req.method === 'GET' && pathname === '/api/auth/me') {
        const session = getAuthenticatedSession(req);
        if (!session) {
          return sendJson(res, 200, { authenticated: false, user: null }, {}, req);
        }
        return sendJson(res, 200, { authenticated: true, user: session.user }, {}, req);
      }

      // PATCH /api/auth/profile (Authenticated protected endpoint)
      if (req.method === 'PATCH' && pathname === '/api/auth/profile') {
        const session = getAuthenticatedSession(req);
        if (!session) {
          return sendJson(res, 401, { error: 'Authentication required. Please sign in.' }, {}, req);
        }

        const body = await readJsonBody(req);
        const name = body.name !== undefined ? String(body.name).trim() : session.user.name;
        const skinType = body.skinType !== undefined ? String(body.skinType) : session.user.skinType;

        if (name.length < 2 || name.length > 80) {
          return sendJson(res, 400, { error: 'Name must be between 2 and 80 characters.' }, {}, req);
        }
        if (!VALID_SKIN_TYPES.has(skinType)) {
          return sendJson(res, 400, { error: 'Please select a valid skin profile type.' }, {}, req);
        }

        stmtUpdateProfile.run(name, skinType, session.user.id);
        const updated = stmtFindUserById.get(session.user.id);
        return sendJson(res, 200, { authenticated: true, user: sanitizeUser(updated) }, {}, req);
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'API endpoint not found.' }, {}, req);
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }

      serveStatic(pathname, res);
    } catch (err) {
      const status = err.statusCode || 500;
      const msg = status >= 500 ? 'Internal server error.' : err.message;
      sendJson(res, status, { error: msg }, {}, req);
    }
  });

  return {
    server,
    db,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      })
  };
}

if (require.main === module) {
  const { server } = createApp();
  server.listen(DEFAULT_PORT, () => {
    console.log(`ZEYA SKINCARE server running at http://localhost:${DEFAULT_PORT} (and http://127.0.0.1:${DEFAULT_PORT})`);
  });
}

module.exports = {
  createApp,
  hashPassword,
  verifyPassword,
  hashSessionToken
};
