import { $, when, el, api, toast } from '/common.js';

let token = '';
const STATUS = { SCHEDULED: 'Scheduled', ON_SALE: 'On sale', SOLD_OUT: 'Sold out', COMPLETED: 'Completed', CANCELLED: 'Cancelled' };

const option = (value, text) => el('option', { value, textContent: text });
const fill = (select, options) => {
  const current = select.value;
  select.replaceChildren(...options);
  if ([...select.options].some((o) => o.value === current)) select.value = current;
};

async function refresh() {
  const [dashboard, stadiums, matches] = await Promise.all([
    api('/api/admin/dashboard', { token }), api('/api/stadiums'), api('/api/matches')]);
  const inventories = await Promise.all(stadiums.map((s) => api(`/api/stadiums/${encodeURIComponent(s.id)}/inventory`)));
  const sum = (key) => stadiums.reduce((total, s) => total + Number(s[key] || 0), 0);

  $('stats').replaceChildren(...[
    ['Seats free', sum('availableSeats'), 'var(--regular)'],
    ['Seats sold or held', sum('capacity') - sum('availableSeats'), 'var(--vip)'],
    ['Matches', matches.length, 'var(--violet)'],
    ['Accounts', dashboard.registeredAccounts, 'var(--blue)']
  ].map(([label, value, colour]) => {
    const box = el('div', { className: 'stat' }, el('b', { textContent: value.toLocaleString('en') }), label);
    box.style.setProperty('--tone', colour);
    return box;
  }));

  const stadiumOptions = () => [...stadiums].sort((a, b) => b.capacity - a.capacity).map((s) => option(s.id, `${s.name}, ${s.city}`));
  fill($('match-form').elements.stadiumId, stadiumOptions());
  fill($('stand-form').elements.stadiumId, stadiumOptions());
  fill($('section-form').elements.stand, inventories.flatMap((inv) =>
    inv.stands.map((stand) => option(`${inv.id}|${stand.id}`, `${inv.name}: ${stand.name}`))));

  $('matches').replaceChildren(...matches.map((m) => {
    const actions = el('td');
    const action = (label, path) => actions.append(el('button', {
      type: 'button', className: 'btn quiet', textContent: label,
      onclick: () => run(() => api(`/api/matches/${encodeURIComponent(m.id)}/${path}`, { method: 'POST', token }), `Match updated.`)
    }));
    if (m.status === 'SCHEDULED') action('Put on sale', 'on-sale');
    if (m.status === 'ON_SALE') action('Mark sold out', 'sold-out');
    if (m.status === 'ON_SALE' || m.status === 'SOLD_OUT') action('Complete', 'complete');
    if (m.status !== 'COMPLETED' && m.status !== 'CANCELLED') action('Cancel', 'cancel');
    return el('tr', {},
      el('td', { textContent: `${m.homeTeam} v ${m.awayTeam}` }),
      el('td', { textContent: when(m.kickoff) }),
      el('td', { textContent: m.stadiumName }),
      el('td', { textContent: STATUS[m.status] || m.status }),
      actions);
  }));
}

function signedOut(message = '') {
  token = '';
  $('panel').hidden = true;
  $('login').hidden = false;
  $('login-error').textContent = message;
}

async function run(task, success) {
  try {
    await task();
    toast(success);
    await refresh();
  } catch (error) {
    if (error.status === 401) signedOut('Your session ended. Sign in again.');
    else toast(error.message);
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

onSubmit('match-form', (data) => api('/api/admin/matches', { method: 'POST', token, body: data }), 'Match created and on sale.');
onSubmit('stadium-form', (data) => api('/api/admin/stadiums', { method: 'POST', token, body: data }), 'Stadium created.');
onSubmit('stand-form', ({ stadiumId, name }) =>
  api(`/api/admin/stadiums/${encodeURIComponent(stadiumId)}/stands`, { method: 'POST', token, body: { name } }), 'Stand added.');
onSubmit('section-form', ({ stand, basePrice, rowCount, seatsPerRow, ...rest }) => {
  const [stadiumId, standId] = stand.split('|');
  return api(`/api/admin/inventory/stadiums/${encodeURIComponent(stadiumId)}/stands/${encodeURIComponent(standId)}/sections`, {
    method: 'POST', token,
    body: { ...rest, basePrice: Number(basePrice), rowCount: Number(rowCount), seatsPerRow: Number(seatsPerRow) }
  });
}, 'Section added.');

$('login').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('login-error').textContent = '';
  try {
    const account = await api('/api/auth/secure/login', { method: 'POST', body: Object.fromEntries(new FormData(event.target)) });
    if (account.role !== 'ADMIN') throw new Error('This account is not an administrator.');
    token = account.token;
    event.target.reset();
    $('login').hidden = true;
    $('panel').hidden = false;
    await refresh();
  } catch (error) {
    signedOut(error.message);
  }
});

$('logout').addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST', token }).catch(() => {});
  signedOut();
});
