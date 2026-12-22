'use strict';

const assert = require('node:assert');
const { createApp, hashPassword, verifyPassword, hashSessionToken } = require('../server');

async function runTests() {
  // 1. Unit tests for scrypt password hashing & verification
  const rawPass = 'BarrierRepair#2026';
  const hash1 = await hashPassword(rawPass);
  const hash2 = await hashPassword(rawPass);

  assert(hash1.startsWith('scrypt:'), 'Expected scrypt hash prefix');
  assert.notStrictEqual(hash1, hash2, 'Each password hash must use a unique random salt');
  assert.strictEqual(await verifyPassword(rawPass, hash1), true, 'Correct password should verify');
  assert.strictEqual(await verifyPassword('WrongPassword123', hash1), false, 'Wrong password must fail');
  assert.strictEqual(await verifyPassword(rawPass, 'invalid-format'), false, 'Malformed hash must fail safely');

  // 2. Integration tests against live HTTP server + in-memory SQLite DB
  const app = createApp({ dbPath: ':memory:', disableRateLimit: true });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 2a. Unauthenticated /api/auth/me and protected route check
    let res = await fetch(`${baseUrl}/api/auth/me`);
    assert.strictEqual(res.status, 200);
    let data = await res.json();
    assert.deepStrictEqual(data, { authenticated: false, user: null });

    res = await fetch(`${baseUrl}/api/auth/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Unauthorized User', skinType: 'Normal' })
    });
    assert.strictEqual(res.status, 401, 'Protected profile route must reject unauthenticated requests');

    // 2b. Registration input validation
    res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'bad', password: '123' })
    });
    assert.strictEqual(res.status, 400);

    // 2c. Successful registration + encrypted storage + HttpOnly session cookie
    res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Camille Laurent',
        email: 'Camille@ZeyaTest.com',
        password: rawPass,
        skinType: 'Sensitive & Reactive'
      })
    });
    assert.strictEqual(res.status, 201);
    const setCookie = res.headers.get('set-cookie');
    assert(setCookie && setCookie.includes('zeya_session='), 'Expected zeya_session cookie on register');
    assert(setCookie.includes('HttpOnly') && setCookie.includes('SameSite=Lax'), 'Cookie flags must include HttpOnly and SameSite=Lax');

    data = await res.json();
    assert.strictEqual(data.authenticated, true);
    assert.strictEqual(data.user.email, 'camille@zeyatest.com');
    assert.strictEqual(data.user.password_hash, undefined, 'Password hash must never be exposed in API responses');

    // Verify DB stores encrypted password and hashed session token (not raw token)
    const dbUser = app.db.prepare('SELECT password_hash FROM users WHERE email = ?').get('camille@zeyatest.com');
    assert(dbUser && dbUser.password_hash.startsWith('scrypt:') && dbUser.password_hash !== rawPass);

    const cookiePair = setCookie.split(';')[0];
    const rawSessionToken = decodeURIComponent(cookiePair.split('=')[1]);
    const dbSession = app.db.prepare('SELECT id FROM sessions WHERE id = ?').get(hashSessionToken(rawSessionToken));
    assert(dbSession, 'Session token hash must exist in SQLite sessions table');

    // 2d. Duplicate email rejected
    res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Duplicate', email: 'camille@zeyatest.com', password: rawPass })
    });
    assert.strictEqual(res.status, 409);

    // 2e. Authenticated /api/auth/me and protected PATCH /api/auth/profile
    res = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookiePair } });
    data = await res.json();
    assert.strictEqual(data.authenticated, true);
    assert.strictEqual(data.user.skinType, 'Sensitive & Reactive');

    res = await fetch(`${baseUrl}/api/auth/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({ name: 'Camille L.', skinType: 'Barrier-Compromised' })
    });
    assert.strictEqual(res.status, 200);
    data = await res.json();
    assert.strictEqual(data.user.name, 'Camille L.');
    assert.strictEqual(data.user.skinType, 'Barrier-Compromised');

    // 2f. Failed login rejected, successful login rotates session
    res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'camille@zeyatest.com', password: 'WrongPassword!' })
    });
    assert.strictEqual(res.status, 401);

    res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({ email: 'camille@zeyatest.com', password: rawPass })
    });
    assert.strictEqual(res.status, 200);
    const rotatedCookie = res.headers.get('set-cookie').split(';')[0];
    assert.notStrictEqual(rotatedCookie, cookiePair, 'Login should issue a fresh rotated session token');

    // Old session should be invalidated after rotation
    res = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookiePair } });
    data = await res.json();
    assert.strictEqual(data.authenticated, false, 'Rotated-out session must no longer authenticate');

    // 2g. Logout invalidates active session
    res = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: rotatedCookie }
    });
    assert.strictEqual(res.status, 200);
    assert(res.headers.get('set-cookie').includes('Max-Age=0'), 'Logout must expire cookie');

    res = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: rotatedCookie } });
    data = await res.json();
    assert.strictEqual(data.authenticated, false, 'Logged-out session must not authenticate');

    // 2h. Static asset & security boundary checks
    res = await fetch(`${baseUrl}/account.html`);
    assert.strictEqual(res.status, 200);

    for (const restricted of ['/server.js', '/package.json', '/tests/auth.test.js', '/data/zeya.db']) {
      res = await fetch(`${baseUrl}${restricted}`);
      assert.strictEqual(res.status, 403, `Expected 403 for restricted path ${restricted}`);
    }

    console.log('ALL AUTHENTICATION, ENCRYPTION, SESSION & SECURITY TESTS PASSED');
  } finally {
    await app.close();
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
