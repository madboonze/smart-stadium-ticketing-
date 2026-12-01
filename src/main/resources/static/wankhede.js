// The Wankhede scene. It offers app.js the same methods as arena.js (the football bowl),
// plus scenic() for the view across Marine Drive. Java still holds every booking rule.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { standard, canvasTexture, surface, seatShape, armchairShape } from '/arena.js';
import { place, polar, STANDS, RINGS, BOX, BOXES, R0 } from '/wankhede-plan.js';
import { addCityAround } from '/wankhede-city.js';

const FREE = 0x2f7de1, TAKEN = 0x565b66, WHITE = 0xf1f4ff, ORANGE = 0xff7a14, LEATHER = 0x1b1a22;
const WALL = 31;   // distance of the outer wall behind the boundary

/** A surface swept between two angles through the points of a (d, y) profile. */
function arc(profile, from, to) {
  const steps = Math.max(1, Math.ceil((to - from) / 3));
  const positions = [], indices = [];
  for (let p = 0; p + 1 < profile.length; p++) {
    const base = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      for (const [d, y] of [profile[p], profile[p + 1]]) {
        const point = polar(from + ((to - from) * i) / steps, d);
        positions.push(point.x, y, point.z);
      }
    }
    for (let i = 0; i < steps; i++) {
      const a = base + i * 2;
      indices.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  geometry.dispose();
  return flat;
}

/** A straight bar from one point to another. */
function strut(group, a, b, thickness, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, thickness, a.distanceTo(b)), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.lookAt(b);
  group.add(mesh);
}

const spot = (angle, d, y) => {
  const p = polar(angle, d);
  return new THREE.Vector3(p.x, y, p.z);
};

// ------------------------------------------------------------------ the field

function addField(scene) {
  const size = 2048, scale = size / (R0 * 2);
  const texture = canvasTexture(size, size, (c) => {
    const mid = size / 2;
    c.fillStyle = '#3f8c33';
    c.fillRect(0, 0, size, size);
    // Mown stripes.
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? '#4a9c39' : '#57ab40';
      c.fillRect((i * size) / 16, 0, size / 16 + 1, size);
    }
    const ring = (radius, width, colour, dash = []) => {
      c.strokeStyle = colour;
      c.lineWidth = width;
      c.setLineDash(dash);
      c.beginPath();
      c.arc(mid, mid, radius * scale, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
    };
    ring(36.6, 12, '#f4f6ee');            // boundary rope
    ring(35.9, 4, '#2458b8');
    ring(21, 6, '#eef3e6', [18, 22]);     // fielding circle
    // The square: one match strip between the practice strips.
    const strip = (x, colour) => {
      c.fillStyle = colour;
      c.fillRect(mid + (x - 1.55) * scale, mid - 11 * scale, 3.1 * scale, 22 * scale);
    };
    for (const x of [-7, -3.5, 3.5, 7]) strip(x, '#8c9a4c');
    strip(0, '#cfae75');
    c.strokeStyle = '#fbfaf2';
    c.lineWidth = 5;
    for (const end of [-1, 1]) {
      const z = mid + end * 9.4 * scale;
      c.beginPath();
      c.moveTo(mid - 2.3 * scale, z);
      c.lineTo(mid + 2.3 * scale, z);
      c.moveTo(mid - 2.3 * scale, z - end * 1.4 * scale);
      c.lineTo(mid + 2.3 * scale, z - end * 1.4 * scale);
      c.moveTo(mid - 1.5 * scale, z - end * 1.4 * scale);
      c.lineTo(mid - 1.5 * scale, z + end * 0.9 * scale);
      c.moveTo(mid + 1.5 * scale, z - end * 1.4 * scale);
      c.lineTo(mid + 1.5 * scale, z + end * 0.9 * scale);
      c.stroke();
    }
  });
  const field = new THREE.Mesh(new THREE.CircleGeometry(R0, 96), standard(0xffffff, { map: texture }));
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  scene.add(field);

  const wood = standard(0xf2d9a0, { emissive: 0x3a2c10 });
  for (const end of [-1, 1]) {
    for (const x of [-0.3, 0, 0.3]) {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 6), wood);
      stump.position.set(x, 0.55, end * 9.4);
      scene.add(stump);
    }
  }
  // Sight screens in the gap at each end of the pitch.
  for (const angle of [0, 190.5]) {
    const gap = angle === 0 ? 5.4 : 1.4;
    surface(scene, arc([[0.2, 0], [0.2, 5.4]], angle - gap, angle + gap),
      standard(0xf7f7f4, { side: THREE.DoubleSide, emissive: 0x333330 }));
  }
}

