import { $, el, api, money, when, toast } from '/common.js';
import { requireLogin, mountUserNav } from '/auth.js';

/**
 * The signed-in landing page: what is on, where, and from how much.
 *
 * <p>Everything shown here comes from the Java API. The cheapest price per stadium is
 * worked out from the section base prices in the inventory overview, which is the
 * lightweight form of that endpoint: it carries sections but not their seats.</p>
 */

const STATUS = {
  SCHEDULED: { label: 'Scheduled', tone: 'var(--violet)' },
  ON_SALE: { label: 'On sale', tone: '#0b8a55' },
  SOLD_OUT: { label: 'Sold out', tone: 'var(--soft)' },
  COMPLETED: { label: 'Finished', tone: 'var(--soft)' },
  CANCELLED: { label: 'Cancelled', tone: '#9c0f33' }
};

const state = { matches: [], venues: [], priceByVenue: new Map(), search: '', status: '', venue: '' };

// ---------------------------------------------------------------- helpers

const isPast = (match) => {
  const date = new Date(match.kickoff);
  return match.status === 'COMPLETED' || match.status === 'CANCELLED'
    || (!Number.isNaN(date.getTime()) && date.getTime() < Date.now());
};

/** Soonest first, with finished matches pushed to the end. */
function byKickoff(a, b) {
  if (isPast(a) !== isPast(b)) return isPast(a) ? 1 : -1;
  return new Date(a.kickoff) - new Date(b.kickoff);
}

function matches(match) {
  if (state.venue && match.stadiumId !== state.venue) return false;
  if (state.status === 'PAST') {
    if (!isPast(match)) return false;
  } else if (state.status) {
    if (match.status !== state.status) return false;
  }
  if (!state.search) return true;
  const haystack = `${match.homeTeam} ${match.awayTeam} ${match.stadiumName} ${match.city}`.toLowerCase();
  return state.search.split(/\s+/).every((word) => haystack.includes(word));
}

const badge = (status) => {
  const { label, tone } = STATUS[status] || { label: status, tone: 'var(--soft)' };
  const node = el('span', { className: 'badge', textContent: label });
  node.style.setProperty('--tone', tone);
  return node;
};

// ---------------------------------------------------------------- rendering

function matchCard(match) {
  const from = state.priceByVenue.get(match.stadiumId);
  const bookable = match.status === 'ON_SALE' && !isPast(match);

  const action = bookable
    ? el('a', { className: 'btn hot', href: '/?match=' + encodeURIComponent(match.id),
        textContent: 'Book now' })
    : el('button', { type: 'button', className: 'btn', disabled: true,
        textContent: match.status === 'SOLD_OUT' ? 'Sold out'
          : isPast(match) ? 'Finished' : 'Not on sale' });

  return el('article', { className: 'match' },
    el('div', { className: 'band' },
      el('div', { className: 'vs', textContent: `${match.homeTeam} v ${match.awayTeam}` }),
      el('small', { className: 'at', textContent: `${match.stadiumName}, ${match.city}` })),
    el('div', { className: 'body' },
      el('div', { className: 'meta' }, el('b', { textContent: when(match.kickoff) || 'Date to be confirmed' })),
      el('div', { className: 'meta' }, badge(match.status)),
      el('div', { className: 'foot' },
        el('div', { className: 'price' },
          el('small', { textContent: from === undefined ? '' : 'Seats from' }),
          el('b', { textContent: from === undefined ? '' : money(from) })),
        action)));
}

function venueCard(venue) {
  const sold = venue.capacity - venue.availableSeats;
  const pct = venue.capacity ? Math.round((sold / venue.capacity) * 100) : 0;
  const fill = el('i');
  fill.style.width = pct + '%';
  const second = el('div', { className: 'nums' },
    el('span', { textContent: `${venue.capacity.toLocaleString('en')} capacity` }),
    el('span', { textContent: `${venue.standCount} stands` }));
  second.style.marginTop = '6px';

  return el('article', { className: 'venue' },
    el('h3', { textContent: venue.name }),
    el('p', { className: 'where', textContent: venue.city }),
    el('div', { className: 'bar' }, fill),
    el('div', { className: 'nums' },
      el('span', { textContent: `${venue.availableSeats.toLocaleString('en')} seats free` }),
      el('span', { textContent: `${pct}% taken` })),
    second);
}

