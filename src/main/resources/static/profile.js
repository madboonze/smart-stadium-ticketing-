import { $, el, toast } from '/common.js';
import { requireLogin, mountUserNav, authedApi } from '/auth.js';

/** My profile: read the account, edit the editable parts, change the password. */

const say = (id, message, tone) => {
  const box = $(id);
  box.textContent = message;
  box.className = 'notice ' + tone;
};

function fill(user) {
  $('f-username').textContent = user.username || '—';
  $('f-email').textContent = user.email;
  $('f-since').textContent = user.createdAt
    ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
        .format(new Date(user.createdAt))
    : '—';

  const role = el('span', {
    className: 'pill-role',
    textContent: user.role === 'ADMIN' ? 'Administrator' : 'Customer'
  });
  role.style.setProperty('--tone', user.role === 'ADMIN' ? 'var(--vip)' : 'var(--violet)');
  $('f-role').replaceChildren(role);

  const form = $('profile-form');
  form.elements.fullName.value = user.fullName || '';
  form.elements.phoneNumber.value = user.phoneNumber || '';
  $('email-readonly').value = user.email;
}

const user = await requireLogin();
if (user) {
  mountUserNav(user);
  if (user.role === 'ADMIN') $('admin-link').hidden = false;
  fill(user);

  // ------------------------------------------------------------ details

  $('profile-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const fullName = form.elements.fullName.value.trim();
    const phoneNumber = form.elements.phoneNumber.value.trim();

    if (!fullName) return say('profile-notice', 'Enter your full name.', 'bad');
    if (phoneNumber && !/^\+?[0-9 ()-]{7,20}$/.test(phoneNumber)) {
      return say('profile-notice', 'Enter a valid phone number.', 'bad');
    }

    const button = $('profile-submit');
    button.disabled = true;
    button.textContent = 'Saving…';
    try {
      const updated = await authedApi('/api/auth/me', {
        method: 'PUT', body: { fullName, phoneNumber }
      });
      fill(updated);
      mountUserNav(updated);
      say('profile-notice', 'Your details were saved.', 'good');
    } catch (error) {
      say('profile-notice', error.message || 'Could not save your details.', 'bad');
    } finally {
      button.disabled = false;
      button.textContent = 'Save changes';
    }
  });

  // ------------------------------------------------------------ password

  $('password-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const currentPassword = form.elements.currentPassword.value;
    const newPassword = form.elements.newPassword.value;
    const confirmPassword = form.elements.confirmPassword.value;

    if (!currentPassword) return say('password-notice', 'Enter your current password.', 'bad');
    if (newPassword.length < 8) {
      return say('password-notice', 'Your new password needs at least 8 characters.', 'bad');
    }
    if (newPassword.length > 72) {
      return say('password-notice', 'Your new password cannot be longer than 72 characters.', 'bad');
    }
    if (newPassword !== confirmPassword) {
      return say('password-notice', 'The two new passwords do not match.', 'bad');
    }
    if (newPassword === currentPassword) {
      return say('password-notice', 'Choose a password different from the current one.', 'bad');
    }

    const button = $('password-submit');
    button.disabled = true;
    button.textContent = 'Changing…';
    try {
      await authedApi('/api/auth/change-password', {
        method: 'POST', body: { currentPassword, newPassword }
      });
      form.reset();
      say('password-notice', 'Your password was changed.', 'good');
      toast('Password changed.');
    } catch (error) {
      say('password-notice', error.message || 'Could not change the password.', 'bad');
    } finally {
      button.disabled = false;
      button.textContent = 'Change password';
    }
  });
}
