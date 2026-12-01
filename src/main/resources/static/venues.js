// What differs between the two grounds on the booking page. app.js does the rest.
import { place as bowlPlace } from '/bowl.js';
import { place as wankhedePlace } from '/wankhede-plan.js';

export const WANKHEDE_NAME = 'Wankhede Stadium';

const football = {
  key: 'football',
  scene: '/arena.js',
  place: bowlPlace,
  isBox: (code) => code.startsWith('SB'),
  title(section) { return this.isBox(section.code) ? section.name : `Block ${section.code}`; },
  gate: (zone) => zone.split(/[ -]/).filter((w) => !['Stand', 'Corner'].includes(w)).map((w) => w[0]).join('') + '3',
  boxWord: 'skybox',
  colours: { free: '#d7142c', taken: '#1747c9', focused: '#e4e6fa', box: '#1b1a22' }
};

const wankhede = {
  key: 'wankhede',
  scene: '/wankhede.js',
  place: wankhedePlace,
  isBox: (code) => code.startsWith('BOX'),
  title(section) {
    if (this.isBox(section.code)) return section.name;
    const spot = wankhedePlace(section.code);
    return spot.stand === 'GS' ? section.name : `Block ${spot.letter}`;
  },
  gate: (zone) => zone.split(' ').filter((w) => !['Stand', 'Pavilion'].includes(w)).map((w) => w[0]).join('') + '1',
  boxWord: 'hospitality box',
  colours: { free: '#2f7de1', taken: '#565b66', focused: '#d3daf6', box: '#1b1a22' }
};

export const VENUES = { football, wankhede };
