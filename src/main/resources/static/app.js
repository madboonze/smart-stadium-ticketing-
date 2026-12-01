import { $, money, when, el, api, toast } from '/common.js';
import { VENUES, WANKHEDE_NAME } from '/venues.js';
import { requireLogin, mountUserNav, authedApi } from '/auth.js';

const MAX_SEATS = 8;
const state = {
  stadium: null, match: null, sections: new Map(), seats: new Map(), chosen: [],
  arena: null, level: 'aerial', zone: null, code: null, seat: null,
  venue: VENUES.football
};

// ------------------------------------------------------------------ data from the Java API

function readStadium(data) {
  state.stadium = data;
  state.sections.clear();
  state.seats.clear();
  for (const stand of data.stands) {
    for (const section of stand.sections) {
      if (!state.venue.place(section.code)) continue;
      const entry = { code: section.code, name: section.name, zone: stand.name, rows: section.rows, seats: [] };
      state.sections.set(section.code, entry);
      for (const row of section.rows) {
        row.seats.forEach((seat, i) => {
          Object.assign(seat, { price: Number(seat.price), row: row.label, number: i + 1, code: section.code });
          state.seats.set(seat.id, seat);
          entry.seats.push(seat);
        });
      }
    }
  }
}

const isBox = (code) => state.venue.isBox(code);
const title = (section) => state.venue.title(section);
const free = (list) => list.filter((s) => s.status === 'AVAILABLE');
const cheapest = (list) => Math.min(...(free(list).length ? free(list) : list).map((s) => s.price));
const zoneSections = (zone) => [...state.sections.values()].filter((s) => s.zone === zone);
const gate = (zone) => state.venue.gate(zone);

/** The skybox with free chairs closest to a zone: its own first, then any. */
function skyboxFor(zone) {
  const open = [...state.sections.values()].filter((s) => isBox(s.code) && free(s.seats).length);
  return open.find((s) => s.zone === zone) || open[0] || null;
}

// ------------------------------------------------------------------ small pieces of interface

function card(small, heading, note, cost, { sold = false, image = null } = {}) {
  const hover = $('hover');
  hover.className = 'hover' + (sold ? ' sold' : '');
  hover.replaceChildren(
    ...(image ? [el('img', { src: image, alt: '' })] : []),
    el('div', { className: 'info' }, el('small', { textContent: small }), el('b', { textContent: heading }), el('small', { textContent: note })),
    el('div', { className: 'cost' }, el('small', { textContent: 'AED' }),
      el('strong', { textContent: cost === null ? 'n/a' : cost.toLocaleString('en') })));
  hover.hidden = false;
}

const thumbnails = new Map();
function thumbnail(id) {
  if (!thumbnails.has(id)) thumbnails.set(id, state.arena.snapshot(id));
  return thumbnails.get(id);
}

function onHover(found, x, y) {
  if (!found || !$('ticket').hidden) { $('hover').hidden = true; return; }
  const section = state.sections.get(found.code);
  if (found.type === 'zone') {
    const seats = zoneSections(found.zone).flatMap((s) => s.seats);
    const left = free(seats).length;
    card('From', found.zone, left ? `${left.toLocaleString('en')} left` : 'Sold out', cheapest(seats), { sold: !left });
  } else if (found.type === 'seat') {
    const seat = state.seats.get(found.id);
    const taken = seat.status !== 'AVAILABLE';
    card(`${title(section)}, row ${seat.row}`, taken ? 'Taken' : `Seat ${seat.number}`,
      isBox(section.code) ? 'Leather armchair' : section.name, taken ? null : seat.price,
      { sold: taken, image: taken ? null : thumbnail(seat.id) });
  } else {
    const left = free(section.seats).length;
    card(isBox(section.code) ? 'VIP' : section.name, title(section), left ? `${left} left` : 'Sold out',
      cheapest(section.seats), { sold: !left });
  }
  const hover = $('hover');
  const half = hover.offsetWidth / 2;
  hover.style.left = `${Math.min(innerWidth - half - 8, Math.max(half + 8, x))}px`;
  hover.style.top = `${Math.max(hover.offsetHeight + 24, y)}px`;
}

