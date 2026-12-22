/**
 * ZEYA SKINCARE — Client Authentication & Session Sync
 * Connects with /api/auth/* endpoints (scrypt password hashing + HttpOnly SQLite sessions).
 */
(function () {
  'use strict';

  const navAccountLinks = document.querySelectorAll('[data-auth-nav-link]');
  const mobileAccountLinks = document.querySelectorAll('[data-auth-mobile-link]');
  const DEFAULT_API_PORT = '3000';

  function getApiBase() {
    if (window.location.protocol === 'file:') {
      return 'http://127.0.0.1:' + DEFAULT_API_PORT;
    }
    if (window.location.port && window.location.port !== DEFAULT_API_PORT) {
      const host = window.location.hostname || '127.0.0.1';
      return window.location.protocol + '//' + host + ':' + DEFAULT_API_PORT;
    }
    return '';
  }

  function ensureLogoutButtons() {
    document.querySelectorAll('.nav-actions').forEach((actions) => {
      if (actions.querySelector('[data-auth-logout-btn]')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-logout-btn';
      btn.setAttribute('data-auth-logout-btn', '');
      btn.hidden = true;
      btn.textContent = 'Sign Out';
      btn.addEventListener('click', performLogout);
      const navToggle = actions.querySelector('#nav-toggle');
      if (navToggle) {
        actions.insertBefore(btn, navToggle);
      } else {
        actions.appendChild(btn);
      }
    });

    document.querySelectorAll('.mobile-menu__footer').forEach((footer) => {
      if (footer.querySelector('[data-auth-logout-btn]')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--secondary';
      btn.setAttribute('data-auth-logout-btn', '');
      btn.hidden = true;
      btn.textContent = 'Sign Out';
      btn.addEventListener('click', performLogout);
      const meta = footer.querySelector('.mobile-menu__meta');
      if (meta) {
        footer.insertBefore(btn, meta);
      } else {
        footer.appendChild(btn);
      }
    });
  }

  function updateNavSessionUI(user) {
    ensureLogoutButtons();
    const firstName = user && user.name ? user.name.trim().split(/\s+/)[0] : '';

    navAccountLinks.forEach((link) => {
      const labelEl = link.querySelector('[data-auth-nav-label]');
      if (user) {
        link.classList.add('is-authenticated');
        if (labelEl) labelEl.textContent = 'Account · ' + firstName;
      } else {
        link.classList.remove('is-authenticated');
        if (labelEl) labelEl.textContent = 'Sign In';
      }
    });

    mobileAccountLinks.forEach((link) => {
      const labelEl = link.querySelector('[data-auth-mobile-label]');
      if (labelEl) {
        labelEl.textContent = user ? 'Account (' + firstName + ')' : 'Sign In / Register';
      }
    });

    document.querySelectorAll('[data-auth-logout-btn]').forEach((btn) => {
      btn.hidden = !user;
    });

    // Convenience pre-fill on Contact page when signed in
    const contactName = document.getElementById('contact-name');
    const contactEmail = document.getElementById('contact-email');
    if (user && contactName && !contactName.value) {
      contactName.value = user.name;
    }
    if (user && contactEmail && !contactEmail.value) {
      contactEmail.value = user.email;
    }
  }

  async function apiRequest(url, options = {}) {
    const response = await fetch(getApiBase() + url, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok) {
      const err = new Error(data.error || 'Request failed (' + response.status + ')');
      err.status = response.status;
      throw err;
    }
    return data;
  }

  async function performLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      updateNavSessionUI(null);
      if (typeof window.__zeyaOnLogout === 'function') {
        window.__zeyaOnLogout();
      }
    }
  }

  async function syncSession() {
    try {
      const data = await apiRequest('/api/auth/me', { method: 'GET' });
      const user = data.authenticated ? data.user : null;
      updateNavSessionUI(user);
      return { connected: true, user };
    } catch {
      updateNavSessionUI(null);
      return { connected: false, user: null };
    }
  }

  /* ------------------------------------------------------------------------
     Account Page Controller
     ------------------------------------------------------------------------ */
  const authGuestView = document.getElementById('auth-guest-view');
  const authProfileView = document.getElementById('auth-profile-view');

  if (!authGuestView || !authProfileView) {
    syncSession();
    return;
  }

  const tabs = document.querySelectorAll('[data-auth-tab]');
  const panels = document.querySelectorAll('[data-auth-panel]');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const profileForm = document.getElementById('profile-form');
  const logoutBtn = document.getElementById('logout-btn');
  const serverNotice = document.getElementById('auth-server-notice');

  function setFeedback(el, type, message) {
    if (!el) return;
    el.classList.remove('form-feedback--error', 'form-feedback--success', 'is-visible');
    if (!message) {
      el.textContent = '';
      return;
    }
    el.textContent = message;
    el.classList.add(type === 'success' ? 'form-feedback--success' : 'form-feedback--error', 'is-visible');
  }

  function switchTab(targetName) {
    tabs.forEach((tab) => {
      const active = tab.getAttribute('data-auth-tab') === targetName;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    panels.forEach((panel) => {
      const show = panel.getAttribute('data-auth-panel') === targetName;
      panel.hidden = !show;
    });
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      switchTab(tab.getAttribute('data-auth-tab'));
    });
  });

  // Password visibility toggles
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-toggle-password');
      const input = document.getElementById(targetId);
      if (!input) return;
      const reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      btn.textContent = reveal ? 'Hide' : 'Show';
      btn.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
    });
  });

  function renderAccountState(state) {
    if (serverNotice) {
      serverNotice.classList.toggle('is-visible', !state.connected);
    }

    if (state.user) {
      authGuestView.hidden = true;
      authProfileView.hidden = false;

      const nameDisplay = document.getElementById('profile-name-display');
      const emailDisplay = document.getElementById('profile-email-display');
      const skinDisplay = document.getElementById('profile-skin-display');
      const sinceDisplay = document.getElementById('profile-since-display');
      const profileNameInput = document.getElementById('profile-name');
      const profileSkinSelect = document.getElementById('profile-skin-type');

      if (nameDisplay) nameDisplay.textContent = state.user.name;
      if (emailDisplay) emailDisplay.textContent = state.user.email;
      if (skinDisplay) skinDisplay.textContent = state.user.skinType || 'Normal';
      if (sinceDisplay && state.user.createdAt) {
        sinceDisplay.textContent = new Date(state.user.createdAt).toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        });
      }
      if (profileNameInput) profileNameInput.value = state.user.name;
      if (profileSkinSelect) profileSkinSelect.value = state.user.skinType || 'Normal';
    } else {
      authGuestView.hidden = false;
      authProfileView.hidden = true;
    }
  }

  // Handle Sign In
  if (loginForm) {
    const loginStatus = document.getElementById('login-status');
    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      setFeedback(loginStatus, '', '');

      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;

      if (!email || !password) {
        setFeedback(loginStatus, 'error', 'Please enter both your email address and password.');
        return;
      }

      try {
        const data = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });
        loginForm.reset();
        updateNavSessionUI(data.user);
        renderAccountState({ connected: true, user: data.user });
      } catch (err) {
        const msg =
          err.message === 'Failed to fetch'
            ? 'Authentication server is offline. Start the Node server with `npm start` and open http://127.0.0.1:3000/account.html.'
            : err.message;
        setFeedback(loginStatus, 'error', msg);
      }
    });
  }

  // Handle Registration
  if (registerForm) {
    const registerStatus = document.getElementById('register-status');
    registerForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      setFeedback(registerStatus, '', '');

      const name = document.getElementById('register-name').value.trim();
      const email = document.getElementById('register-email').value.trim();
      const password = document.getElementById('register-password').value;
      const confirm = document.getElementById('register-confirm').value;
      const skinType = document.getElementById('register-skin-type').value;

      if (name.length < 2) {
        setFeedback(registerStatus, 'error', 'Please enter your full name (at least 2 characters).');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        setFeedback(registerStatus, 'error', 'Please provide a valid email address.');
        return;
      }
      if (password.length < 8) {
        setFeedback(registerStatus, 'error', 'Password must be at least 8 characters.');
        return;
      }
      if (password !== confirm) {
        setFeedback(registerStatus, 'error', 'Passwords do not match.');
        return;
      }

      try {
        const data = await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password, skinType })
        });
        registerForm.reset();
        updateNavSessionUI(data.user);
        renderAccountState({ connected: true, user: data.user });
      } catch (err) {
        const msg =
          err.message === 'Failed to fetch'
            ? 'Authentication server is offline. Start the Node server with `npm start` and open http://127.0.0.1:3000/account.html.'
            : err.message;
        setFeedback(registerStatus, 'error', msg);
      }
    });
  }

  // Handle Protected Profile Update
  if (profileForm) {
    const profileStatus = document.getElementById('profile-status');
    profileForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      setFeedback(profileStatus, '', '');

      const name = document.getElementById('profile-name').value.trim();
      const skinType = document.getElementById('profile-skin-type').value;

      try {
        const data = await apiRequest('/api/auth/profile', {
          method: 'PATCH',
          body: JSON.stringify({ name, skinType })
        });
        updateNavSessionUI(data.user);
        renderAccountState({ connected: true, user: data.user });
        setFeedback(profileStatus, 'success', 'Your ZEYA Atelier profile has been saved.');
      } catch (err) {
        setFeedback(profileStatus, 'error', err.message);
      }
    });
  }

  // Handle Sign Out
  window.__zeyaOnLogout = () => {
    renderAccountState({ connected: true, user: null });
    switchTab('login');
  };

  if (logoutBtn) {
    logoutBtn.addEventListener('click', performLogout);
  }

  syncSession().then(renderAccountState);
})();
