import { $, api } from '/common.js';

const form = $('form');
const notice = $('notice');
const submit = $('submit');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = String(new FormData(form).get('email') || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
    notice.className = 'notice bad';
    notice.textContent = 'Enter a valid email address.';
    return;
  }

  submit.disabled = true;
  submit.textContent = 'Sending…';
  try {
    // The server answers the same way whether or not the address is registered, so
    // this page cannot be used to find out who has an account.
    const result = await api('/api/auth/forgot-password', { method: 'POST', body: { email } });
    notice.className = 'notice good';
    notice.textContent = result.message;
    submit.textContent = 'Code issued';
    setTimeout(() => location.href = '/reset-password.html', 2500);
  } catch (error) {
    notice.className = 'notice bad';
    notice.textContent = error.message || 'Could not issue a reset code.';
    submit.disabled = false;
    submit.textContent = 'Send reset code';
  }
});