function render() {
  const shown = state.matches.filter(matches).sort(byKickoff);
  $('matches').replaceChildren(...shown.map(matchCard));
  $('match-count').textContent = shown.length === state.matches.length
    ? `${shown.length} in total`
    : `${shown.length} of ${state.matches.length}`;

  $('status').textContent = '';
  if (!state.matches.length) {
    $('matches').replaceChildren(el('div', { className: 'empty',
      textContent: 'No matches have been scheduled yet. An administrator can add one from the control room.' }));
  } else if (!shown.length) {
    $('matches').replaceChildren(el('div', { className: 'empty',
      textContent: 'No match fits those filters. Try clearing the search box.' }));
  }
}

function renderStats(user) {
  const live = state.matches.filter((m) => !isPast(m));
  const onSale = live.filter((m) => m.status === 'ON_SALE').length;
  const seats = state.venues.reduce((total, v) => total + Number(v.availableSeats || 0), 0);

  $('stats').replaceChildren(...[
    ['On sale now', onSale, 'var(--hot)'],
    ['Upcoming matches', live.length, 'var(--violet)'],
    ['Stadiums', state.venues.length, 'var(--blue)'],
    ['Seats available', seats.toLocaleString('en'), '#0b8a55']
  ].map(([label, value, tone]) => {
    const box = el('div', { className: 'stat' },
      el('b', { textContent: String(value) }), el('span', { textContent: label }));
    box.style.setProperty('--tone', tone);
    return box;
  }));

  const first = user.fullName.split(' ')[0];
  $('greeting').textContent = `Welcome back, ${first}.`;
  $('subline').textContent = onSale
    ? `${onSale} match${onSale > 1 ? 'es are' : ' is'} on sale right now. Pick a seat in the 3D stadium and see the pitch from it before you pay.`
    : 'Nothing is on sale at the moment. Browse the stadiums below, or check back soon.';
}

// ---------------------------------------------------------------- filters

$('search').addEventListener('input', (event) => {
  state.search = event.target.value.trim().toLowerCase();
  render();
});

$('venue-filter').addEventListener('change', (event) => {
  state.venue = event.target.value;
  render();
});

$('chips').addEventListener('click', (event) => {
  const chip = event.target.closest('.chip');
  if (!chip) return;
  state.status = chip.dataset.status;
  for (const other of $('chips').querySelectorAll('.chip')) {
    other.setAttribute('aria-pressed', String(other === chip));
  }
  render();
});

// ---------------------------------------------------------------- start

const user = await requireLogin();
if (user) {
  mountUserNav(user);
  if (user.role === 'ADMIN') $('admin-link').hidden = false;

  try {
    const [venues, matchList] = await Promise.all([
      api('/api/stadiums'),
      api('/api/matches').catch(() => [])
    ]);
    state.venues = venues.filter((v) => v.capacity > 0).sort((a, b) => b.capacity - a.capacity);
    state.matches = matchList;

    $('venue-filter').replaceChildren(
      el('option', { value: '', textContent: 'All stadiums' }),
      ...state.venues.map((v) => el('option', { value: v.id, textContent: `${v.name}, ${v.city}` })));

    $('venues').replaceChildren(...state.venues.map(venueCard));
    $('venue-count').textContent = `${state.venues.length} with seating`;

    renderStats(user);
    render();

    // Cheapest seat per stadium, loaded after the page is already usable so a slow
    // inventory call never holds up the matches.
    await Promise.all(state.venues.map(async (venue) => {
      try {
        const inventory = await api(`/api/stadiums/${encodeURIComponent(venue.id)}/inventory`);
        const prices = inventory.stands
          .flatMap((stand) => stand.sections)
          .filter((section) => section.availableSeats > 0)
          .map((section) => Number(section.basePrice));
        if (prices.length) state.priceByVenue.set(venue.id, Math.min(...prices));
      } catch {
        /* A stadium whose inventory will not load simply shows no "from" price. */
      }
    }));
    render();
  } catch (error) {
    $('status').textContent = '';
    toast(error.message || 'Could not load the dashboard.');
    $('matches').replaceChildren(el('div', { className: 'empty',
      textContent: 'Could not reach the server. Refresh the page to try again.' }));
  }
}
