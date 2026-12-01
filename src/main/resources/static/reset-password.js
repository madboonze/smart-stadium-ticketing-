import { $, api } from '/common.js';

const form = $('form');
const notice = $('notice');
const submit = $('submit');
const meter = $('meter');

const show = (message, tone = 'bad') => {
  notice.textContent = message;
  notice.className = 'notice ' + tone;
};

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

form.elements.newPassword.addEventListener('input', (event) => {
  const { level, text } = rate(event.target.value);
  meter.className = 'meter ' + (event.target.value ? level : '');
  $('strength').textContent = event.target.value ? text : 'At least 8 characters.';
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const token = String(data.get('token') || '').trim();
  const newPassword = String(data.get('newPassword') || '');
  const confirmPassword = String(data.get('confirmPassword') || '');

  if (!token) return show('Paste the reset code from the server window.');
  if (newPassword.length < 8) return show('Your password needs at least 8 characters.');
  if (newPassword.length > 72) return show('Your password cannot be longer than 72 characters.');
  if (newPassword !== confirmPassword) return show('The two passwords do not match.');

  submit.disabled = true;
  submit.textContent = 'Updating…';
  try {
    await api('/api/auth/reset-password', { method: 'POST', body: { token, newPassword } });
    location.replace('/login.html?flash=reset');
  } catch (error) {
    show(error.message || 'Could not update the password.');
    submit.disabled = false;
    submit.textContent = 'Update password';
  }
});
