import { $, money, when, el, toast } from '/common.js';
import { requireLogin, mountUserNav, authedApi, downloadAuthed } from '/auth.js';

/**
 * Booking history, read from the database.
 *
 * <p>A confirmed booking shows its tickets straight away, in the same card design as the
 * confirmation page: match, seat, QR code and ticket number. There is nothing to click
 * through to and no code to enter anywhere.</p>
 *
 * <p>The bookings are drawn <em>before</em> their tickets are fetched, and each ticket
 * request is independent. A slow or failing ticket call therefore affects one booking
 * card rather than leaving the whole page sitting on "Loading".</p>
 *
 * <p>The server scopes {@code /api/bookings/mine} to the signed-in account, so a
 * customer only ever sees their own bookings.</p>
 */

const STATE = {
  PENDING: { label: 'Awaiting payment', tone: '#e8912a' },
  CONFIRMED: { label: 'Confirmed', tone: '#0b8a55' },
  CANCELLED: { label: 'Cancelled', tone: 'var(--soft)' },
  EXPIRED: { label: 'Expired', tone: 'var(--soft)' }
};

const METHODS = {
  APPLE_PAY: 'Apple Pay',
  CARD: 'Card',
  NET_BANKING: 'Net banking'
};

/** "232-J-08" reads as "Block 232, row J, seat 8". */
function seatName(label) {
  const parts = /^(\w+)-([A-Z]+)-(\d+)$/.exec(label || '');
  if (!parts) return label || '';
  const [, code, row, number] = parts;
  const place = code.startsWith('SB') ? `Skybox ${code.slice(2)}`
    : code.startsWith('BOX') ? `Hospitality Box ${code.slice(3)}` : `Block ${code}`;
  return `${place}, row ${row}, seat ${Number(number)}`;
}

const fact = (label, value) => el('div', {},
  el('span', { textContent: label }), el('b', { textContent: value || '—' }));

function badge(text, tone) {
  const node = el('span', { className: 'state', textContent: text });
  node.style.setProperty('--tone', tone || 'var(--soft)');
  return node;
}

// ---------------------------------------------------------------- one ticket

/**
 * One ticket, in the same shape as the confirmation page: a coloured header with the
 * match, then the seat, the QR code and the ticket number.
 */
function ticketCard(ticket, booking) {
  return el('article', { className: 'tk' },
    el('header', {},
      el('h3', { textContent: booking.matchName }),
      el('small', { textContent: `${booking.stadiumName} · ${money(ticket.price)}` })),
    el('div', { className: 'body' },
      el('b', { textContent: ticket.seatLabel }),
      el('img', {
        src: `/api/tickets/${encodeURIComponent(ticket.ticketId)}/qr`,
        alt: `QR code for seat ${ticket.seatLabel}`,
        loading: 'lazy'
      }),
      el('p', { className: 'code', textContent: ticket.ticketId })));
}

// ---------------------------------------------------------------- one booking