// ------------------------------------------------------------------ the stadium

function addStands(scene) {
  const concrete = standard(0xa9a6a8, { side: THREE.DoubleSide });
  const aisle = standard(0xe9e6df, { side: THREE.DoubleSide });
  const navy = standard(0x1c3f8f, { side: THREE.DoubleSide, emissive: 0x08153a });
  const dim = standard(0x56505a, { side: THREE.DoubleSide });

  // Advertising boards around the boundary.
  const boards = canvasTexture(2048, 64, (c) => {
    const names = ['SMART STADIUM', 'WANKHEDE', 'MUMBAI', 'BOOK YOUR SEAT'];
    const colours = ['#12357f', '#d7142c', '#0f766e', '#e0701a'];
    c.font = '800 40px "Barlow Condensed", sans-serif';
    c.textAlign = 'center';
    for (let i = 0; i < 8; i++) {
      c.fillStyle = colours[i % 4];
      c.fillRect(i * 256, 0, 256, 64);
      c.fillStyle = '#fff';
      c.fillText(names[i % 4], i * 256 + 128, 46, 240);
    }
  });
  boards.wrapS = THREE.RepeatWrapping;
  boards.repeat.x = -3;   // seen from inside the cylinder, so mirrored back
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R0, R0, 1.4, 160, 1, true),
    new THREE.MeshBasicMaterial({ map: boards, side: THREE.BackSide }));
  wall.position.y = 0.7;
  scene.add(wall);

  for (const stand of STANDS) {
    for (const [name, from, to] of stand.rows) {
      const ring = RINGS[name];
      const profile = [];
      for (let r = 0; r < ring.rows; r++) {
        const y = ring.y + r * ring.rise;
        profile.push([ring.d + r, y], [ring.d + r + 1, y]);
      }
      surface(scene, arc(profile, from, to), concrete);
      for (const edge of [from, to - 0.35]) {
        surface(scene, arc(profile.map(([d, y]) => [d, y + 0.04]), edge, edge + 0.35), aisle);
      }
      // The wall holding up this ring. The chart's pink and teal blocks are picked out on it.
      if (name !== 'LOWER') {
        const colour = stand.code === 'RS' ? standard(0xe0218a, { side: THREE.DoubleSide, emissive: 0x4a0a2e }) : navy;
        surface(scene, arc([[ring.d, ring.y - 2.2], [ring.d, ring.y]], from, to), colour);
        surface(scene, arc([[ring.d - 0.05, ring.y - 2.2], [ring.d + 1.5, ring.y - 3.4]], from, to), dim);
      }
    }
  }
  const teal = standard(0x13939c, { side: THREE.DoubleSide, emissive: 0x053438 });
  for (const code of ['SGE', 'SGF']) {
    const { from, to } = place(code);
    surface(scene, arc([[RINGS.UPPER.d - 0.1, RINGS.UPPER.y - 2.2], [RINGS.UPPER.d - 0.1, RINGS.UPPER.y]], from, to), teal);
  }
  // Dark concourse behind the seats, all the way round.
  surface(scene, arc([[8, 5.3], [9.6, 5.3], [9.6, 0]], 0, 360), dim);
  surface(scene, arc([[30, 0], [30, 17]], 0, 360), dim);

  // Press box, above the sight screen.
  surface(scene, arc([[11.4, 8.4], [11.4, 11.8], [15, 11.8]], -6, 16), standard(0x23303f, { side: THREE.DoubleSide }));
  surface(scene, arc([[11.3, 9], [11.3, 11.2]], -5.4, 15.4), standard(0x9fc4e8, { roughness: 0.1, side: THREE.DoubleSide }));

  // Outer face: pale floors and openings behind a ring of columns.
  const face = canvasTexture(128, 256, (c) => {
    c.fillStyle = '#c3ab8c';
    c.fillRect(0, 0, 128, 256);
    for (let floor = 0; floor < 5; floor++) {
      c.fillStyle = '#3d332d';
      c.fillRect(14, 18 + floor * 48, 100, 24);
      c.fillStyle = '#e8ddcb';
      c.fillRect(0, 46 + floor * 48, 128, 6);
    }
  });
  face.wrapS = THREE.RepeatWrapping;
  face.repeat.x = 44;
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(R0 + WALL, R0 + WALL, 23, 160, 1, true),
    standard(0xffffff, { map: face, side: THREE.FrontSide }));
  shell.position.y = 11.5;
  shell.castShadow = shell.receiveShadow = true;
  scene.add(shell);
}

