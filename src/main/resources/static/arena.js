import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { at, place, TIERS, BOX, SLOTS } from '/bowl.js';

const RED = 0xd7142c, BLUE = 0x1747c9, WHITE = 0xe4e6fa, ORANGE = 0xff7a14, LEATHER = 0x1b1a22;

/** Small seeded random generator so the park looks the same on every visit. */
export function random(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export const standard = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...extra });

export function canvasTexture(width, height, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A surface swept all round the bowl (or part of it) between points of a (d, y) profile. */
function sweep(profile, fromSlot = 0, toSlot = SLOTS, u0 = 0, u1 = 1, steps = 6) {
  const positions = [], indices = [];
  const columns = [];
  for (let slot = fromSlot; slot < toSlot; slot++) {
    for (let i = 0; i <= steps; i++) columns.push([slot, u0 + ((u1 - u0) * i) / steps]);
  }
  for (let p = 0; p + 1 < profile.length; p++) {
    const base = positions.length / 3;
    for (const [slot, u] of columns) {
      for (const [d, y] of [profile[p], profile[p + 1]]) {
        const point = at(slot, u, d);
        positions.push(point.x, y, point.z);
      }
    }
    for (let i = 0; i + 1 < columns.length; i++) {
      const a = base + i * 2;
      indices.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  // Flat shading keeps the steps crisp.
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  geometry.dispose();
  return flat;
}

export function surface(scene, geometry, material, shadows = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = shadows;
  mesh.castShadow = shadows;
  scene.add(mesh);
  return mesh;
}

// ------------------------------------------------------------------ park

function addPark(scene) {
  const size = 900, px = 2048, scale = px / size;
  const rnd = random(7);
  const roads = [];
  const ellipse = (rx, rz) => Array.from({ length: 97 }, (_, i) => {
    const a = (i / 96) * Math.PI * 2;
    return [Math.cos(a) * rx, Math.sin(a) * rz];
  });
  roads.push({ width: 8, points: ellipse(118, 98) });
  for (const [x1, z1, cx, cz, x2, z2] of [
    [-450, -60, -200, -170, -85, -68], [450, -150, 190, -40, 104, -46], [-450, 180, -220, 40, -104, 46],
    [450, 120, 250, 190, 84, 69], [-80, -450, -20, -200, -30, -95], [60, 450, 110, 220, 30, 95],
    [-450, -260, 0, -120, 450, -300], [-450, 300, -40, 130, 450, 290]
  ]) {
    roads.push({ width: 6, points: Array.from({ length: 41 }, (_, i) => {
      const t = i / 40, s = 1 - t;
      return [s * s * x1 + 2 * s * t * cx + t * t * x2, s * s * z1 + 2 * s * t * cz + t * t * z2];
    }) });
  }
  const strokeRoads = (c, extra, colour) => roads.forEach((road) => {
    c.strokeStyle = colour;
    c.lineWidth = (road.width + extra) * scale;
    c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    road.points.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo']((x + size / 2) * scale, (z + size / 2) * scale));
    c.stroke();
  });
  const texture = canvasTexture(px, px, (c) => {
    c.fillStyle = '#6f9f35';
    c.fillRect(0, 0, px, px);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = ['#7fae3b', '#628f2f', '#8ab541', '#75a336'][i % 4];
      c.globalAlpha = 0.45;
      c.beginPath();
      c.ellipse(rnd() * px, rnd() * px, 6 + rnd() * 44, 6 + rnd() * 28, rnd() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    strokeRoads(c, 4, '#d9dccb');
    strokeRoads(c, 0, '#5d6168');
    c.setLineDash([9, 12]);
    c.strokeStyle = '#e9e9e2';
    c.lineWidth = 2;
    roads.forEach((road) => {
      c.beginPath();
      road.points.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo']((x + size / 2) * scale, (z + size / 2) * scale));
      c.stroke();
    });
    c.setLineDash([]);
    // Paved plaza around the stadium.
    c.fillStyle = '#c9c7c2';
    c.beginPath();
    c.ellipse(px / 2, px / 2, 80 * scale, 70 * scale, 0, 0, Math.PI * 2);
    c.fill();
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), standard(0xffffff, { map: texture, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.2;
  ground.receiveShadow = true;
  scene.add(ground);

  const nearRoad = (x, z) => {
    for (const road of roads) {
      for (const [rx, rz] of road.points) if ((x - rx) ** 2 + (z - rz) ** 2 < 70) return true;
    }
    return false;
  };
  const count = 3200;
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.4, 1), standard(0xffffff, { roughness: 1, flatShading: true }), count);
  const dummy = new THREE.Object3D(), colour = new THREE.Color();
  const greens = [0x2f5a22, 0x3d6b27, 0x254a1d, 0x4b7a2c, 0x35602a];
  let placed = 0;
  // Trees grow in clumps, away from the roads and the plaza.
  while (placed < count) {
    const cx = (rnd() - 0.5) * 620, cz = (rnd() - 0.5) * 520;
    const clump = 6 + Math.floor(rnd() * 22);
    for (let i = 0; i < clump && placed < count; i++) {
      const x = cx + (rnd() - 0.5) * 26, z = cz + (rnd() - 0.5) * 22;
      if ((x / 85) ** 2 + (z / 75) ** 2 < 1 || nearRoad(x, z)) continue;
      const s = 0.6 + rnd() * 0.8;
      dummy.position.set(x, 1.8 * s, z);
      dummy.scale.set(s, s * 1.15, s);
      dummy.rotation.y = rnd() * 6;
      dummy.updateMatrix();
      crowns.setMatrixAt(placed, dummy.matrix);
      crowns.setColorAt(placed++, colour.setHex(greens[Math.floor(rnd() * greens.length)]));
    }
  }
  crowns.castShadow = true;
  scene.add(crowns);
}

// ------------------------------------------------------------------ building

function addPitch(scene) {
  const W = 64, H = 46, s = 20;
  const texture = canvasTexture(W * s, H * s, (c, w, h) => {
    c.fillStyle = '#3f7f2b';
    c.fillRect(0, 0, w, h);
    const x0 = 6 * s, y0 = 6 * s, pw = 52 * s, ph = 34 * s;
    for (let i = 0; i < 14; i++) {
      c.fillStyle = i % 2 ? '#4f9a33' : '#5cab3b';
      c.fillRect(x0 + (i * pw) / 14, y0, pw / 14 + 1, ph);
    }
    c.strokeStyle = c.fillStyle = '#f4f8ee';
    c.lineWidth = 3;
    c.strokeRect(x0, y0, pw, ph);
    c.beginPath(); c.moveTo(w / 2, y0); c.lineTo(w / 2, y0 + ph); c.stroke();
    c.beginPath(); c.arc(w / 2, h / 2, 4.5 * s, 0, Math.PI * 2); c.stroke();
    for (const [x, dir] of [[x0, 1], [x0 + pw, -1]]) {
      c.strokeRect(x, h / 2 - 10 * s, dir * 8 * s, 20 * s);
      c.strokeRect(x, h / 2 - 4.5 * s, dir * 3 * s, 9 * s);
      c.beginPath();
      c.arc(x + dir * 5.5 * s, h / 2, 4 * s, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9);
      c.stroke();
    }
  });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(W, H), standard(0xffffff, { map: texture }));
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  scene.add(pitch);

  const post = standard(0xffffff, { emissive: 0x666666 });
  const net = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.3 });
  for (const dir of [-1, 1]) {
    for (const [w, h, d, y, z] of [[0.2, 2.4, 0.2, 1.2, -3.2], [0.2, 2.4, 0.2, 1.2, 3.2], [0.2, 0.2, 6.6, 2.4, 0]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), post);
      bar.position.set(dir * 26, y, z);
      scene.add(bar);
    }
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.3, 6.4, 3, 5, 14), net);
    mesh.position.set(dir * 26.9, 1.16, 0);
    scene.add(mesh);
  }
}

