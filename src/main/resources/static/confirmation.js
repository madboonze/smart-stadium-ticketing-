import { $, el, money, when, toast } from '/common.js';
import { requireLogin, mountUserNav, authedApi, downloadAuthed } from '/auth.js';

/**
 * The ticket step: what was bought, what was paid, and the QR codes.
 *
 * <p>The QR image is the SVG the Java side produced from its own generator, so the same
 * code works here and at the gate.</p>
 */

const bookingId = new URLSearchParams(location.search).get('booking');

const METHODS = {
  APPLE_PAY: 'Apple Pay',
  CARD: 'Credit or debit card',
  NET_BANKING: 'Net banking'
};

function stop(title, text) {
  $('status').textContent = '';
  $('wrap').hidden = true;
  $('gone').hidden = false;
  $('gone-title').textContent = title;
  $('gone-text').textContent = text;
}

/**
 * One ticket card. The QR image comes from the existing
 * {@code GET /api/tickets/{id}/qr} endpoint, which is the same SVG the gate scanner
 * reads, so there is only ever one QR generator in the project.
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
        alt: `QR code for seat ${ticket.seatLabel}`
      }),
      el('p', { className: 'code', textContent: ticket.ticketId })));
}

const user = await requireLogin();
if (user) {
  mountUserNav(user);

  if (!bookingId) {
    stop('No booking to show', 'Open one from My bookings.');
  } else {
    try {
      const booking = await authedApi(`/api/bookings/${encodeURIComponent(bookingId)}`);

      if (booking.status !== 'CONFIRMED') {
        stop('This booking is not confirmed',
          booking.status === 'PENDING'
            ? 'It still has to be paid for.'
            : 'Its seats were released, so no tickets were issued.');
      } else {
        const tickets = await authedApi(
          `/api/bookings/${encodeURIComponent(bookingId)}/tickets`);

        const paid = (booking.payments || []).find((p) => p.status === 'SUCCESS');
        $('headline').textContent =
          `You're in. ${tickets.length} seat${tickets.length > 1 ? 's' : ''} booked.`;
        $('subline').textContent =
          `${booking.matchName} at ${booking.stadiumName}${booking.city ? ', ' + booking.city : ''}.`;
        $('reference').textContent = 'Reference ' + booking.reference;

        $('match').textContent = booking.matchName;
        $('where').textContent = [booking.stadiumName, booking.city].filter(Boolean).join(', ');
        $('kickoff').textContent = when(booking.kickoff) || '—';
        $('seat-count').textContent = String(tickets.length);
        $('total').textContent = money(booking.totalAmount);

        if (paid) {
          const extra = paid.cardLast4
            ? ` ${paid.cardBrand} ending ${paid.cardLast4}`
            : paid.bankName ? ` · ${paid.bankName}` : '';
          $('method').textContent = (METHODS[paid.method] || paid.method) + extra;
          $('transaction').textContent = paid.transactionId;
        }

        $('tickets').replaceChildren(...tickets.map((t) => ticketCard(t, booking)));

        $('download').addEventListener('click', async (event) => {
          const button = event.currentTarget;
          button.disabled = true;
          const label = button.textContent;
          button.textContent = 'Preparing…';
          try {
            await downloadAuthed(`/api/bookings/${encodeURIComponent(booking.id)}/pdf`,
              `smart-stadium-${booking.reference}.pdf`);
          } catch (error) {
            toast(error.message || 'Could not build the PDF.');
          } finally {
            button.disabled = false;
            button.textContent = label;
          }
        });

        $('status').textContent = '';
        $('wrap').hidden = false;
      }
    } catch (error) {
      stop('Could not open that booking', error.message || 'Please try again from My bookings.');
    }
  }
}
