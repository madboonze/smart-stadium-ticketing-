import { $, api } from '/common.js';

const form = $('form');
const notice = $('notice');
const submit = $('submit');
const meter = $('meter');

const show = (message, tone = 'bad') => {
  notice.textContent = message;
  notice.className = 'notice ' + tone;
};

/**
 * Mirrors the server's own rules so the customer hears about a problem before the
 * round trip. The server still checks everything; this is only for speed.
 */
function problems({ fullName, username, email, phoneNumber, password, confirmPassword }) {
  const found = [];
  if (!fullName.trim()) found.push('Enter your full name.');
  if (username && username.length < 3) found.push('A username needs at least 3 characters.');
  if (username && !/^[A-Za-z0-9._-]+$/.test(username)) {
    found.push('A username may only contain letters, digits, dots, underscores and hyphens.');
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) found.push('Enter a valid email address.');
  if (phoneNumber && !/^\+?[0-9 ()-]{7,20}$/.test(phoneNumber)) found.push('Enter a valid phone number.');
  if (password.length < 8) found.push('Your password needs at least 8 characters.');
  if (password.length > 72) found.push('Your password cannot be longer than 72 characters.');
  if (password !== confirmPassword) found.push('The two passwords do not match.');
  return found;
}

// ---------------------------------------------------------------- live feedback

function rate(password) {
  if (password.length < 8) return { level: 'weak', text: 'Too short: at least 8 characters.' };
  let score = 0;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  if (password.length >= 12) score++;
  if (score <= 1) return { level: 'weak', text: 'Weak: mix in capitals and digits.' };
  if (score <= 2) return { level: 'fair', text: 'Fair: a symbol would make it stronger.' };
  return { level: 'strong', text: 'Strong password.' };
}

form.elements.password.addEventListener('input', (event) => {
  const { level, text } = rate(event.target.value);
  meter.className = 'meter ' + (event.target.value ? level : '');
  $('strength').textContent = event.target.value ? text : 'At least 8 characters.';
});

const checkMatch = () => {
  const { password, confirmPassword } = form.elements;
  const note = $('match-note');
  if (!confirmPassword.value) {
    note.textContent = ' ';
  } else if (password.value === confirmPassword.value) {
    note.textContent = 'Passwords match.';
  } else {
    note.textContent = 'Passwords do not match yet.';
  }
};
form.elements.confirmPassword.addEventListener('input', checkMatch);
form.elements.password.addEventListener('input', checkMatch);

// ---------------------------------------------------------------- submit

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(
    [...new FormData(form).entries()].map(([key, value]) => [key, String(value)]));

  const found = problems(data);
  if (found.length) return show(found[0]);

  submit.disabled = true;
  submit.textContent = 'Creating your account…';
  try {
    await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: data.fullName.trim(),
        username: data.username.trim(),
        email: data.email.trim(),
        phoneNumber: data.phoneNumber.trim(),
        password: data.password,
        confirmPassword: data.confirmPassword
      }
    });
    // Straight to the login page rather than signing in silently, so the customer
    // types the password once more and is more likely to remember it.
    location.replace('/login.html?flash=registered');
  } catch (error) {
    show(error.message || 'Could not create the account. Please try again.');
    submit.disabled = false;
    submit.textContent = 'Create account';
  }
});
