import { $, when, el, api, money, toast } from '/common.js';
import { requireAdmin, mountUserNav, authedApi } from '/auth.js';

/**
 * The administrator console.
 *
 * <p>It now uses the same signed-in session as the rest of the site rather than its own
 * login box: {@link requireAdmin} sends a customer to the dashboard and an anonymous
 * visitor to the login page, so this page is only ever drawn for an administrator.</p>
 */

const STATUS = {
  SCHEDULED: 'Scheduled', ON_SALE: 'On sale', SOLD_OUT: 'Sold out',
  COMPLETED: 'Completed', CANCELLED: 'Cancelled'
};
const BOOKING_TONE = {
  CONFIRMED: '#0b8a55', PENDING: '#e8912a', EXPIRED: 'var(--soft)', CANCELLED: 'var(--soft)'
};
const PAYMENT_TONE = { SUCCESS: '#0b8a55', FAILED: '#c4124a', PENDING: '#e8912a' };
const METHODS = { APPLE_PAY: 'Apple Pay', CARD: 'Card', NET_BANKING: 'Net banking', UNPAID: '—' };

const option = (value, text) => el('option', { value, textContent: text });

const fill = (select, options) => {
  const current = select.value;
  select.replaceChildren(...options);
  if ([...select.options].some((o) => o.value === current)) select.value = current;
};

function tag(text, tone) {
  const node = el('span', { className: 'tag', textContent: text });
  node.style.setProperty('--tone', tone || 'var(--soft)');
  return node;
}

const cell = (text, className) => el('td', className ? { className, textContent: text } : { textContent: text });

// ---------------------------------------------------------------- tabs

$('tabs').addEventListener('click', (event) => {
  const tab = event.target.closest('.tab');
  if (!tab) return;
  for (const other of $('tabs').querySelectorAll('.tab')) {
    other.setAttribute('aria-pressed', String(other === tab));
    $('panel-' + other.dataset.panel).hidden = other !== tab;
  }
});

// ---------------------------------------------------------------- rendering

function renderStats(overview) {
  $('stats').replaceChildren(...[
    ['Revenue taken', money(overview.revenue), 'var(--hot)'],
    ['Confirmed bookings', overview.bookingsConfirmed, '#0b8a55'],
    ['Awaiting payment', overview.bookingsPending, '#e8912a'],
    ['Registered users', overview.registeredAccounts, 'var(--blue)'],
    ['Seats sold or held', Number(overview.seatsTaken).toLocaleString('en'), 'var(--vip)'],
    ['Seats free', Number(overview.seatsAvailable).toLocaleString('en'), 'var(--violet)'],
    ['Matches', overview.matches, 'var(--premium)'],
    ['Failed payments', overview.paymentsFailed, '#c4124a']
  ].map(([label, value, tone]) => {
    const box = el('div', { className: 'stat' },
      el('b', { textContent: String(value) }), el('span', { textContent: label }));
    box.style.setProperty('--tone', tone);
    return box;
  }));
}

function renderMatches(matches) {
  $('matches').replaceChildren(...matches.map((m) => {
    const actions = el('td');
    const action = (label, path) => actions.append(el('button', {
      type: 'button', className: 'btn quiet', textContent: label,
      onclick: () => run(
        () => authedApi(`/api/matches/${encodeURIComponent(m.id)}/${path}`, { method: 'POST' }),
        'Match updated.')
    }));
    if (m.status === 'SCHEDULED') action('Put on sale', 'on-sale');
    if (m.status === 'ON_SALE') action('Mark sold out', 'sold-out');
    if (m.status === 'ON_SALE' || m.status === 'SOLD_OUT') action('Complete', 'complete');
    if (m.status !== 'COMPLETED' && m.status !== 'CANCELLED') action('Cancel', 'cancel');
    return el('tr', {},
      cell(`${m.homeTeam} v ${m.awayTeam}`),
      cell(when(m.kickoff)),
      cell(m.stadiumName),
      el('td', {}, tag(STATUS[m.status] || m.status,
        m.status === 'ON_SALE' ? '#0b8a55' : m.status === 'SCHEDULED' ? 'var(--violet)' : 'var(--soft)')),
      actions);
  }));
}