function setScreen(level, { zone = null, code = null } = {}) {
  Object.assign(state, { level, zone, code });
  $('hover').hidden = $('ticket').hidden = $('actions').hidden = true;
  const section = code && state.sections.get(code);
  $('crumb').textContent = level === 'aerial' ? 'Whole stadium'
    : level === 'zone' ? `${zone}: choose a block`
    : level === 'block' ? `${zone}, ${title(section)}: choose a seat`
    : level === 'boxes' ? `${title(section)}: choose an armchair`
    : 'Your view. Drag to look around.';
  $('back').hidden = level === 'aerial';
  const key = (label, tone) => {
    const item = el('span', {}, el('i'), label);
    item.style.setProperty('--tone', tone);
    return item;
  };
  $('legend').replaceChildren(
    key(level === 'block' ? 'Free in this block' : 'Free', level === 'block' ? state.venue.colours.focused : level === 'boxes' ? state.venue.colours.box : state.venue.colours.free),
    key('Taken', state.venue.colours.taken), key('Yours', '#ff7a14'));
  $('scenic').hidden = !(level === 'aerial' && state.arena?.scenic);
}

// ------------------------------------------------------------------ moving between views

function showAerial() {
  setScreen('aerial');
  state.arena.aerial();
  $('scenic').textContent = 'Marine Drive view';
  $('scenic').setAttribute('aria-pressed', 'false');
}
function showZone(zone) { setScreen('zone', { zone }); state.arena.zoneView(zone); }
function showBlock(code) {
  setScreen('block', { zone: state.sections.get(code).zone, code });
  state.arena.blockView(code);
}
function showBoxes(code) {
  setScreen('boxes', { zone: state.sections.get(code).zone, code });
  state.arena.boxesView(code);
}

function back() {
  if (state.level === 'pov') {
    const code = state.seats.get(state.seat).code;
    return isBox(code) ? showBoxes(code) : showBlock(code);
  }
  if (!$('ticket').hidden) return closeTicket();
  if (state.level === 'block' || state.level === 'boxes') return showZone(state.zone);
  showAerial();
}

function onSelect(found) {
  if (!$('ticket').hidden) return;
  $('hover').hidden = true;
  state.arena.clearHover();
  if (found.type === 'zone') return showZone(found.zone);
  const section = state.sections.get(found.code);
  if (!free(section.seats).length) return toast(`${title(section)} is sold out.`);
  if (found.type === 'block') return showBlock(found.code);
  if (found.type === 'box') return showBoxes(found.code);
  pickSeat(found.id);
}

// ------------------------------------------------------------------ the ticket card

function marked() {
  return [...new Set([...state.chosen, state.seat].filter(Boolean))];
}

function pickSeat(id) {
  const seat = state.seats.get(id);
  if (seat.status !== 'AVAILABLE') return toast('That seat is taken.');
  if (!state.chosen.includes(id) && state.chosen.length >= MAX_SEATS) return toast(`You can book up to ${MAX_SEATS} seats at once.`);
  const section = state.sections.get(seat.code);
  setScreen(isBox(seat.code) ? 'boxes' : 'block', { zone: section.zone, code: seat.code });
  state.seat = id;
  state.arena.setChosen(marked());
  const picture = thumbnail(id);
  state.arena.closeUp(id);
  setTimeout(() => { if (state.seat === id && state.level !== 'pov') showTicket(seat, section, picture); }, 900);
}

const facts = (...pairs) => el('div', { className: 'facts' },
  ...pairs.map(([label, value]) => el('div', {}, el('small', { textContent: label }), el('b', { textContent: value }))));
const button = (label, className, onclick) => el('button', { type: 'button', className, textContent: label, onclick });

function pass({ vip, image, caption, small, heading, rows, price, buttons }) {
  const node = el('article', { className: 'pass' + (vip ? ' vip' : '') },
    el('figure', {}, el('img', { src: image, alt: caption }), el('figcaption', { textContent: caption })),
    el('div', { className: 'details' }, el('small', { textContent: small }), el('h2', { textContent: heading }), rows, ...buttons),
    el('div', { className: 'stub' }, el('small', { textContent: 'AED' }), el('div', { className: 'barcode' }),
      el('strong', { textContent: price.toLocaleString('en') })),
    el('button', { type: 'button', className: 'close', textContent: '×', ariaLabel: 'Close ticket', onclick: closeTicket }));
  $('ticket').replaceChildren(node);
  $('ticket').hidden = false;
}