function bookingCard(booking) {
  const look = STATE[booking.status] || { label: booking.status, tone: 'var(--soft)' };
  const paid = (booking.payments || []).find((p) => p.status === 'SUCCESS');
  const lastFailure = (booking.payments || []).filter((p) => p.status === 'FAILED').pop();

  const details = el('div', { className: 'kv' },
    fact('Booking ID', booking.reference),
    fact('Stadium', [booking.stadiumName, booking.city].filter(Boolean).join(', ')),
    fact('Kick-off', when(booking.kickoff)),
    fact('Booked', when(booking.createdAt)),
    fact('Payment', paid
      ? `${METHODS[paid.method] || paid.method}${paid.cardLast4 ? ` ending ${paid.cardLast4}` : ''}`
      : booking.status === 'PENDING' ? 'Not yet paid' : 'None'),
    fact('Transaction', paid ? paid.transactionId : '—'));

  const inner = el('div', { className: 'inner' }, details);

  if (lastFailure && booking.status === 'PENDING') {
    inner.insertBefore(el('p', { className: 'notice bad',
      textContent: 'Last payment attempt: ' + lastFailure.failureReason }), details);
  }

  // A slot the tickets drop into once they arrive, so the card can be shown at once.
  const slot = el('div');
  if (booking.status === 'CONFIRMED') {
    slot.append(el('p', { className: 'muted small', textContent: 'Loading your tickets…' }));
    inner.append(slot);
  } else {
    inner.append(el('div', { className: 'seatlist' },
      ...booking.seats.map((seat) => el('span', { textContent: seatName(seat.seatLabel) }))));
  }

  // ---- actions
  const actions = el('div', { className: 'acts' });
  if (booking.status === 'CONFIRMED') {
    const pdf = el('button', { type: 'button', className: 'btn hot', textContent: 'Download PDF' });
    pdf.addEventListener('click', () => downloadPdf(booking, pdf));
    actions.append(pdf);
  } else if (booking.status === 'PENDING') {
    actions.append(el('a', { className: 'btn hot',
      href: '/payment.html?booking=' + encodeURIComponent(booking.id), textContent: 'Pay now' }));
    actions.append(el('a', { className: 'btn quiet',
      href: '/checkout.html?booking=' + encodeURIComponent(booking.id), textContent: 'Review' }));
  } else {
    actions.append(el('a', { className: 'btn quiet', href: '/', textContent: 'Book again' }));
  }
  inner.append(actions);

  const card = el('article', { className: 'booking' },
    el('header', {},
      el('div', {},
        el('h2', { textContent: booking.matchName }),
        el('div', { className: 'sub',
          textContent: `${booking.seats.length} seat${booking.seats.length === 1 ? '' : 's'}` })),
      el('div', { className: 'right' },
        el('div', { className: 'amount', textContent: money(booking.totalAmount) }),
        badge(look.label, look.tone))),
    inner);

  return { card, slot };
}

/**
 * Fetches the tickets for one confirmed booking and drops them into its card.
 *
 * <p>Asking for them also re-registers them with the gate, which is what makes the QR
 * images resolve after a restart.</p>
 */
async function fillTickets(booking, slot) {
  try {
    const tickets = await authedApi(`/api/bookings/${encodeURIComponent(booking.id)}/tickets`);
    if (!tickets.length) {
      slot.replaceChildren(el('p', { className: 'muted small',
        textContent: 'No tickets were issued for this booking.' }));
      return;
    }
    slot.replaceChildren(
      el('h3', { className: 'ticket-head', textContent: 'Your tickets' }),
      el('p', { className: 'muted small',
        textContent: 'Show the QR code at the gate. Each ticket admits one person once.' }),
      el('div', { className: 'tickets' }, ...tickets.map((t) => ticketCard(t, booking))));
  } catch (error) {
    slot.replaceChildren(el('p', { className: 'muted small',
      textContent: 'Could not load the tickets for this booking: '
        + (error.message || 'please refresh the page.') }));
  }
}

async function downloadPdf(booking, button) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = 'Preparing…';
  try {
    await downloadAuthed(`/api/bookings/${encodeURIComponent(booking.id)}/pdf`,
      `smart-stadium-${booking.reference}.pdf`);
  } catch (error) {
    toast(error.message || 'Could not build the PDF.');
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

// ---------------------------------------------------------------- start

const user = await requireLogin();
if (user) {
  mountUserNav(user);
  try {
    const bookings = await authedApi('/api/bookings/mine');

    if (!bookings.length) {
      $('status').replaceChildren('You have not booked anything yet. ',
        el('a', { href: '/', textContent: 'Choose your seats' }));
    } else {
      const waiting = bookings.filter((b) => b.status === 'PENDING').length;
      $('status').textContent = waiting
        ? `${bookings.length} booking${bookings.length === 1 ? '' : 's'}, ${waiting} awaiting payment.`
        : `${bookings.length} booking${bookings.length === 1 ? '' : 's'}.`;

      // Draw everything first, then fill the tickets in. The page is usable immediately
      // and one slow ticket call cannot hold up the rest.
      const built = bookings.map((booking) => ({ booking, ...bookingCard(booking) }));
      $('bookings').replaceChildren(...built.map((b) => b.card));

      for (const { booking, slot } of built) {
        if (booking.status === 'CONFIRMED') fillTickets(booking, slot);
      }
    }
  } catch (error) {
    $('status').textContent = error.message || 'Could not load your bookings.';
  }
}