function renderBookings(rows) {
  if (!rows.length) {
    $('bookings').replaceChildren(el('tr', {},
      el('td', { colSpan: 9, className: 'empty', textContent: 'No bookings yet.' })));
    return;
  }
  $('bookings').replaceChildren(...rows.map((b) => el('tr', {},
    cell(b.reference),
    cell(`${b.customerName} (${b.customerEmail})`),
    cell(b.matchName),
    cell(String(b.seatCount), 'num'),
    cell(money(b.totalAmount), 'num'),
    el('td', {}, tag(b.status, BOOKING_TONE[b.status])),
    cell(METHODS[b.paymentMethod] || b.paymentMethod || '—'),
    cell(b.transactionId || '—'),
    cell(when(b.createdAt)))));
}

function renderPayments(rows) {
  if (!rows.length) {
    $('payments').replaceChildren(el('tr', {},
      el('td', { colSpan: 6, className: 'empty', textContent: 'No payments yet.' })));
    return;
  }
  $('payments').replaceChildren(...rows.map((p) => {
    const detail = p.cardLast4 ? `${p.cardBrand} ending ${p.cardLast4}`
      : p.bankName ? p.bankName
      : p.failureReason ? p.failureReason : '—';
    return el('tr', {},
      cell(p.transactionId),
      cell(METHODS[p.method] || p.method),
      cell(money(p.amount), 'num'),
      el('td', {}, tag(p.status, PAYMENT_TONE[p.status])),
      cell(detail),
      cell(when(p.createdAt)));
  }));
}

function renderUsers(rows) {
  $('users').replaceChildren(...rows.map((u) => el('tr', {},
    cell(u.fullName),
    cell(u.username || '—'),
    cell(u.email),
    cell(u.phoneNumber || '—'),
    el('td', {}, tag(u.role === 'ADMIN' ? 'Admin' : 'Customer',
      u.role === 'ADMIN' ? 'var(--vip)' : 'var(--violet)')),
    cell(String(u.bookings), 'num'),
    cell(when(u.createdAt)))));
}

function renderSeating(rows) {
  if (!rows.length) {
    $('seating').replaceChildren(el('tr', {},
      el('td', { colSpan: 8, className: 'empty', textContent: 'No sections yet.' })));
    return;
  }
  $('seating').replaceChildren(...rows.map((s) => {
    const taken = s.capacity - s.availableSeats;
    const pct = s.capacity ? Math.round((taken / s.capacity) * 100) : 0;
    const fillBar = el('i');
    fillBar.style.width = pct + '%';

    const input = el('input', { className: 'price-input', type: 'number', min: '1',
      value: String(Math.round(Number(s.basePrice))) });
    const save = el('button', { type: 'button', className: 'btn quiet', textContent: 'Save',
      onclick: () => run(async () => {
        const basePrice = Number(input.value);
        if (!basePrice || basePrice <= 0) throw new Error('Enter a price greater than zero.');
        const result = await authedApi(
          `/api/admin/sections/${encodeURIComponent(s.sectionId)}/price`,
          { method: 'POST', body: { stadiumId: s.stadiumId, standId: s.standId, basePrice } });
        toast(result.message);
      }, null) });

    return el('tr', {},
      cell(s.stadiumName),
      cell(s.standName),
      cell(`${s.code} · ${s.name}`),
      cell(s.category),
      cell(Number(s.availableSeats).toLocaleString('en'), 'num'),
      cell(Number(s.capacity).toLocaleString('en'), 'num'),
      el('td', {}, el('div', { className: 'bar' }, fillBar)),
      el('td', {}, input, ' ', save));
  }));
}

// ---------------------------------------------------------------- gate

/**
 * Gate check-in. This lives here rather than on the customer's tickets page: admitting
 * somebody is a steward's job, and a customer admitting their own ticket early would
 * burn it before they reached the turnstile.
 */