function showTicket(seat, section, picture) {
  $('hover').hidden = true;
  const vip = isBox(section.code);
  const box = !vip && skyboxFor(section.zone);
  const buttons = [];
  if (box && cheapest(box.seats) > seat.price) {
    buttons.push(button(`Upgrade to ${state.venue.boxWord}, +${money(cheapest(box.seats) - seat.price)}`, 'btn hot', () => showUpgrade(box)));
  }
  buttons.push(button(vip ? 'See the view' : 'Keep my seat', buttons.length ? 'link' : 'btn hot', () => showView(seat.id)));
  pass({
    vip, image: picture, caption: vip ? 'Your view from the box' : 'Your view',
    small: vip ? 'VIP' : `${section.zone}, ${section.name}`, heading: title(section),
    rows: facts(['Row', seat.row], ['Seat', String(seat.number)], ['Gate', vip ? 'VIP' : gate(section.zone)]),
    price: seat.price, buttons
  });
}

function showUpgrade(box) {
  const sample = free(box.seats)[0];
  pass({
    vip: true, image: thumbnail(sample.id), caption: 'Your view from the box',
    small: `VIP, ${box.zone}`, heading: box.name,
    rows: facts(['Free chairs', String(free(box.seats).length)], ['Entry', 'VIP']),
    price: sample.price,
    buttons: [button('Choose your armchair', 'btn hot', () => { state.seat = null; state.arena.setChosen(state.chosen); showBoxes(box.code); }),
      button('Not now', 'link', () => showView(state.seat))]
  });
}

function closeTicket() {
  const code = state.code;
  state.seat = null;
  state.arena.setChosen(state.chosen);
  return isBox(code) ? showBoxes(code) : showBlock(code);
}

function showView(id) {
  const seat = state.seats.get(id);
  const section = state.sections.get(seat.code);
  state.seat = id;
  setScreen('pov', { zone: section.zone, code: seat.code });
  state.arena.pov(id);
  const total = marked().reduce((sum, s) => sum + state.seats.get(s).price, 0);
  const count = marked().length;
  $('actions').replaceChildren(
    button(count > 1 ? `Confirm ${count} tickets, ${money(total)}` : `Confirm ticket, ${money(total)}`, 'btn hot', book),
    button('Add another seat', 'btn quiet', () => {
      if (!state.chosen.includes(id)) state.chosen.push(id);
      state.seat = null;
      state.arena.setChosen(state.chosen);
      renderBasket();
      showZone(section.zone);
    }),
    button('Choose a different seat', 'btn quiet', () => {
      state.seat = null;
      state.arena.setChosen(state.chosen);
      renderBasket();
      isBox(seat.code) ? showBoxes(seat.code) : showBlock(seat.code);
    }));
  $('actions').hidden = false;
  renderBasket();
}

function renderBasket() {
  const box = $('basket');
  box.hidden = !state.chosen.length || state.level === 'pov';
  const items = state.chosen.map((id) => {
    const seat = state.seats.get(id);
    return el('li', {}, el('span', { textContent: `${seat.code} ${seat.row}${seat.number}, ${money(seat.price)}` }),
      button('Remove', 'link', () => {
        state.chosen = state.chosen.filter((x) => x !== id);
        state.arena.setChosen(marked());
        renderBasket();
      }));
  });
  box.replaceChildren(el('ul', {}, ...items), button(`Confirm ${state.chosen.length} seat${state.chosen.length > 1 ? 's' : ''}`, 'btn hot', () => { state.seat = null; book(); }));
}

// ------------------------------------------------------------------ booking

async function refresh() {
  readStadium(await api(`/api/stadiums/${encodeURIComponent(state.stadium.id)}/inventory?includeSeats=true`));
  build();
}

let booking = false;

/**
 * Hands the chosen seats over to checkout.
 *
 * <p>Choosing seats no longer sells them. The server puts them on a ten-minute hold and
 * creates a booking that still has to be paid for, and the customer goes to the checkout
 * page. Tickets are issued only once a payment succeeds.</p>
 */
async function book() {
  const ids = marked();
  if (!ids.length || booking) return;
  if (!state.match) return toast('No match is on sale, so these seats cannot be booked yet.');
  booking = true;
  try {
    const pending = await authedApi('/api/bookings', {
      method: 'POST',
      body: { stadiumId: state.stadium.id, matchId: state.match.id, seatIds: ids }
    });
    // The seats are held from here on, so leave the 3D page rather than redrawing it.
    location.href = '/checkout.html?booking=' + encodeURIComponent(pending.bookingId);
  } catch (error) {
    toast(error.message);
    state.chosen = [];
    state.seat = null;
    await refresh().catch(() => {});
    renderBasket();
    showAerial();
    booking = false;
  }
}

// ------------------------------------------------------------------ keyboard-friendly list

