import { $, api } from '/common.js';
import { saveToken, isLoggedIn, currentUser } from '/auth.js';

const form = $('form');
const notice = $('notice');
const submit = $('submit');

/** Where to go after signing in: back where they came from, or the dashboard. */
function destination() {
  const next = new URLSearchParams(location.search).get('next');
  // Only same-site paths are honoured, so a crafted link cannot bounce the
  // customer to another site straight after they type their password.
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard.html';
}

function show(message, tone = 'bad') {
  notice.textContent = message;
  notice.className = 'notice ' + tone;
}

// Already signed in? Skip the form. currentUser() clears a token the server no longer
// knows, which is what happens to everyone's token when the server restarts.
if (isLoggedIn()) {
  currentUser().then((user) => {
    if (user) location.replace(user.role === 'ADMIN' ? '/admin.html' : destination());
  });
}

// A reset or a fresh registration sends the customer here with a message to show.
const flash = new URLSearchParams(location.search).get('flash');
if (flash === 'registered') show('Account created. Sign in to continue.', 'good');
if (flash === 'reset') show('Password updated. Sign in with your new password.', 'good');
if (flash === 'signedout') show('You have been signed out.', 'info');
if (flash === 'expired') show('Your session ended. Please sign in again.', 'info');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const identifier = String(data.get('identifier') || '').trim();
  const password = String(data.get('password') || '');

  if (!identifier || !password) {
    return show('Enter your email or username and your password.');
  }

  submit.disabled = true;
  submit.textContent = 'Signing in…';
  try {
    // The server's login field accepts an email address or a username.
    const result = await api('/api/auth/login', {
      method: 'POST', body: { email: identifier, password }
    });
    saveToken(result.token, data.get('remember') === 'on');
    location.replace(result.role === 'ADMIN' ? '/admin.html' : destination());
  } catch (error) {
    show(error.status === 401
      ? 'That email or password is not correct.'
      : error.message || 'Could not sign in. Please try again.');
    submit.disabled = false;
    submit.textContent = 'Sign in';
  }
});