function addStructure(scene, match) {
  const concrete = standard(0xb9b4bd, { side: THREE.DoubleSide });
  const dark = standard(0x4a3f4c, { side: THREE.DoubleSide });
  const blue = standard(0x1d49c4, { side: THREE.DoubleSide, emissive: 0x0a1c52 });
  const white = standard(0xf2f3f7, { side: THREE.DoubleSide });

  for (const tier of Object.values(TIERS)) {
    const profile = [];
    for (let r = 0; r < tier.rows; r++) {
      const y = tier.y + r * tier.rise;
      profile.push([tier.d + r, y], [tier.d + r + 1, y]);
    }
    surface(scene, sweep(profile), concrete);
    // Thin pale aisles between blocks, following the steps.
    const aisle = profile.map(([d, y]) => [d, y + 0.04]);
    for (let slot = 0; slot < SLOTS; slot++) surface(scene, sweep(aisle, slot, slot + 1, 0, 0.05, 1), white);
  }
  surface(scene, sweep([[0, 0], [0, 1.2]]), blue);
  surface(scene, sweep([[8, 4.7], [9, 4.7], [9, 6.2]]), blue);
  surface(scene, sweep([[17, 10.54], [17.5, 10.54]]), concrete);
  surface(scene, sweep([[17.5, 10.5], [17.5, BOX.floor]]), white);
  surface(scene, sweep([[22, 11.6], [22, 15]]), dark);
  surface(scene, sweep([[17.5, 15], [19, 15]]), white);
  surface(scene, sweep([[19, 15], [19, 16.4]]), blue);
  surface(scene, sweep([[29, 24.05], [30.5, 24.05], [30.5, 28.4]]), dark);

  // Outer wall: white with blue ribs, then the rim of the roof.
  surface(scene, sweep([[33, 0], [34.5, 10], [34, 20], [31.5, 28.6]]), standard(0xdfe3ee, { side: THREE.DoubleSide }));
  for (let slot = 0; slot < SLOTS; slot++) {
    surface(scene, sweep([[33.15, 0], [34.65, 10], [34.15, 20], [31.65, 28.6]], slot, slot + 1, 0.3, 0.7, 2), blue, false);
  }
  surface(scene, sweep([[28.5, 28.8], [32, 29.6], [34, 28.4]]), white);

  // The rest of the roof only appears when you are inside, so the aerial view stays open.
  const canopy = new THREE.Group();
  scene.add(canopy);
  const skin = new THREE.MeshStandardMaterial({ color: 0xfff1e4, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, emissive: 0x4a3a30 });
  canopy.add(new THREE.Mesh(sweep([[11, 29.6], [28.5, 28.8]]), skin));
  for (let slot = 0; slot < SLOTS; slot++) {
    for (const u of [0, 0.5]) canopy.add(new THREE.Mesh(sweep([[11, 29.7], [28.5, 28.95]], slot, slot + 1, u, u + 0.03, 1), white));
  }
  canopy.add(new THREE.Mesh(sweep([[11, 28.9], [11, 29.8]]), white));
  canopy.visible = false;

  const board = canvasTexture(1024, 320, (c) => {
    c.fillStyle = '#16040a';
    c.fillRect(0, 0, 1024, 320);
    c.textAlign = 'center';
    c.font = '800 110px "Barlow Condensed", sans-serif';
    c.fillStyle = '#ff8a3d';
    c.fillText((match?.homeTeam || 'Home').toUpperCase(), 512, 130, 960);
    c.fillStyle = '#7fb0ff';
    c.fillText((match?.awayTeam || 'Away').toUpperCase(), 512, 262, 960);
  });
  for (const dir of [-1, 1]) {
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(13, 4), new THREE.MeshBasicMaterial({ map: board, toneMapped: false }));
    screen.position.set(dir * 48.5, 26.6, 0);
    screen.rotation.y = -dir * Math.PI / 2;
    scene.add(screen);
  }
  return canopy;
}

