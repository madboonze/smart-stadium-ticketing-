import { $, money, when, el, api, toast, savedTickets, saveTickets } from '/common.js';
import { place } from '/bowl.js';

const MAX_SEATS = 8;
const state = {
  stadium: null, match: null, sections: new Map(), seats: new Map(), chosen: [],
  arena: null, level: 'aerial', zone: null, code: null, seat: null
};

// ------------------------------------------------------------------ data from the Java API

function readStadium(data) {
  state.stadium = data;
  state.sections.clear();
  state.seats.clear();
  for (const stand of data.stands) {
    for (const section of stand.sections) {
      if (!place(section.code)) continue;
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

const isBox = (code) => code.startsWith('SB');
const title = (section) => (isBox(section.code) ? section.name : `Block ${section.code}`);
const free = (list) => list.filter((s) => s.status === 'AVAILABLE');
const cheapest = (list) => Math.min(...(free(list).length ? free(list) : list).map((s) => s.price));
const zoneSections = (zone) => [...state.sections.values()].filter((s) => s.zone === zone);
const gate = (zone) => zone.split(/[ -]/).filter((w) => !['Stand', 'Corner'].includes(w)).map((w) => w[0]).join('') + '3';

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
    key(level === 'block' ? 'Free in this block' : 'Free', level === 'block' ? '#e4e6fa' : level === 'boxes' ? '#1b1a22' : '#d7142c'),
    key('Taken', '#1747c9'), key('Yours', '#ff7a14'));
}

// ------------------------------------------------------------------ moving between views

function showAerial() { setScreen('aerial'); state.arena.aerial(); }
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
    buttons.push(button(`Upgrade to skybox, +${money(cheapest(box.seats) - seat.price)}`, 'btn hot', () => showUpgrade(box)));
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
async function book() {
  const ids = marked();
  if (!ids.length || booking) return;
  booking = true;
  try {
    const tickets = await api('/api/bookings', { method: 'POST', body: { stadiumId: state.stadium.id, matchId: state.match?.id, seatIds: ids } });
    const match = state.match ? `${state.match.homeTeam} v ${state.match.awayTeam}` : '';
    saveTickets([...tickets.map((t) => {
      const seat = state.seats.get(t.seatId);
      return { ...t, match, kickoff: state.match?.kickoff, venue: state.stadium.name, zone: state.sections.get(seat.code).zone };
    }), ...savedTickets()]);
    state.chosen = [];
    state.seat = null;
    await refresh();
    $('done-title').textContent = `You're in. ${tickets.length} seat${tickets.length > 1 ? 's' : ''} booked.`;
    $('done-text').textContent = `Reference ${tickets[0].bookingReference}. Your QR code is on the tickets page.`;
    renderBasket();
    showAerial();
    $('done').showModal();
  } catch (error) {
    toast(error.message);
    state.chosen = [];
    state.seat = null;
    await refresh().catch(() => {});
    renderBasket();
    showAerial();
  } finally {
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

async function start() {
  try {
    const venues = (await api('/api/stadiums')).filter((s) => s.capacity > 0).sort((a, b) => b.capacity - a.capacity);
    if (!venues.length) throw new Error('No stadium has any seats yet.');
    const [data, matches] = await Promise.all([
      api(`/api/stadiums/${encodeURIComponent(venues[0].id)}/inventory?includeSeats=true`),
      api('/api/matches').catch(() => [])
    ]);
    readStadium(data);
    if (!state.sections.size) throw new Error('This database has no bowl layout. Delete the data folder and restart the server.');
    const open = matches.filter((m) => m.status === 'ON_SALE');
    state.match = open.find((m) => m.stadiumId === data.id) || open[0] || null;
    if (state.match) {
      $('match').textContent = `${state.match.homeTeam} v ${state.match.awayTeam}`;
      $('kickoff').textContent = `${when(state.match.kickoff)}, ${data.name}`;
    }
    await document.fonts.load('800 40px "Barlow Condensed"').catch(() => {});
    ({ createArena } = await import('/arena.js'));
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
