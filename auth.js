import {
  ApiError,
  clearCsrfToken,
  fetchCsrfToken,
  getSession,
  login,
  logout,
  register,
} from './auth-api.js';

const state = { user: null };
let lastFocusedElement = null;

const modal = document.createElement('div');
modal.className = 'auth-overlay auth-hidden';
modal.id = 'authModal';
modal.innerHTML = `
  <div class="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="authTitle">
    <button type="button" class="auth-close" data-auth-close aria-label="Close">&times;</button>
    <h2 id="authTitle">Account</h2>
    <p class="auth-status" role="status" aria-live="polite"></p>

    <div data-auth-view="guest">
      <div class="auth-tabs" role="tablist">
        <button type="button" class="auth-tab is-active" data-auth-tab="login" role="tab" aria-selected="true">Log in</button>
        <button type="button" class="auth-tab" data-auth-tab="register" role="tab" aria-selected="false">Register</button>
      </div>

      <form class="auth-form" data-auth-form="login" novalidate>
        <label for="authLoginEmail">Email
          <input id="authLoginEmail" name="email" type="email" autocomplete="email" required />
        </label>
        <label for="authLoginPassword">Password
          <input id="authLoginPassword" name="password" type="password" autocomplete="current-password" required />
        </label>
        <button type="submit" class="auth-submit">Log in</button>
      </form>

      <form class="auth-form auth-hidden" data-auth-form="register" novalidate>
        <label for="authRegisterName">Name
          <input id="authRegisterName" name="name" type="text" autocomplete="name" required />
        </label>
        <label for="authRegisterEmail">Email
          <input id="authRegisterEmail" name="email" type="email" autocomplete="email" required />
        </label>
        <label for="authRegisterPassword">Password
          <input id="authRegisterPassword" name="password" type="password" autocomplete="new-password" minlength="8" required />
        </label>
        <button type="submit" class="auth-submit">Create account</button>
      </form>
    </div>

    <div class="auth-profile auth-hidden" data-auth-view="profile">
      <dl class="auth-details">
        <div><dt>Name</dt><dd data-auth-user="name"></dd></div>
        <div><dt>Email</dt><dd data-auth-user="email"></dd></div>
        <div><dt>Role</dt><dd data-auth-user="role"></dd></div>
      </dl>
      <button type="button" class="auth-submit" data-auth-logout>Log out</button>
    </div>
  </div>
`;

document.body.appendChild(modal);

const profileButton = document.getElementById('profileNavBtn');
const profileLabel = profileButton?.querySelector('.nav-label');
const statusElement = modal.querySelector('.auth-status');
const guestView = modal.querySelector('[data-auth-view="guest"]');
const profileView = modal.querySelector('[data-auth-view="profile"]');
const loginForm = modal.querySelector('[data-auth-form="login"]');
const registerForm = modal.querySelector('[data-auth-form="register"]');
const logoutButton = modal.querySelector('[data-auth-logout]');
const tabs = modal.querySelectorAll('[data-auth-tab]');

const showStatus = (message, type = '') => {
  statusElement.textContent = message;
  statusElement.className = `auth-status${type ? ` auth-status-${type}` : ''}`;
};

const setFormBusy = (form, busy) => {
  const submitButton = form.querySelector('button[type="submit"]');

  if (submitButton) {
    submitButton.disabled = busy;
  }
};

const updateNavLabel = () => {
  if (!profileLabel || !profileButton) {
    return;
  }

  if (state.user) {
    const firstName = String(state.user.name || '').trim().split(/\s+/)[0];
    profileLabel.textContent = firstName || 'Account';
    profileButton.title = `${state.user.name} (${state.user.email})`;
  } else {
    profileLabel.textContent = 'Profile';
    profileButton.removeAttribute('title');
  }
};

