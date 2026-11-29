import { $, money, when, el, api, toast, savedTickets, saveTickets } from '/common.js';

/** "232-J-08" reads as "Block 232, J8". */
function seatName(label) {
  const parts = /^(\w+)-([A-Z]+)-(\d+)$/.exec(label);
  if (!parts) return label;
  const [, code, row, number] = parts;
  const place = code.startsWith('SB') ? `Skybox ${code.slice(2)}` : `Block ${code}`;
  return `${place}, ${row}${Number(number)}`;
}

function card(ticket) {
  const use = el('button', {
    type: 'button', className: 'btn quiet', textContent: 'Send to gate',
    onclick: () => { $('code').value = ticket.qrPayload; $('result').textContent = ''; $('checkin').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  });
  return el('article', { className: 'ticket' },
    el('header', {},
      el('h3', { textContent: ticket.match || 'Match ticket' }),
      el('div', { textContent: [when(ticket.kickoff), ticket.venue].filter(Boolean).join(', ') })),
    el('div', { className: 'body' },
      el('b', { textContent: seatName(ticket.seatLabel) }),
      ticket.zone ? el('div', { textContent: ticket.zone }) : null,
      el('div', { textContent: money(ticket.price) }),
      el('img', { src: `/api/tickets/${encodeURIComponent(ticket.ticketId)}/qr`, alt: `QR code for seat ${ticket.seatLabel}` }),
      el('p', { className: 'ref', textContent: ticket.bookingReference }),
      use));
}

async function load() {
  const saved = savedTickets();
  // The server keeps tickets in memory, so drop any it no longer knows about.
  const checked = await Promise.all(saved.map((t) =>
    api(`/api/tickets/${encodeURIComponent(t.ticketId)}`).then(() => t, (e) => (e.status === 404 ? null : t))));
  const live = checked.filter(Boolean);
  if (live.length !== saved.length) saveTickets(live);

  $('tickets').replaceChildren(...live.map(card));
  const booked = Number(new URLSearchParams(location.search).get('booked'));
  if (booked) $('heading').textContent = `You're in. ${booked} seat${booked > 1 ? 's' : ''} booked.`;
  if (live.length) {
    $('status').textContent = 'Show the QR code at the gate.';
  } else {
    $('status').replaceChildren(
      saved.length ? 'Your earlier tickets expired when the server restarted. ' : 'You have no tickets yet. ',
      el('a', { href: '/', textContent: 'Choose your seats' }));
  }
}

$('checkin').addEventListener('click', async () => {
  const code = $('code').value.trim();
  if (!code) return toast('Paste a ticket code first.');
  const messages = {
    ADMITTED: 'Admitted. Enjoy the match.',
    ALREADY_USED: 'Already used. Do not admit.',
    INVALID: 'Invalid code. Do not admit.',
    UNKNOWN_TICKET: 'Unknown ticket. Do not admit.'
  };
  try {
    const result = await api('/api/tickets/check-in', { method: 'POST', body: { code } });
    $('result').textContent = messages[result.result] || result.result;
    $('result').className = result.admitted ? 'ok' : 'bad';
  } catch (error) {
    toast(error.message);
  }
});

load().catch((error) => { $('status').textContent = error.message; });
