import { $, el, money, toast } from '/common.js';
import { requireLogin, mountUserNav, authedApi } from '/auth.js';

/**
 * The payment portal.
 *
 * <p>Three methods share one submit path: whichever pane is open fills in its own fields
 * and the rest go as null. The server decides everything that matters, including the
 * amount, which is read from the booking and never from this page.</p>
 *
 * <p>Nothing typed here is kept. The card number and security code live in the form only
 * until the request is sent, and the response never echoes them back.</p>
 */

const bookingId = new URLSearchParams(location.search).get('booking');
let banks = {};
let chosenBank = '';
let paying = false;
let countdownTimer;

const say = (message, tone = 'bad') => {
  const box = $('notice');
  box.textContent = message;
  box.className = 'notice ' + tone;
};

function stop(title, text) {
  clearInterval(countdownTimer);
  $('status').textContent = '';
  $('layout').hidden = true;
  $('gone').hidden = false;
  $('gone-title').textContent = title;
  $('gone-text').textContent = text;
}

// ---------------------------------------------------------------- method tabs

function showMethod(method) {
  for (const button of $('methods').querySelectorAll('.method')) {
    button.setAttribute('aria-pressed', String(button.dataset.method === method));
  }
  for (const code of ['APPLE_PAY', 'CARD', 'NET_BANKING']) {
    $('pane-' + code).hidden = code !== method;
  }
  say('');
}

$('methods').addEventListener('click', (event) => {
  const button = event.target.closest('.method');
  if (button) showMethod(button.dataset.method);
});

// ---------------------------------------------------------------- submitting

/** Sends one attempt. `extra` carries the fields of whichever method is paying. */
async function attempt(method, extra, button, busyLabel) {
  if (paying) return;
  paying = true;
  const original = button.textContent;
  button.disabled = true;
  button.textContent = busyLabel;
  say('');

  try {
    const outcome = await authedApi('/api/payments', {
      method: 'POST',
      body: { bookingId, method, ...extra }
    });
    if (outcome.successful) {
      clearInterval(countdownTimer);
      location.href = '/confirmation.html?booking=' + encodeURIComponent(bookingId);
      return;
    }
    // A declined payment is a normal answer: the seats stay held so they can retry.
    say(outcome.message || 'The payment was not accepted. Please try again.');
  } catch (error) {
    if (error.status === 409 || error.status === 400) {
      say(error.message || 'This booking can no longer be paid for.');
    } else {
      say(error.message || 'Could not reach the payment service.');
    }
  } finally {
    paying = false;
    button.disabled = false;
    button.textContent = original;
  }
}

// ---- Apple Pay

$('apay-go').addEventListener('click', (event) =>
  attempt('APPLE_PAY', { walletToken: 'APPLEPAY-SIM-' + Date.now() },
    event.currentTarget, 'Contacting Apple Pay…'));

$('apay-decline').addEventListener('click', (event) =>
  attempt('APPLE_PAY', { walletToken: 'APPLEPAY-SIM-DECLINE' },
    event.currentTarget, 'Contacting Apple Pay…'));

// ---- Card

const cardForm = $('card-form');

// Group the number in fours and keep the expiry as MM/YY while it is typed.
cardForm.elements.cardNumber.addEventListener('input', (event) => {
  const digits = event.target.value.replace(/\D/g, '').slice(0, 19);
  event.target.value = digits.replace(/(.{4})/g, '$1 ').trim();
});
cardForm.elements.expiry.addEventListener('input', (event) => {
  const digits = event.target.value.replace(/\D/g, '').slice(0, 4);
  event.target.value = digits.length > 2 ? digits.slice(0, 2) + '/' + digits.slice(2) : digits;
});
cardForm.elements.cvv.addEventListener('input', (event) => {
  event.target.value = event.target.value.replace(/\D/g, '').slice(0, 4);
});

cardForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const cardHolder = form.elements.cardHolder.value.trim();
  const cardNumber = form.elements.cardNumber.value.trim();
  const expiry = form.elements.expiry.value.trim();
  const cvv = form.elements.cvv.value.trim();

  if (cardHolder.length < 2) return say('Enter the name printed on the card.');
  if (cardNumber.replace(/\D/g, '').length < 13) return say('Enter the full card number.');
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) return say('Enter the expiry date as MM/YY.');
  if (!/^\d{3,4}$/.test(cvv)) return say('Enter the security code from the card.');

  attempt('CARD', { cardHolder, cardNumber, expiry, cvv }, $('card-go'), 'Authorising…');
});

// ---- Net banking

$('banks').addEventListener('click', (event) => {
  const button = event.target.closest('.bank');
  if (!button) return;
  chosenBank = button.dataset.code;
  for (const other of $('banks').querySelectorAll('.bank')) {
    other.setAttribute('aria-pressed', String(other === button));
  }
  say('');
});

$('bank-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const bankUserId = form.elements.bankUserId.value.trim();
  const bankPassword = form.elements.bankPassword.value;

  if (!chosenBank) return say('Choose your bank first.');
  if (bankUserId.length < 4) return say('Enter your demonstration banking user id.');
  if (!bankPassword) return say('Enter the demonstration banking password.');

  attempt('NET_BANKING', { bankCode: chosenBank, bankUserId, bankPassword },
    $('bank-go'), 'Contacting your bank…');
});

// ---------------------------------------------------------------- countdown

function startCountdown(expiresAt) {
  if (!expiresAt) return;
  const deadline = new Date(expiresAt).getTime();
  if (Number.isNaN(deadline)) return;

  const tick = () => {
    const left = deadline - Date.now();
    if (left <= 0) {
      stop('The hold on these seats ran out',
        'They have gone back on sale, so this payment was not taken. Choose your seats again.');
      return;
    }
    const total = Math.floor(left / 1000);
    $('countdown').textContent =
      `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
    $('hold').classList.toggle('urgent', left < 120_000);
  };
  tick();
  countdownTimer = setInterval(tick, 1000);
}

// ---------------------------------------------------------------- start

const user = await requireLogin();
if (user) {
  mountUserNav(user);

  if (!bookingId) {
    stop('Nothing to pay for', 'Choose your seats in the stadium to start a booking.');
  } else {
    $('back').href = '/checkout.html?booking=' + encodeURIComponent(bookingId);
    try {
      const [booking, config] = await Promise.all([
        authedApi(`/api/bookings/${encodeURIComponent(bookingId)}`),
        authedApi('/api/payments/methods').catch(() => ({ banks: {} }))
      ]);

      if (booking.status === 'CONFIRMED') {
        location.replace('/confirmation.html?booking=' + encodeURIComponent(booking.id));
      } else if (booking.status !== 'PENDING') {
        stop('This booking is no longer open',
          booking.status === 'EXPIRED'
            ? 'The hold ran out and the seats went back on sale.'
            : 'The booking was cancelled, so the seats were released.');
      } else {
        $('match').textContent = booking.matchName;
        $('reference').textContent = booking.reference;
        $('seat-count').textContent = String(booking.seats.length);
        $('total').textContent = money(booking.totalAmount);
        $('apay-amount').textContent = money(booking.totalAmount);

        // dataset and aria-* cannot go through Object.assign, so they are set per button.
        banks = config.banks || {};
        $('banks').replaceChildren(...Object.entries(banks).map(([code, name]) => {
          const button = el('button', { type: 'button', className: 'bank', textContent: name });
          button.dataset.code = code;
          button.setAttribute('aria-pressed', 'false');
          return button;
        }));

        $('status').textContent = '';
        $('layout').hidden = false;
        showMethod('CARD');
        startCountdown(booking.expiresAt);
      }
    } catch (error) {
      stop('Could not open that booking', error.message || 'Please choose your seats again.');
    }
  }
}