/**
 * The white canopy on its steel trusses. The outer part stays on in the aerial views,
 * the inner part appears when you sit under it, and both lift away while choosing seats.
 */
function addRoof(scene) {
  const outer = new THREE.Group(), inner = new THREE.Group();
  scene.add(outer, inner);
  const cloth = standard(0xf4f1e8, { side: THREE.DoubleSide, emissive: 0x4d483c });
  const steel = standard(0xe3e4e6, { emissive: 0x303234 });
  const STEP = 9;
  for (let angle = 0; angle < 360; angle += STEP) {
    surface(outer, arc([[27.5, 29], [32, 31], [36, 28.6]], angle + 1, angle + STEP - 1), cloth, false);
    surface(inner, arc([[19.5, 28], [27.5, 29]], angle + 1, angle + STEP - 1), cloth, false);
    // Zig-zag trusses.
    strut(outer, spot(angle, 27.5, 29), spot(angle, 36, 28.7), 0.45, steel);
    strut(outer, spot(angle, 27.5, 29), spot(angle + STEP / 2, 36, 28.7), 0.25, steel);
    strut(outer, spot(angle + STEP / 2, 36, 28.7), spot(angle + STEP, 27.5, 29), 0.25, steel);
    strut(outer, spot(angle, 27.5, 29), spot(angle + STEP, 27.5, 29), 0.45, steel);
    strut(outer, spot(angle, 36, 28.7), spot(angle + STEP, 36, 28.7), 0.4, steel);
    strut(outer, spot(angle, 36, 28.7), spot(angle, WALL, 23), 0.35, steel);
    strut(outer, spot(angle, WALL + 2.2, 0), spot(angle, WALL + 0.8, 29.5), 0.8, steel);   // column
    strut(inner, spot(angle, 19.5, 28), spot(angle, 27.5, 29), 0.3, steel);
    strut(inner, spot(angle, 19.5, 28), spot(angle + STEP, 19.5, 28), 0.3, steel);
  }
  return { outer, inner };
}

function addFloodlights(scene) {
  const steel = standard(0xc9ccd2), bank = standard(0x3a3d44);
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfffbe9, toneMapped: false, fog: false });
  const glow = canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,250,230,.85)');
    g.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  for (const angle of [22, 112, 202, 292]) {
    const group = new THREE.Group();
    const p = polar(angle, 44);
    group.position.set(p.x, 0, p.z);
    group.rotation.y = Math.atan2(-p.x, -p.z);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.1, 58, 8), steel);
    mast.position.y = 29;
    mast.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(9, 6, 0.8), bank);
    head.position.y = 60;
    group.add(mast, head);
    for (let x = -3; x <= 3; x += 1.5) {
      for (let y = -1.8; y <= 1.8; y += 1.2) {
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(1, 0.8, 0.3), lamp);
        bulb.position.set(x, 60 + y, 0.5);
        group.add(bulb);
      }
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, fog: false }));
    halo.position.set(0, 60, 1);
    halo.scale.set(17, 13, 1);
    group.add(halo);
    scene.add(group);
  }
}

function addScreens(scene, match) {
  const board = canvasTexture(768, 384, (c) => {
    c.fillStyle = '#071226';
    c.fillRect(0, 0, 768, 384);
    c.textAlign = 'center';
    c.font = '800 104px "Barlow Condensed", sans-serif';
    c.fillStyle = '#7fb0ff';
    c.fillText((match?.homeTeam || 'Home').toUpperCase(), 384, 130, 720);
    c.fillStyle = '#ffffff';
    c.font = '800 56px "Barlow Condensed", sans-serif';
    c.fillText('V', 384, 214);
    c.fillStyle = '#ffc93d';
    c.font = '800 104px "Barlow Condensed", sans-serif';
    c.fillText((match?.awayTeam || 'Away').toUpperCase(), 384, 330, 720);
  });
  for (const angle of [81, 262]) {
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), new THREE.MeshBasicMaterial({ map: board, toneMapped: false, side: THREE.DoubleSide }));
    screen.position.copy(spot(angle, 23, 21));
    screen.lookAt(0, 21, 0);
    scene.add(screen);
  }
}