const render = () => {
  const isAuthenticated = Boolean(state.user);

  guestView.classList.toggle('auth-hidden', isAuthenticated);
  profileView.classList.toggle('auth-hidden', !isAuthenticated);

  if (isAuthenticated) {
    modal.querySelector('[data-auth-user="name"]').textContent = state.user.name || '';
    modal.querySelector('[data-auth-user="email"]').textContent = state.user.email || '';
    modal.querySelector('[data-auth-user="role"]').textContent = state.user.role || '';
  }

  updateNavLabel();
};

const switchTab = (name) => {
  tabs.forEach((tab) => {
    const isActive = tab.dataset.authTab === name;
    tab.classList.toggle('is-active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  });

  loginForm.classList.toggle('auth-hidden', name !== 'login');
  registerForm.classList.toggle('auth-hidden', name !== 'register');
};

const openModal = () => {
  lastFocusedElement = document.activeElement;
  modal.classList.remove('auth-hidden');
  document.body.classList.add('auth-open');

  const focusTarget = state.user
    ? logoutButton
    : modal.querySelector('[data-auth-form]:not(.auth-hidden) input');

  focusTarget?.focus();
};

const closeModal = () => {
  modal.classList.add('auth-hidden');
  document.body.classList.remove('auth-open');

  if (lastFocusedElement instanceof HTMLElement) {
    lastFocusedElement.focus();
  }
};

const messageFromError = (error) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';

const refreshSession = async () => {
  try {
    const payload = await getSession();
    state.user = payload?.data?.user || null;
  } catch (error) {
    state.user = null;

    if (!(error instanceof ApiError) || error.status !== 401) {
      console.warn('Session check failed:', messageFromError(error));
    }
  }

  render();
};

profileButton?.addEventListener('click', openModal);
profileButton?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    // Native <button> elements already trigger click on Enter/Space.
    if (profileButton.tagName.toLowerCase() === 'button') return;
    event.preventDefault();
    openModal();
  }
});

modal.querySelector('[data-auth-close]').addEventListener('click', closeModal);

modal.addEventListener('click', (event) => {
  if (event.target === modal) {
    closeModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !modal.classList.contains('auth-hidden')) {
    closeModal();
  }
});

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    switchTab(tab.dataset.authTab);
    showStatus('');
  });
});

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  if (!loginForm.reportValidity()) {
    return;
  }

  const formData = new FormData(loginForm);
  const email = String(formData.get('email') || '').trim();
  const password = String(formData.get('password') || '');

  setFormBusy(loginForm, true);
  showStatus('Signing in...');

  try {
    const payload = await login({ email, password });
    state.user = payload?.data?.user || null;
    loginForm.reset();
    showStatus(payload?.message || 'Logged in successfully.', 'success');
    render();
    logoutButton.focus();
  } catch (error) {
    showStatus(messageFromError(error), 'error');
  } finally {
    setFormBusy(loginForm, false);
  }
});

registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  if (!registerForm.reportValidity()) {
    return;
  }

  const formData = new FormData(registerForm);
  const name = String(formData.get('name') || '').trim();
  const email = String(formData.get('email') || '').trim();
  const password = String(formData.get('password') || '');

  setFormBusy(registerForm, true);
  showStatus('Creating your account...');

  try {
    await register({ name, email, password });
    registerForm.reset();
    switchTab('login');
    loginForm.elements.email.value = email;
    showStatus('Account created. Please log in.', 'success');
    loginForm.elements.password.focus();
  } catch (error) {
    showStatus(messageFromError(error), 'error');
  } finally {
    setFormBusy(registerForm, false);
  }
});

logoutButton.addEventListener('click', async () => {
  logoutButton.disabled = true;
  showStatus('Signing out...');

  try {
    await logout();
    state.user = null;
    clearCsrfToken();
    switchTab('login');
    showStatus('Logged out successfully.', 'success');
    render();
  } catch (error) {
    showStatus(messageFromError(error), 'error');
  } finally {
    logoutButton.disabled = false;
  }
});

const init = async () => {
  try {
    await fetchCsrfToken();
  } catch (error) {
    console.warn('Could not fetch CSRF token:', messageFromError(error));
  }

  await refreshSession();
};

if (profileButton) {
  init();
}
