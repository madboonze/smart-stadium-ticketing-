import { $, el, money, when, toast } from '/common.js';
import { requireLogin, mountUserNav, authedApi } from '/auth.js';

/**
 * Review step: what is held, for how much, and for how much longer.
 *
 * <p>The countdown is read from the booking's own expiry rather than counted up from
 * when the page opened, so reloading does not give anybody extra time.</p>
 */

const bookingId = new URLSearchParams(location.search).get('booking');

function stop(title, text) {
  $('status').textContent = '';
  $('layout').hidden = true;
  $('gone').hidden = false;
  $('gone-title').textContent = title;
  $('gone-text').textContent = text;
}

function paint(booking) {
  $('match').textContent = booking.matchName;
  $('where').textContent = [booking.stadiumName, booking.city, when(booking.kickoff)]
    .filter(Boolean).join(' · ');
  $('reference').textContent = booking.reference;
  $('seat-count').textContent = String(booking.seats.length);
  $('total').textContent = money(booking.totalAmount);
  $('pay').href = '/payment.html?booking=' + encodeURIComponent(booking.id);

  $('seats').replaceChildren(...booking.seats.map((seat) => el('tr', {},
    el('td', { textContent: seat.seatLabel }),
    el('td', { textContent: seat.status === 'HELD' ? 'Held for you' : seat.status }),
    el('td', { className: 'right', textContent: money(seat.price) }))));

  $('status').textContent = '';
  $('layout').hidden = false;
}

/** Ticks the hold countdown down to zero, then tells the customer it has gone. */
function startCountdown(expiresAt) {
  if (!expiresAt) return;
  const deadline = new Date(expiresAt).getTime();
  if (Number.isNaN(deadline)) return;

  const tick = () => {
    const left = deadline - Date.now();
    if (left <= 0) {
      clearInterval(timer);
      stop('The hold on these seats ran out',
        'They have gone back on sale. Choose your seats again to start a new booking.');
      return;
    }
    const total = Math.floor(left / 1000);
    const minutes = String(Math.floor(total / 60)).padStart(2, '0');
    const seconds = String(total % 60).padStart(2, '0');
    $('countdown').textContent = `${minutes}:${seconds}`;
    $('hold').classList.toggle('urgent', left < 120_000);
  };

  tick();
  const timer = setInterval(tick, 1000);
}

$('give-up').addEventListener('click', async () => {
  const button = $('give-up');
  button.disabled = true;
  button.textContent = 'Releasing…';
  try {
    await authedApi(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, { method: 'POST' });
    location.href = '/?released=1';
  } catch (error) {
    toast(error.message || 'Could not release the seats.');
    button.disabled = false;
    button.textContent = 'Release these seats';
  }
});

// ---------------------------------------------------------------- start

const user = await requireLogin();
if (user) {
  mountUserNav(user);

  if (!bookingId) {
    stop('No booking to review', 'Choose your seats in the stadium to start a booking.');
  } else {
    try {
      const booking = await authedApi(`/api/bookings/${encodeURIComponent(bookingId)}`);
      if (booking.status === 'CONFIRMED') {
        location.replace('/confirmation.html?booking=' + encodeURIComponent(booking.id));
      } else if (booking.status !== 'PENDING') {
        stop('This booking is no longer open',
          booking.status === 'EXPIRED'
            ? 'The hold ran out and the seats went back on sale.'
            : 'The booking was cancelled, so the seats were released.');
      } else {
        paint(booking);
        startCountdown(booking.expiresAt);
      }
    } catch (error) {
      stop('Could not open that booking', error.message || 'Please try choosing your seats again.');
    }
  }
}