// ------------------------------------------------------------------ seats

function rounded(width, height, depth) {
  const shape = new THREE.Shape();
  const w = width / 2, r = width * 0.3;
  shape.moveTo(-w, 0);
  shape.lineTo(w, 0);
  shape.lineTo(w, height - r);
  shape.quadraticCurveTo(w, height, w - r, height);
  shape.lineTo(-w + r, height);
  shape.quadraticCurveTo(-w, height, -w, height - r);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 3 });
}

export function seatShape() {
  const pad = new THREE.BoxGeometry(0.5, 0.12, 0.46).toNonIndexed();
  pad.translate(0, 0.32, -0.02);
  const back = rounded(0.52, 0.62, 0.1);
  back.translate(0, 0.34, 0.17);
  const leg = new THREE.BoxGeometry(0.12, 0.32, 0.12).toNonIndexed();
  leg.translate(0, 0.16, 0.1);
  return mergeGeometries([pad, back, leg]);
}

export function armchairShape() {
  const part = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z);
  const back = rounded(0.8, 1.15, 0.2);
  back.translate(0, 0.35, 0.22);
  return mergeGeometries([
    part(0.8, 0.3, 0.7, 0, 0.45, -0.05), back,
    part(0.16, 0.5, 0.75, -0.47, 0.6, 0), part(0.16, 0.5, 0.75, 0.47, 0.6, 0)
  ]);
}

