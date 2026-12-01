import { $, el, api } from '/common.js';

/**
 * The browser side of the login session.
 *
 * <p>The bearer token lives in sessionStorage by default, so closing the tab ends the
 * session. "Remember me" moves it to localStorage instead, which is what makes the
 * choice actually mean something rather than being a decorative checkbox.</p>
 */

const TOKEN_KEY = 'smartstadium.token';

/** Saves the token in the store the "remember me" box asked for. */
export function saveToken(token, remember) {
  clearToken();
  try {
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  } catch {
    /* Private window: the session simply lasts until the page is closed. */
  }
}

export function getToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function clearToken() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* Nothing to clear. */
  }
}

export const isLoggedIn = () => Boolean(getToken());

/**
 * Calls an API endpoint with the stored token attached.
 *
 * <p>A 401 means the token is no longer good, which normally means the server was
 * restarted: tokens are held in memory. Rather than showing the endpoint's own message
 * as a puzzling error ("Sign in to book seats" to somebody who is sure they signed in),
 * the dead token is cleared and the customer is sent to the login page, which then
 * returns them to the page they were on.</p>
 */
export async function authedApi(path, options = {}) {
  try {
    return await api(path, { ...options, token: getToken() });
  } catch (error) {
    if (error.status === 401) {
      clearToken();
      const back = encodeURIComponent(location.pathname + location.search);
      location.replace(`/login.html?flash=expired&next=${back}`);
      // Stop the caller from carrying on while the browser navigates away.
      await new Promise(() => {});
    }
    throw error;
  }
}

/**
 * Downloads a file from an endpoint that needs the bearer token.
 *
 * <p>A plain link cannot carry an Authorization header, so the file is fetched, turned
 * into a blob and handed to a temporary link. The object URL is revoked afterwards so
 * the downloaded bytes are not kept in memory.</p>
 */
export async function downloadAuthed(path, filename) {
  const response = await fetch(path, {
    headers: { Authorization: 'Bearer ' + getToken() },
    cache: 'no-store'
  });
  if (!response.ok) {
    let message = `The server refused the download (${response.status}).`;
    try {
      const body = await response.json();
      if (body?.message) message = body.message;
    } catch {
      /* Not JSON: keep the status message. */
    }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * The signed-in account, or null when the token is missing, expired or rejected.
 * A rejected token is cleared, so a restarted server does not leave the page
 * pretending somebody is still signed in.
 */
export async function currentUser() {
  const token = getToken();
  if (!token) return null;
  try {
    return await api('/api/auth/me', { token });
  } catch (error) {
    if (error.status === 401) clearToken();
    return null;
  }
}

/**
 * Sends the visitor to the login page unless they are signed in. Returns the account so
 * a page can start with `const user = await requireLogin(); if (!user) return;`.
 *
 * <p>The page they wanted is remembered in the query string, so logging in brings them
 * back to it instead of dumping them on the dashboard.</p>
 */
export async function requireLogin() {
  const user = await currentUser();
  if (!user) {
    const wanted = location.pathname + location.search;
    location.replace('/login.html?next=' + encodeURIComponent(wanted));
    return null;
  }
  return user;
}

/** Same, but also insists on an administrator. */
export async function requireAdmin() {
  const user = await requireLogin();
  if (!user) return null;
  if (user.role !== 'ADMIN') {
    location.replace('/dashboard.html');
    return null;
  }
  return user;
}

export async function logout() {
  const token = getToken();
  clearToken();
  if (token) {
    // The server drops the token too; a failure here does not matter because the
    // browser has already forgotten it.
    await api('/api/auth/logout', { method: 'POST', token }).catch(() => {});
  }
  location.href = '/login.html';
}

/**
 * Fills a `<span id="who">` with the signed-in name and wires a `#logout` button, if the
 * page has them. Pages that do not care about either are unaffected.
 */
export function mountUserNav(user) {
  const who = $('who');
  if (who) {
    who.textContent = user ? user.fullName : '';
  }
  const button = $('logout');
  if (button && !button.dataset.wired) {
    button.dataset.wired = '1';
    // Sign-out is sometimes an <a href="#"> in a nav bar, so stop the jump first.
    button.addEventListener('click', (event) => {
      event.preventDefault();
      logout();
    });
  }
}

/**
 * Builds the shared signed-in navigation for a page that asks for it by including an
 * element with id "usernav".
 */
export function renderUserNav(user) {
  const host = $('usernav');
  if (!host) return;
  host.replaceChildren(
    el('span', { className: 'who', textContent: user ? user.fullName : 'Guest' }),
    el('button', { type: 'button', className: 'btn quiet', textContent: 'Sign out', onclick: logout }));
}