function addBoxRoom(scene, from, to, glass) {
  const wall = standard(0xe8c9a4, { side: THREE.DoubleSide, emissive: 0x8a6038 });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff0cf, toneMapped: false, side: THREE.DoubleSide });
  const floor = standard(0x8a4a30, { side: THREE.DoubleSide, emissive: 0x2a140a });
  const frame = standard(0x2a2530, { side: THREE.DoubleSide });
  const top = BOX.floor + BOX.height, back = BOX.front + BOX.depth;
  surface(scene, arc([[BOX.front, BOX.floor + 0.02], [back, BOX.floor + 0.02]], from, to), floor);
  surface(scene, arc([[back - 0.05, BOX.floor], [back - 0.05, top]], from, to), wall);
  surface(scene, arc([[BOX.front, top], [back, top]], from, to), wall);
  for (const u of [0.2, 0.5, 0.8]) {
    const angle = from + (to - from) * u;
    surface(scene, arc([[BOX.front + 1.2, top - 0.08], [BOX.front + 1.8, top - 0.08]], angle - 0.2, angle + 0.2), lamp, false);
  }
  surface(scene, arc([[BOX.front - 0.05, BOX.floor - 1.2], [BOX.front - 0.05, BOX.floor]], from, to), frame);
  for (const angle of [from, to]) strut(scene, spot(angle, BOX.front, BOX.floor + BOX.height / 2), spot(angle, back, BOX.floor + BOX.height / 2), 0.2, frame);
  const pane = new THREE.Mesh(arc([[BOX.front, BOX.floor], [BOX.front, top]], from + 0.2, to - 0.2),
    new THREE.MeshStandardMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, roughness: 0.05 }));
  scene.add(pane);
  glass.push(pane);
}

// ------------------------------------------------------------------ scene