function fillSeats() {
  const section = state.sections.get($('list-block').value);
  $('list-seat').replaceChildren(...free(section.seats).map((s) =>
    el('option', { value: s.id, textContent: `Row ${s.row}, seat ${s.number}, ${money(s.price)}` })));
}

$('open-list').addEventListener('click', () => {
  if (!state.arena) return;
  $('list-block').replaceChildren(...[...state.sections.values()].filter((s) => free(s.seats).length).map((s) =>
    el('option', { value: s.code, textContent: `${s.zone}, ${title(s)}` })));
  if (state.code && free(state.sections.get(state.code).seats).length) $('list-block').value = state.code;
  fillSeats();
  $('list').returnValue = '';
  $('list').showModal();
});
$('list-block').addEventListener('change', fillSeats);
$('list').addEventListener('close', () => { if ($('list').returnValue === 'go') pickSeat($('list-seat').value); });
$('back').addEventListener('click', back);
$('scenic').addEventListener('click', () => {
  const outside = $('scenic').getAttribute('aria-pressed') !== 'true';
  if (!outside) return showAerial();
  state.arena.scenic();
  $('scenic').setAttribute('aria-pressed', 'true');
  $('scenic').textContent = 'Seat map view';
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]') && state.level !== 'aerial') back(); });

// ------------------------------------------------------------------ start

let createArena;
function build() {
  const level = state.arena;
  level?.dispose();
  // A new canvas context cannot be made on a used canvas after dispose, so swap the element.
  if (level) {
    const old = $('canvas');
    old.replaceWith(old.cloneNode());
  }
  state.arena = createArena({
    canvas: $('canvas'), match: state.match, onHover, onSelect,
    sections: [...state.sections.values()]
  });
  thumbnails.clear();
  window.arena = state.arena;
}

function showSwitch(footballName, cricketName) {
  const link = (key, label) => {
    const node = el('a', { href: `/?venue=${key}`, textContent: label });
    if (state.venue.key === key) node.setAttribute('aria-current', 'page');
    return node;
  };
  $('venues').replaceChildren(link('football', footballName), link('wankhede', cricketName));
  $('venues').hidden = false;
}

async function start() {
  // Booking needs an account, so an unknown visitor is sent to the login page before
  // the stadium is built. requireLogin redirects and returns null in that case.
  const user = await requireLogin();
  if (!user) return;
  mountUserNav(user);

  try {
    const [stadiums, matches] = await Promise.all([
      api('/api/stadiums'),
      api('/api/matches').catch(() => [])
    ]);
    const seated = stadiums.filter((s) => s.capacity > 0).sort((a, b) => b.capacity - a.capacity);
    const wankhede = seated.find((s) => s.name === WANKHEDE_NAME);
    const football = seated.find((s) => s !== wankhede);

    // The ground comes from the match the dashboard linked to, else from the venue
    // switch. Football stays the default.
    const open = matches.filter((m) => m.status === 'ON_SALE');
    const params = new URLSearchParams(location.search);
    const wanted = open.find((m) => m.id === params.get('match'));
    const cricket = wankhede && (wanted ? wanted.stadiumId === wankhede.id : params.get('venue') === 'wankhede');
    const ground = cricket ? wankhede : football || wankhede;
    if (!ground) throw new Error('No stadium has any seats yet.');
    state.venue = ground === wankhede ? VENUES.wankhede : VENUES.football;
    if (football && wankhede) showSwitch(football.name, wankhede.name);

    const data = await api(`/api/stadiums/${encodeURIComponent(ground.id)}/inventory?includeSeats=true`);
    readStadium(data);
    if (!state.sections.size) throw new Error('This database has no bowl layout. Delete the data folder and restart the server.');
    // A football page must never fall back to the cricket fixture, or the other way round.
    state.match = wanted
      || open.find((m) => m.stadiumId === data.id)
      || (state.venue === VENUES.football ? open.find((m) => m.stadiumId !== wankhede?.id) : null)
      || null;
    if (state.match) {
      $('match').textContent = `${state.match.homeTeam} v ${state.match.awayTeam}`;
      $('kickoff').textContent = `${when(state.match.kickoff)}, ${data.name}`;
    }
    await document.fonts.load('800 40px "Barlow Condensed"').catch(() => {});
    ({ createArena } = await import(state.venue.scene));
    build();
    setScreen('aerial');
    $('loading').textContent = '';
  } catch (error) {
    console.error(error);
    $('loading').textContent = /WebGL/i.test(error.message)
      ? 'Your browser could not start 3D graphics. Turn on hardware acceleration and reload.' : error.message;
  }
}

start();