function addSkyboxRoom(scene, slot, glass) {
  const wall = standard(0xd9b48c, { side: THREE.DoubleSide, emissive: 0x3d2514 });
  const floor = standard(0x5a2f1f, { side: THREE.DoubleSide });
  const frame = standard(0x2a2530, { side: THREE.DoubleSide });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff0cf, toneMapped: false, side: THREE.DoubleSide });
  const top = BOX.floor + BOX.height, back = BOX.front + BOX.depth;
  surface(scene, sweep([[BOX.front, BOX.floor + 0.02], [back, BOX.floor + 0.02]], slot, slot + 1), floor);
  surface(scene, sweep([[back - 0.05, BOX.floor], [back - 0.05, top]], slot, slot + 1), wall);
  surface(scene, sweep([[BOX.front, top - 0.05], [back, top - 0.05]], slot, slot + 1), wall);
  for (const u of [0.22, 0.5, 0.78]) {
    surface(scene, sweep([[19.4, top - 0.09], [19.9, top - 0.09]], slot, slot + 1, u - 0.02, u + 0.02, 1), lamp, false);
  }
  for (const u of [0.03, 0.97]) {
    // Side partitions.
    const a = at(slot, u, BOX.front), b = at(slot, u, back);
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.2, BOX.height, BOX.depth), frame);
    side.position.set((a.x + b.x) / 2, BOX.floor + BOX.height / 2, (a.z + b.z) / 2);
    side.rotation.y = Math.atan2(a.nx, a.nz);
    scene.add(side);
  }
  const pane = new THREE.Mesh(sweep([[BOX.front, BOX.floor], [BOX.front, top]], slot, slot + 1, 0.03, 0.97),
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
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = canvasTexture(4, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#8fb6e8');
    g.addColorStop(0.5, '#ffe6cf');
    g.addColorStop(1, '#f6c49b');
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 256);
  });
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 2000);
  scene.add(new THREE.HemisphereLight(0xdbe8ff, 0x77614f, 1.5));
  const sun = new THREE.DirectionalLight(0xffd7a0, 2.8);
  sun.position.set(-150, 85, 55);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 20, far: 420 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.3;
  scene.add(sun);

  addPark(scene);
  addPitch(scene);
  const canopy = addStructure(scene, match);

  // Lay out every seat the Java inventory describes.
  const seats = [], chairs = [], glass = [];
  const bySeat = new Map(), bySection = new Map();
  for (const section of sections) {
    const spot = place(section.code);
    if (!spot) continue;
    const info = { ...section, ...spot, seatIds: [] };
    bySection.set(section.code, info);
    if (spot.kind === 'box') addSkyboxRoom(scene, spot.slot, glass);
    section.rows.forEach((row, r) => row.seats.forEach((seat, i) => {
      const n = row.seats.length;
      let d, y, u;
      if (spot.kind === 'box') {
        d = BOX.front + 0.9 + r * 1.5;
        y = BOX.floor + r * 0.35;
        u = 0.16 + (0.68 * i) / Math.max(1, n - 1);
      } else {
        const tier = TIERS[spot.level];
        d = tier.d + r + 0.5;
        y = tier.y + r * tier.rise;
        u = 0.09 + (0.87 * (i + 0.5)) / n;
      }
      const p = at(spot.slot, u, d);
      const list = spot.kind === 'box' ? chairs : seats;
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
      const tier = TIERS[info.level];
      profile = [[tier.d, tier.y + 1], [tier.d + tier.rows, tier.y + 1 + tier.rows * tier.rise]];
    }
    const material = new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(sweep(profile, info.slot, info.slot + 1, 0.05, 1), material);
    mesh.userData = { code: info.code, zone: info.zone, kind: info.kind };
    mesh.renderOrder = 2;
    scene.add(mesh);
    overlays.push(mesh);
  }

  const view = { level: 'aerial', zone: null, code: null, hover: null, chosen: new Set(), dirty: true };

  function paint() {
    for (const [mesh, list] of [[seatMesh, seats], [chairMesh, chairs]]) {
      list.forEach((entry, i) => {
        const free = entry.data.status === 'AVAILABLE';
        const focused = view.level === 'block' && entry.code === view.code;
        let hex;
        if (view.chosen.has(entry.id) || (view.hover === entry.id && free)) hex = ORANGE;
        else if (mesh === chairMesh) hex = free ? LEATHER : BLUE;
        else hex = !free ? BLUE : focused ? WHITE : RED;
        mesh.setColorAt(i, colour.setHex(hex));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  function highlight(codes, opacity = 0.55) {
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
    const base = { enabled: false, rotateSpeed: 1, enableZoom: false, minDistance: 0.05, maxDistance: 2000, minPolarAngle: 0.001, maxPolarAngle: Math.PI - 0.001 };
    if (view.level === 'aerial') Object.assign(base, { enabled: true, enableZoom: true, minDistance: 130, maxDistance: 420, maxPolarAngle: 1.15 });
    if (view.level === 'pov') Object.assign(base, { enabled: true, rotateSpeed: -0.3, minPolarAngle: 0.7, maxPolarAngle: 2.3 });
    Object.assign(controls, base);
  }

  function setLevel(level, zone = view.zone, code = null) {
    Object.assign(view, { level, zone, code, hover: null });
    canopy.visible = level === 'pov';
    for (const pane of glass) pane.visible = level !== 'pov';
    highlight(new Set());
    paint();
  }

  /** Camera on the pitch side of a point, looking back at it. */
  function facing(slot, u, d, y, distance, elevation) {
    const p = at(slot, u, d);
    const flat = Math.cos(elevation) * distance;
    return {
      target: new THREE.Vector3(p.x, y, p.z),
      position: new THREE.Vector3(p.x - p.nx * flat, y + Math.sin(elevation) * distance, p.z - p.nz * flat)
    };
  }

  const zoneBlocks = (zone) => [...bySection.values()].filter((s) => s.zone === zone);

  function aerial() {
    setLevel('aerial', null);
    const k = fit();
    fly(new THREE.Vector3(0, 262 * k, 52 * k), new THREE.Vector3(0, 0, 2));
  }

  function zoneView(zone) {
    const slots = [...new Set(zoneBlocks(zone).filter((s) => s.kind === 'block').map((s) => s.slot))].sort((a, b) => a - b);
    if (!slots.length) return;
    setLevel('zone', zone);
    const middle = slots[Math.floor(slots.length / 2)];
    const shot = facing(middle, 0.5, 14, 11, 66 * Math.max(1, 1.25 / camera.aspect), 0.72);
    fly(shot.position, shot.target);
  }

  function blockView(code) {
    const info = bySection.get(code);
    setLevel('block', info.zone, code);
    const tier = TIERS[info.level];
    const shot = facing(info.slot, 0.52, tier.d + tier.rows / 2, tier.y + (tier.rows * tier.rise) / 2,
      17 * Math.max(1, 1.2 / camera.aspect), 0.74);
    fly(shot.position, shot.target);
  }

  function boxesView(code) {
    const info = bySection.get(code);
    setLevel('boxes', info.zone, code);
    const shot = facing(info.slot, 0.5, 19, 12.6, 22 * Math.max(1, 1.2 / camera.aspect), 0.13);
    fly(shot.position, shot.target);
  }

  function closeUp(id) {
    const entry = bySeat.get(id);
    const info = bySection.get(entry.code);
    const box = info.kind === 'box';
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
  const sight = new THREE.Vector3(0, 3, 0);

  function pov(id) {
    setLevel('pov');
    const eye = eyeOf(id);
    fly(eye, eye.clone().add(sight.clone().sub(eye).normalize().multiplyScalar(0.1)), 68, 1800);
  }

  /** A small picture of the pitch as seen from a seat. */
  function snapshot(id) {
    const saved = { canopy: canopy.visible, glass: glass[0]?.visible };
    const eye = eyeOf(id);
    const lens = new THREE.PerspectiveCamera(62, camera.aspect, 0.5, 2000);
    lens.position.copy(eye);
    lens.lookAt(sight);
    canopy.visible = true;
    for (const pane of glass) pane.visible = false;
    renderer.render(scene, lens);
    const out = Object.assign(document.createElement('canvas'), { width: 420, height: 320 });
    const source = renderer.domElement;
    const width = Math.min(source.width, (source.height * 420) / 320), height = (width * 320) / 420;
    out.getContext('2d').drawImage(source, (source.width - width) / 2, (source.height - height) / 2, width, height, 0, 0, 420, 320);
    canopy.visible = saved.canopy;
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

  camera.position.set(0, 262 * fit(), 52 * fit());
  controls.target.set(0, 0, 2);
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
    aerial, zoneView, blockView, boxesView, closeUp, pov, snapshot,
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