export function createArena({ canvas, sections, match, onHover, onSelect }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.background = canvasTexture(4, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#6f87ad');
    g.addColorStop(0.2, '#e0b58f');
    g.addColorStop(0.45, '#dfae86');
    g.addColorStop(1, '#c9a186');
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 512);
  });
  scene.fog = new THREE.Fog(0xd3ab8e, 480, 1650);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 4000);
  scene.add(new THREE.HemisphereLight(0xd8e4ff, 0x6e5a4a, 1.45));
  // A low evening sun coming in off the sea.
  const sun = new THREE.DirectionalLight(0xffc687, 2.6);
  sun.position.set(-170, 105, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, near: 20, far: 520 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.35;
  scene.add(sun);

  addCityAround(scene);
  addField(scene);
  addStands(scene);
  const roof = addRoof(scene);
  addFloodlights(scene);
  addScreens(scene, match);

  // Lay out every seat the Java inventory describes.
  const seats = [], chairs = [], glass = [];
  const bySeat = new Map(), bySection = new Map();
  for (const section of sections) {
    const where = place(section.code);
    if (!where) continue;
    const info = { ...section, ...where, seatIds: [] };
    bySection.set(section.code, info);
    if (where.kind === 'box') addBoxRoom(scene, where.from, where.to, glass);
    section.rows.forEach((row, r) => row.seats.forEach((seat, i) => {
      const n = row.seats.length, width = where.to - where.from;
      let d, y, u;
      if (where.kind === 'box') {
        d = BOX.front + 0.9 + r * 1.5;
        y = BOX.floor + r * 0.35;
        u = 0.14 + (0.72 * i) / Math.max(1, n - 1);
      } else {
        const ring = RINGS[where.ring];
        d = ring.d + r + 0.5;
        y = ring.y + r * ring.rise;
        u = 0.08 + (0.86 * (i + 0.5)) / n;
      }
      const p = polar(where.from + width * u, d);
      const list = where.kind === 'box' ? chairs : seats;
      const entry = { id: seat.id, code: section.code, list, index: list.length, position: new THREE.Vector3(p.x, y, p.z), angle: Math.atan2(p.nx, p.nz), data: seat };
      list.push(entry);
      bySeat.set(seat.id, entry);
      info.seatIds.push(seat.id);
    }));
  }

  const seatMesh = new THREE.InstancedMesh(seatShape(), standard(0xffffff, { roughness: 0.55 }), Math.max(1, seats.length));
  const chairMesh = new THREE.InstancedMesh(armchairShape(), standard(0xffffff, { roughness: 0.35 }), Math.max(1, chairs.length));
  seatMesh.count = seats.length;
  chairMesh.count = chairs.length;
  seatMesh.receiveShadow = true;
  scene.add(seatMesh, chairMesh);
  const dummy = new THREE.Object3D(), colour = new THREE.Color();
  for (const [mesh, list] of [[seatMesh, seats], [chairMesh, chairs]]) {
    list.forEach((entry, i) => {
      dummy.position.copy(entry.position);
      dummy.rotation.set(0, entry.angle, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.computeBoundingSphere();
  }

  // Translucent sheets over each block: they catch the pointer and glow orange.
  const overlays = [];
  for (const info of bySection.values()) {
    let profile;
    if (info.kind === 'box') {
      profile = [[BOX.front - 0.1, BOX.floor], [BOX.front - 0.1, BOX.floor + BOX.height]];
    } else {
      const ring = RINGS[info.ring];
      profile = [[ring.d, ring.y + 1], [ring.d + ring.rows, ring.y + 1 + ring.rows * ring.rise]];
    }
    const material = new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(arc(profile, info.from + 0.3, info.to - 0.3), material);
    mesh.userData = { code: info.code, zone: info.zone, kind: info.kind };
    mesh.renderOrder = 2;
    scene.add(mesh);
    overlays.push(mesh);
  }

  const view = { level: 'aerial', zone: null, code: null, hover: null, chosen: new Set() };

  function paint() {
    for (const [mesh, list] of [[seatMesh, seats], [chairMesh, chairs]]) {
      list.forEach((entry, i) => {
        const free = entry.data.status === 'AVAILABLE';
        const focused = view.level === 'block' && entry.code === view.code;
        let hex;
        if (view.chosen.has(entry.id) || (view.hover === entry.id && free)) hex = ORANGE;
        else if (mesh === chairMesh) hex = free ? LEATHER : TAKEN;
        else hex = !free ? TAKEN : focused ? WHITE : FREE;
        mesh.setColorAt(i, colour.setHex(hex));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  function highlight(codes, opacity = 0.6) {
    for (const mesh of overlays) mesh.material.opacity = codes.has(mesh.userData.code) ? opacity : 0;
  }

  // ---------------- camera

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.enabled = false;

  let flight = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fit = () => Math.max(1, 1.45 / camera.aspect);

  function fly(position, target, fov = 40, duration = 1400) {
    controls.enabled = false;
    flight = {
      from: camera.position.clone(), to: position, targetFrom: controls.target.clone(), targetTo: target,
      fovFrom: camera.fov, fovTo: fov, start: performance.now(), duration: still ? 1 : duration
    };
  }

  function freedom() {
    const base = { enabled: false, rotateSpeed: 1, enableZoom: false, minDistance: 0.05, maxDistance: 4000, minPolarAngle: 0.001, maxPolarAngle: Math.PI - 0.001 };
    if (view.level === 'aerial') Object.assign(base, { enabled: true, enableZoom: true, minDistance: 140, maxDistance: 640, maxPolarAngle: 1.36 });
    if (view.level === 'pov') Object.assign(base, { enabled: true, rotateSpeed: -0.3, minPolarAngle: 0.7, maxPolarAngle: 2.3 });
    Object.assign(controls, base);
  }

  function setLevel(level, zone = view.zone, code = null) {
    Object.assign(view, { level, zone, code, hover: null });
    roof.outer.visible = level === 'aerial' || level === 'pov';
    roof.inner.visible = level === 'pov';
    for (const pane of glass) pane.visible = level !== 'pov';
    highlight(new Set());
    paint();
  }

  /** Camera on the field side of a point, looking back at it. */
  function facing(angle, d, y, distance, elevation) {
    const p = polar(angle, d);
    const flat = Math.cos(elevation) * distance;
    return {
      target: new THREE.Vector3(p.x, y, p.z),
      position: new THREE.Vector3(p.x - p.nx * flat, y + Math.sin(elevation) * distance, p.z - p.nz * flat)
    };
  }

  const zoneBlocks = (zone) => [...bySection.values()].filter((s) => s.zone === zone);
  const home = () => new THREE.Vector3(0, 270 * fit(), 215 * fit());

  function aerial() {
    setLevel('aerial', null);
    fly(home(), new THREE.Vector3(0, 0, -4));
  }

  /** Low over the south-east, looking across the ground to the sea and the bay. */
  function scenic() {
    setLevel('aerial', null);
    const k = Math.max(1, 1.2 / camera.aspect);
    const target = new THREE.Vector3(-55, 0, -75);
    fly(new THREE.Vector3(150, 140, 250).sub(target).multiplyScalar(k).add(target), target, 42, 2200);
  }

  function zoneView(zone) {
    const blocks = zoneBlocks(zone);
    if (!blocks.length) return;
    setLevel('zone', zone);
    const from = Math.min(...blocks.map((b) => b.from)), to = Math.max(...blocks.map((b) => b.to));
    // Wide stands need the camera further back.
    const distance = Math.max(62, (to - from) * 1.35) * Math.max(1, 1.25 / camera.aspect);
    const shot = facing((from + to) / 2, 13, 10, distance, 0.82);
    fly(shot.position, shot.target);
  }

  function blockView(code) {
    const info = bySection.get(code);
    setLevel('block', info.zone, code);
    const ring = RINGS[info.ring];
    const wide = Math.max(1, (info.to - info.from) / 11);
    const shot = facing((info.from + info.to) / 2, ring.d + ring.rows / 2, ring.y + (ring.rows * ring.rise) / 2,
      17 * wide * Math.max(1, 1.2 / camera.aspect), 0.78);
    fly(shot.position, shot.target);
  }

  function boxesView(code) {
    const info = bySection.get(code);
    setLevel('boxes', info.zone, code);
    const shot = facing((info.from + info.to) / 2, 13, 9.4, 21 * Math.max(1, 1.2 / camera.aspect), 0.13);
    fly(shot.position, shot.target);
  }

  function closeUp(id) {
    const entry = bySeat.get(id);
    const box = bySection.get(entry.code).kind === 'box';
    const distance = box ? 10 : 6.5;
    const elevation = box ? 0.12 : 0.62;
    const nx = Math.sin(entry.angle), nz = Math.cos(entry.angle);
    const target = entry.position.clone().add(new THREE.Vector3(0, 0.6, 0));
    const position = target.clone().add(new THREE.Vector3(-nx * Math.cos(elevation) * distance, Math.sin(elevation) * distance, -nz * Math.cos(elevation) * distance));
    view.level = box ? 'boxes' : 'block';
    view.hover = null;
    fly(position, target);
  }

  const eyeOf = (id) => {
    const entry = bySeat.get(id);
    return entry.position.clone().add(new THREE.Vector3(0, entry.list === chairs ? 1.9 : 1.55, 0));
  };
  const sight = new THREE.Vector3(0, 1.5, 0);

  function pov(id) {
    setLevel('pov');
    const eye = eyeOf(id);
    fly(eye, eye.clone().add(sight.clone().sub(eye).normalize().multiplyScalar(0.1)), 68, 1800);
  }

  /** A small picture of the field as seen from a seat. */
  function snapshot(id) {
    const saved = { outer: roof.outer.visible, inner: roof.inner.visible, glass: glass[0]?.visible };
    const eye = eyeOf(id);
    const lens = new THREE.PerspectiveCamera(62, camera.aspect, 0.5, 4000);
    lens.position.copy(eye);
    lens.lookAt(sight);
    roof.outer.visible = roof.inner.visible = true;
    for (const pane of glass) pane.visible = false;
    renderer.render(scene, lens);
    const out = Object.assign(document.createElement('canvas'), { width: 420, height: 320 });
    const source = renderer.domElement;
    const width = Math.min(source.width, (source.height * 420) / 320), height = (width * 320) / 420;
    out.getContext('2d').drawImage(source, (source.width - width) / 2, (source.height - height) / 2, width, height, 0, 0, 420, 320);
    roof.outer.visible = saved.outer;
    roof.inner.visible = saved.inner;
    for (const pane of glass) pane.visible = saved.glass;
    renderer.render(scene, camera);
    return out.toDataURL('image/jpeg', 0.86);
  }

  // ---------------- pointer

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  /** What is under the pointer, in terms that make sense at the current zoom level. */
  function probe(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    if (view.level === 'pov') return null;
    if (view.level === 'block' || view.level === 'boxes') {
      const mesh = view.level === 'block' ? seatMesh : chairMesh;
      const list = view.level === 'block' ? seats : chairs;
      const hit = raycaster.intersectObject(mesh)[0];
      if (hit) {
        const entry = list[hit.instanceId];
        if (view.level === 'boxes' || entry.code === view.code) return { type: 'seat', id: entry.id, code: entry.code };
      }
    }
    const hit = raycaster.intersectObjects(overlays)[0];
    if (!hit) return null;
    const { code, zone, kind } = hit.object.userData;
    if (view.level === 'aerial') return { type: 'zone', zone, code };
    if (view.level === 'block' && code === view.code) return null;
    return { type: kind === 'box' ? 'box' : 'block', zone, code };
  }

  const listeners = new AbortController();
  const on = (type, handler) => canvas.addEventListener(type, handler, { signal: listeners.signal });
  let down = null;
  function point(event) {
    const found = flight ? null : probe(event);
    const seat = found?.type === 'seat' ? found.id : null;
    if (seat !== view.hover) { view.hover = seat; paint(); }
    if (!found || found.type === 'seat') highlight(new Set());
    else if (found.type === 'zone') highlight(new Set(zoneBlocks(found.zone).map((s) => s.code)));
    else highlight(new Set([found.code]), found.type === 'box' ? 0.2 : 0.55);
    canvas.style.cursor = found ? 'pointer' : 'grab';
    const rect = canvas.getBoundingClientRect();
    onHover(found, event.clientX - rect.left, event.clientY - rect.top);
  }
  on('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  on('pointermove', (e) => { if (!down && e.pointerType !== 'touch') point(e); });
  on('pointerleave', () => { highlight(new Set()); onHover(null); });
  on('pointerup', (e) => {
    // A drag turns the camera; only a still click or tap selects.
    if (down && !flight && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) {
      const found = probe(e);
      if (found) onSelect(found);
    }
    down = null;
  });

  function resize() {
    const width = canvas.clientWidth || 1, height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  camera.position.copy(home());
  controls.target.set(0, 0, -4);
  camera.lookAt(controls.target);
  paint();

  renderer.setAnimationLoop((now) => {
    if (flight) {
      const t = Math.min(1, Math.max(0, (now - flight.start) / flight.duration));
      const k = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      camera.position.lerpVectors(flight.from, flight.to, k);
      controls.target.lerpVectors(flight.targetFrom, flight.targetTo, k);
      camera.fov = flight.fovFrom + (flight.fovTo - flight.fovFrom) * k;
      camera.updateProjectionMatrix();
      camera.lookAt(controls.target);
      if (t === 1) { flight = null; freedom(); }
    } else if (controls.enabled) {
      controls.update();
    }
    renderer.render(scene, camera);
  });
  freedom();

  const screen = (vector) => {
    const p = vector.clone().project(camera);
    return { x: ((p.x + 1) / 2) * canvas.clientWidth, y: ((1 - p.y) / 2) * canvas.clientHeight };
  };

  return {
    aerial, scenic, zoneView, blockView, boxesView, closeUp, pov, snapshot,
    setChosen(ids) { view.chosen = new Set(ids); paint(); },
    clearHover() { view.hover = null; highlight(new Set()); paint(); },
    has: (code) => bySection.has(code),
    /** Screen positions, used by automated tests. */
    projectSeat: (id) => screen(bySeat.get(id).position.clone().add(new THREE.Vector3(0, 0.6, 0.0))),
    projectSection(code) {
      const mesh = overlays.find((m) => m.userData.code === code);
      mesh.geometry.computeBoundingBox();
      return screen(mesh.geometry.boundingBox.getCenter(new THREE.Vector3()));
    },
    flying: () => Boolean(flight),
    dispose() {
      renderer.setAnimationLoop(null);
      listeners.abort();
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
    }
  };
}