const SCAN = {
  ADMITTED: 'Admitted. Enjoy the match.',
  ALREADY_USED: 'Already used. Do not admit.',
  INVALID: 'Invalid code. Do not admit.',
  UNKNOWN_TICKET: 'Unknown ticket. Do not admit.'
};

$('checkin').addEventListener('click', async () => {
  const code = $('code').value.trim();
  if (!code) return toast('Scan or paste a ticket code first.');
  try {
    const result = await api('/api/tickets/check-in', { method: 'POST', body: { code } });
    $('result').textContent = SCAN[result.result] || result.result;
    $('result').className = result.admitted ? 'ok' : 'bad';
    if (result.admitted) $('code').value = '';
  } catch (error) {
    toast(error.message);
  }
});

// ---------------------------------------------------------------- loading

async function refresh() {
  const [overview, stadiums, matches, bookings, payments, users, seating] = await Promise.all([
    authedApi('/api/admin/overview'),
    api('/api/stadiums'),
    api('/api/matches'),
    authedApi('/api/admin/bookings'),
    authedApi('/api/admin/payments'),
    authedApi('/api/admin/users'),
    authedApi('/api/admin/availability')
  ]);

  renderStats(overview);
  renderMatches(matches);
  renderBookings(bookings);
  renderPayments(payments);
  renderUsers(users);
  renderSeating(seating);

  const inventories = await Promise.all(stadiums.map((s) =>
    api(`/api/stadiums/${encodeURIComponent(s.id)}/inventory`)));
  const stadiumOptions = () => [...stadiums]
    .sort((a, b) => b.capacity - a.capacity)
    .map((s) => option(s.id, `${s.name}, ${s.city}`));

  fill($('match-form').elements.stadiumId, stadiumOptions());
  fill($('stand-form').elements.stadiumId, stadiumOptions());
  fill($('section-form').elements.stand, inventories.flatMap((inv) =>
    inv.stands.map((stand) => option(`${inv.id}|${stand.id}`, `${inv.name}: ${stand.name}`))));
}

async function run(task, success) {
  try {
    await task();
    if (success) toast(success);
    await refresh();
  } catch (error) {
    if (error.status === 401) {
      toast('Your session ended. Please sign in again.');
      setTimeout(() => location.replace('/login.html?flash=expired'), 1200);
    } else {
      toast(error.message);
    }
  }
}

function onSubmit(id, task, success) {
  $(id).addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    const data = Object.fromEntries(new FormData(form));
    run(async () => { await task(data); form.reset(); }, success);
  });
}

onSubmit('match-form',
  (data) => authedApi('/api/admin/matches', { method: 'POST', body: data }),
  'Match created.');

onSubmit('stadium-form',
  (data) => authedApi('/api/admin/stadiums', { method: 'POST', body: data }),
  'Stadium created.');

onSubmit('stand-form', ({ stadiumId, name }) =>
  authedApi(`/api/admin/stadiums/${encodeURIComponent(stadiumId)}/stands`,
    { method: 'POST', body: { name } }), 'Stand added.');

onSubmit('section-form', ({ stand, basePrice, rowCount, seatsPerRow, ...rest }) => {
  const [stadiumId, standId] = stand.split('|');
  return authedApi(
    `/api/admin/inventory/stadiums/${encodeURIComponent(stadiumId)}/stands/${encodeURIComponent(standId)}/sections`,
    {
      method: 'POST',
      body: { ...rest, basePrice: Number(basePrice), rowCount: Number(rowCount),
        seatsPerRow: Number(seatsPerRow) }
    });
}, 'Section added.');

// ---------------------------------------------------------------- start

const admin = await requireAdmin();
if (admin) {
  mountUserNav(admin);
  $('whoami').textContent = `Signed in as ${admin.fullName}. Everything here is live data.`;
  try {
    await refresh();
  } catch (error) {
    toast(error.message || 'Could not load the control room.');
  }
}
