// The neighbourhood around Wankhede, built from aerial photos of the ground:
// the sea and Marine Drive to the west, seafront apartments, the railway to the east,
// the hockey turf and club house to the south, the red maidan to the north and the
// skyline across the bay. -z is the top of the seating chart.
import * as THREE from 'three';
import { random, standard, canvasTexture } from '/arena.js';

// The shoreline from south to north, bending west to close the bay.
const COAST = [[-190, 900], [-186, 300], [-184, 20], [-190, -140], [-212, -250], [-258, -335], [-335, -405],
  [-450, -448], [-640, -465], [-1500, -470]];
const shore = new THREE.CatmullRomCurve3(COAST.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
const SHORE = shore.getSpacedPoints(420);

/** Points `offset` units inland (negative: out to sea) from the shore. */
function inland(offset) {
  return SHORE.map((p, i) => {
    const a = SHORE[Math.max(0, i - 1)], b = SHORE[Math.min(SHORE.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    return new THREE.Vector3(p.x - (dz / length) * offset, 0, p.z + (dx / length) * offset);
  });
}

/** How far inland a spot is; negative means it is in the sea. */
function fromShore(x, z) {
  let best = Infinity, side = 1;
  for (let i = 0; i + 1 < SHORE.length; i += 2) {
    const a = SHORE[i], b = SHORE[Math.min(i + 2, SHORE.length - 1)];
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    const ex = x - a.x - dx * t, ez = z - a.z - dz * t;
    const distance = ex * ex + ez * ez;
    if (distance < best) { best = distance; side = Math.sign(dx * ez - dz * ex) || 1; }
  }
  return Math.sqrt(best) * side;
}

/** A flat strip following the shore between two inland offsets. */
function ribbon(scene, from, to, y, material, first = 0, last = SHORE.length - 1) {
  const a = inland(from), b = inland(to);
  const positions = [], uvs = [], indices = [];
  for (let i = first; i <= last; i++) {
    positions.push(a[i].x, y, a[i].z, b[i].x, y, b[i].z);
    uvs.push(0, (i - first) / 6, 1, (i - first) / 6);
  }
  for (let i = 0; i < last - first; i++) {
    const k = i * 2;
    indices.push(k, k + 1, k + 3, k, k + 3, k + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  material.side = THREE.DoubleSide;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function flat(scene, width, depth, x, y, z, material) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function block(scene, width, height, depth, x, y, z, material, angle = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y + height / 2, z);
  mesh.rotation.y = angle;
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

/** Many copies of one shape. Each item: {x, y, z, w, h, d, angle, colour}. */
function instances(scene, geometry, material, items, shadows = true) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
  const dummy = new THREE.Object3D(), colour = new THREE.Color();
  items.forEach((item, i) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.scale.set(item.w ?? 1, item.h ?? 1, item.d ?? 1);
    dummy.rotation.set(0, item.angle ?? 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (item.colour !== undefined) mesh.setColorAt(i, colour.setHex(item.colour));
  });
  mesh.count = items.length;
  mesh.castShadow = mesh.receiveShadow = shadows;
  mesh.computeBoundingSphere();
  scene.add(mesh);
}

// ------------------------------------------------------------------ land and sea

function addGround(scene, rnd) {
  const ground = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#6c675f';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = ['#77716a', '#5f5b55', '#807869', '#54604a', '#655f59'][i % 5];
      c.fillRect(rnd() * 512, rnd() * 512, 4 + rnd() * 22, 4 + rnd() * 16);
    }
  });
  ground.wrapS = ground.wrapT = THREE.RepeatWrapping;
  ground.repeat.set(14, 14);
  flat(scene, 3000, 3000, 0, -0.35, 0, standard(0xffffff, { map: ground, roughness: 1 }));

  const ripple = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#647889';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = ['#7a8c99', '#536879', '#8d979c', '#4a6072', '#b3a89a'][i % 5];
      c.globalAlpha = 0.5;
      c.fillRect(rnd() * 512, rnd() * 512, 8 + rnd() * 34, 1 + rnd() * 2);
    }
  });
  ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping;
  ripple.repeat.set(1 / 140, 1 / 140);
  const outline = new THREE.Shape();
  outline.moveTo(SHORE[0].x, -SHORE[0].z);
  for (const p of SHORE) outline.lineTo(p.x, -p.z);
  outline.lineTo(-2000, 470);
  outline.lineTo(-2000, -900);
  const sea = new THREE.Mesh(new THREE.ShapeGeometry(outline),
    new THREE.MeshStandardMaterial({ map: ripple, roughness: 0.38, metalness: 0.15 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.2;
  scene.add(sea);
  return ripple;
}

function addMarineDrive(scene, rnd) {
  // The beach sits where the bay curves.
  const north = SHORE.findIndex((p) => p.z < -170), far = SHORE.findIndex((p) => p.x < -560);
  ribbon(scene, -11, 1, -0.12, standard(0xd2b183), north, far);
  ribbon(scene, 0, 5, 0.5, standard(0xb7b0a4));              // promenade
  ribbon(scene, 5, 20, 0.15, standard(0x34353b));            // road
  ribbon(scene, 12.2, 12.8, 0.2, standard(0xd8d0bc));        // median

  const rocks = [], cars = [], tail = [], head = [], lamps = [], posts = [];
  const edge = inland(-1.6), south = inland(8.8), northbound = inland(16.2), walk = inland(3.4);
  for (let i = 0; i < SHORE.length - 1; i++) {
    const heading = Math.atan2(SHORE[i + 1].x - SHORE[i].x, SHORE[i + 1].z - SHORE[i].z);
    if (i < north) {
      for (let k = 0; k < 4; k++) {
        const s = 0.7 + rnd();
        rocks.push({ x: edge[i].x + rnd() * 2 - 1, y: 0.2, z: edge[i].z + rnd() * 4 - 2, w: s, h: s, d: s, angle: rnd() * 6 });
      }
    }
    for (const [lane, lights] of [[south, head], [northbound, tail]]) {
      if (rnd() < (lane === northbound ? 0.55 : 0.3)) {
        const { x, z } = lane[i];
        cars.push({ x, y: 0.8, z, angle: heading, colour: [0xe9e6df, 0x222831, 0xd9a514, 0x8e2430, 0x4a6b9a][Math.floor(rnd() * 5)] });
        lights.push({ x, y: 1.35, z, angle: heading });
      }
    }
    if (i % 3 === 0) {
      posts.push({ x: walk[i].x, y: 3, z: walk[i].z });
      lamps.push({ x: walk[i].x, y: 6.1, z: walk[i].z });
    }
  }
  instances(scene, new THREE.TetrahedronGeometry(1.2), standard(0x9a968e, { flatShading: true }), rocks, false);
  instances(scene, new THREE.BoxGeometry(1.8, 1.1, 4), standard(0xffffff), cars);
  const glow = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  instances(scene, new THREE.BoxGeometry(1.5, 0.35, 1.6), glow(0xff3b24), tail, false);
  instances(scene, new THREE.BoxGeometry(1.2, 0.3, 1), glow(0xfff2c4), head, false);
  instances(scene, new THREE.BoxGeometry(0.2, 6, 0.2), standard(0x55565c), posts, false);
  instances(scene, new THREE.SphereGeometry(0.55, 6, 4), glow(0xffd48a), lamps, false);
}

// ------------------------------------------------------------------ buildings

/** A wall with `floors` rows of windows and balconies. */
function facade(rnd, floors, bays, glassy) {
  return canvasTexture(128, 256, (c, w, h) => {
    c.fillStyle = glassy ? '#8fa6bd' : '#ffffff';
    c.fillRect(0, 0, w, h);
    const rowHeight = h / floors, bayWidth = w / bays;
    for (let r = 0; r < floors; r++) {
      for (let b = 0; b < bays; b++) {
        c.fillStyle = rnd() < 0.14 ? '#ffd58a' : glassy ? '#3d5570' : '#4d5560';
        c.fillRect(b * bayWidth + bayWidth * 0.2, r * rowHeight + rowHeight * 0.25, bayWidth * 0.6, rowHeight * 0.5);
      }
      c.fillStyle = glassy ? '#c6d3df' : '#c9c1b4';
      c.fillRect(0, r * rowHeight, w, Math.max(1, rowHeight * 0.1));
    }
  });
}

function buildingSet(scene, rnd, items, floors, bays, glassy = false) {
  const side = standard(0xffffff, { map: facade(rnd, floors, bays, glassy), roughness: glassy ? 0.4 : 0.9 });
  const roof = standard(0xaaa49a);
  instances(scene, new THREE.BoxGeometry(1, 1, 1), [side, side, roof, roof, side, side], items);
  // Stair heads and water tanks on the roofs.
  const clutter = items.flatMap((b) => [0, 1].map((k) => ({
    x: b.x + (rnd() - 0.5) * b.w * 0.55, y: b.y + b.h / 2 + 1, z: b.z + (rnd() - 0.5) * b.d * 0.55,
    w: b.w * (0.12 + 0.18 * rnd()), h: k ? 2 : 1.4, d: b.d * (0.12 + 0.18 * rnd()),
    colour: [0xe8e0d0, 0x8c8880, 0xb4644a, 0x3f5f8a, 0xd8d4cc][Math.floor(rnd() * 5)]
  })));
  instances(scene, new THREE.BoxGeometry(1, 1, 1), standard(0xffffff), clutter, false);
}

const inside = (x, z, [x1, x2, z1, z2]) => x > x1 && x < x2 && z > z1 && z < z2;
// Places that must stay clear: railway, hockey ground, maidan, club house and sheds.
const CLEAR = [[86, 148, -900, 900], [-34, 78, 76, 168], [-92, 40, -196, -96], [-96, -34, 66, 116], [-104, -58, -100, -52]];
const PALETTE = [0xf1e6cf, 0xe9e4da, 0xdcc7a6, 0xcfae96, 0xf4efe6, 0xbfb8ac, 0xd9d3c2, 0xe6cdbb];

function addCity(scene, rnd) {
  const seafront = [], low = [], mid = [], towers = [];
  const pick = () => PALETTE[Math.floor(rnd() * PALETTE.length)];
  const add = (list, x, z, w, h, d, colour, angle = 0) => list.push({ x, y: h / 2, z, w, h, d, colour, angle });

  // The row of apartment blocks that faces the sea, and a second row behind it.
  const front = inland(31), second = inland(54);
  for (const [line, gap] of [[front, 5], [second, 6]]) {
    for (let i = 0; i < SHORE.length - 1; i += gap) {
      const { x, z } = line[i];
      if (Math.hypot(x, z) < 96 || x < -640 || CLEAR.some((area) => inside(x, z, area))) continue;
      const heading = Math.atan2(SHORE[i + 1].x - SHORE[i].x, SHORE[i + 1].z - SHORE[i].z);
      add(seafront, x, z, 15 + rnd() * 5, 15 + rnd() * 6, 13 + rnd() * 5, pick(), heading);
    }
  }

  for (let gx = -640; gx <= 640; gx += 27) {
    for (let gz = -440; gz <= 620; gz += 27) {
      const x = gx + (rnd() - 0.5) * 8, z = gz + (rnd() - 0.5) * 8;
      if (Math.hypot(x, z) < 108 || CLEAR.some((area) => inside(x, z, area)) || fromShore(x, z) < 70 || rnd() < 0.2) continue;
      const tall = (x > 190 && z < -170 && rnd() < 0.3) || rnd() < 0.015;
      if (tall) add(towers, x, z, 13 + rnd() * 8, 42 + rnd() * 60, 13 + rnd() * 8, [0xd7dee6, 0xb9c7d6, 0xe9e2d4, 0xa9b8c4][Math.floor(rnd() * 4)]);
      else if (rnd() < 0.18) add(mid, x, z, 14 + rnd() * 8, 22 + rnd() * 14, 13 + rnd() * 7, pick());
      else add(low, x, z, 13 + rnd() * 10, 8 + rnd() * 10, 11 + rnd() * 9, pick());
    }
  }
  // The skyline across the bay.
  for (let i = 0; i < 230; i++) {
    const x = -900 + rnd() * 760, z = -495 - rnd() * 190;
    if (fromShore(x, z) < 22) continue;
    const peak = Math.exp(-(((x + 420) / 190) ** 2));
    add(rnd() < 0.55 ? towers : mid, x, z, 11 + rnd() * 11, 16 + rnd() * (28 + 85 * peak), 11 + rnd() * 11,
      [0xcfd6df, 0xb4c1d1, 0xe3ddd2, 0xa2afbf][Math.floor(rnd() * 4)]);
  }
  // The tall block just across the tracks.
  add(towers, 172, 48, 20, 62, 17, 0xe8e6e0);

  buildingSet(scene, rnd, seafront, 6, 5);
  buildingSet(scene, rnd, low, 4, 4);
  buildingSet(scene, rnd, mid, 9, 5);
  buildingSet(scene, rnd, towers, 24, 6, true);

  // Low wooded rise behind the far shore.
  const hills = [];
  for (let i = 0; i < 26; i++) {
    hills.push({ x: -950 + i * 52 + rnd() * 30, y: -6, z: -710 - rnd() * 60, w: 55 + rnd() * 40, h: 18 + rnd() * 26, d: 40 + rnd() * 30, colour: 0x3d5240 });
  }
  instances(scene, new THREE.SphereGeometry(1, 10, 6), standard(0xffffff, { roughness: 1 }), hills, false);
  return [...seafront, ...low, ...mid, ...towers];
}

function addTrees(scene, rnd, buildings) {
  const trees = [];
  const greens = [0x24441f, 0x2f5427, 0x1d3a1b, 0x3a5f2b, 0x2b4a2c];
  const grow = (x, z) => {
    const s = 0.7 + rnd() * 0.8;
    trees.push({ x, y: 1.9 * s, z, w: s, h: s * 1.05, d: s, angle: rnd() * 6, colour: greens[Math.floor(rnd() * greens.length)] });
  };
  const near = buildings.filter((b) => Math.hypot(b.x, b.z) < 330);
  const crowded = (x, z) => near.some((b) => Math.abs(b.x - x) < b.w / 2 + 1 && Math.abs(b.z - z) < b.d / 2 + 1);
  let tries = 0;
  while (trees.length < 2400 && tries++ < 30000) {
    const cx = (rnd() - 0.5) * 520, cz = (rnd() - 0.5) * 520;
    for (let i = 0; i < 9; i++) {
      const x = cx + (rnd() - 0.5) * 18, z = cz + (rnd() - 0.5) * 18;
      if (Math.hypot(x, z) < 82 || CLEAR.some((area) => inside(x, z, area)) || fromShore(x, z) < 23) continue;
      if (!crowded(x, z)) grow(x, z);
    }
  }
  // Dense belts around the grounds, as in the photos.
  for (let i = 0; i < 520; i++) {
    const [x1, x2, z1, z2] = [[62, 84, -130, 190], [-130, -96, 40, 150], [-100, -92, -200, -90], [-40, 80, 170, 200]][i % 4];
    const x = x1 + rnd() * (x2 - x1), z = z1 + rnd() * (z2 - z1);
    if (Math.hypot(x, z) > 82 && !CLEAR.some((area) => inside(x, z, area)) && !crowded(x, z)) grow(x, z);
  }
  instances(scene, new THREE.IcosahedronGeometry(2.6, 1), standard(0xffffff, { roughness: 1, flatShading: true }), trees);
}

// ------------------------------------------------------------------ the neighbours

function addRailway(scene, rnd) {
  const bed = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#4b423b';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
      c.fillStyle = ['#5d534a', '#3a332e', '#6b6056'][i % 3];
      c.fillRect(rnd() * 256, rnd() * 256, 2, 2);
    }
    for (const x of [34, 96, 160, 222]) {
      c.fillStyle = '#2a241f';
      for (let y = 0; y < 256; y += 16) c.fillRect(x - 17, y, 34, 6);
      c.fillStyle = '#b9b2a8';
      c.fillRect(x - 11, 0, 3, 256);
      c.fillRect(x + 8, 0, 3, 256);
    }
  });
  bed.wrapS = bed.wrapT = THREE.RepeatWrapping;
  bed.repeat.set(1, 36);
  flat(scene, 48, 1600, 117, -0.05, 0, standard(0xffffff, { map: bed, roughness: 1 }));
  const wall = standard(0x8d867a);
  for (const x of [92, 142]) block(scene, 0.8, 2.2, 1600, x, 0, 0, wall);

  const stripes = (body, band) => standard(0xffffff, { map: canvasTexture(256, 64, (c) => {
    c.fillStyle = body;
    c.fillRect(0, 0, 256, 64);
    c.fillStyle = '#1f2733';
    for (let x = 6; x < 256; x += 20) c.fillRect(x, 14, 13, 20);
    c.fillStyle = band;
    c.fillRect(0, 42, 256, 9);
  }) });
  const liveries = [stripes('#e8e4da', '#7b2d3a'), stripes('#d9d2c3', '#d89b2b')];
  const roof = standard(0x9a9a96);
  for (const [x, start, cars, livery] of [[101, -30, 9, 0], [123.5, -175, 8, 1], [112.2, 150, 7, 0]]) {
    for (let i = 0; i < cars; i++) {
      const side = liveries[livery];
      const car = new THREE.Mesh(new THREE.BoxGeometry(5, 4, 17), [side, side, roof, roof, roof, roof]);
      car.position.set(x, 2.4, start + i * 18);
      car.castShadow = car.receiveShadow = true;
      scene.add(car);
    }
  }
  const steel = standard(0x5b5f66);
  const posts = [], beams = [];
  for (let z = -600; z <= 600; z += 34) {
    posts.push({ x: 94, y: 5, z }, { x: 140, y: 5, z });
    beams.push({ x: 117, y: 9.8, z });
  }
  instances(scene, new THREE.BoxGeometry(0.4, 10, 0.4), steel, posts, false);
  instances(scene, new THREE.BoxGeometry(46, 0.25, 0.25), steel, beams, false);

  // Footbridges with their teal and white striped roofs.
  const teal = canvasTexture(256, 32, (c) => {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? '#e9f1ee' : '#1f8f9b';
      c.fillRect(i * 16, 0, 16, 32);
    }
  });
  const cover = standard(0xffffff, { map: teal });
  for (const z of [62, -44]) {
    block(scene, 62, 1, 7, 114, 7.5, z, standard(0x777b80));
    block(scene, 62, 0.5, 8.6, 114, 12, z, cover);
    for (let x = 85; x <= 143; x += 9.6) {
      for (const dz of [-3.4, 3.4]) block(scene, 0.3, 12, 0.3, x, 0, z + dz, steel);
    }
  }
}

function addHockeyGround(scene) {
  const turf = canvasTexture(1024, 640, (c) => {
    c.fillStyle = '#a4473a';
    c.fillRect(0, 0, 1024, 640);
    c.fillStyle = '#1f7a58';
    c.fillRect(52, 52, 920, 536);
    c.fillStyle = '#248560';
    for (let i = 0; i < 8; i += 2) c.fillRect(52 + i * 115, 52, 115, 536);
    c.strokeStyle = '#eef6ee';
    c.lineWidth = 5;
    c.strokeRect(72, 72, 880, 496);
    c.beginPath();
    for (const x of [292, 512, 732]) { c.moveTo(x, 72); c.lineTo(x, 568); }
    c.stroke();
    c.beginPath(); c.arc(72, 320, 150, -Math.PI / 2, Math.PI / 2); c.stroke();
    c.beginPath(); c.arc(952, 320, 150, Math.PI / 2, Math.PI * 1.5); c.stroke();
  });
  flat(scene, 92, 58, 22, 0.1, 132, standard(0xffffff, { map: turf }));
  const concrete = standard(0x8e9299), seats = standard(0x2f6f9e);
  for (let step = 0; step < 5; step++) {
    block(scene, 78, 0.8 + step * 1.1, 2, 22, 0, 101 - step * 2, concrete);
    block(scene, 76, 0.35, 0.8, 22, 0.8 + step * 1.1, 101 - step * 2, seats);
  }
  const pole = standard(0x9ea3aa), lamp = new THREE.MeshBasicMaterial({ color: 0xfff6dd, toneMapped: false });
  for (const [x, z] of [[-24, 104], [68, 104], [-24, 163], [68, 163]]) {
    block(scene, 0.5, 20, 0.5, x, 0, z, pole);
    block(scene, 3.4, 1.8, 0.6, x, 19.5, z, lamp);
  }
}

function addMaidan(scene, rnd) {
  const track = canvasTexture(1024, 700, (c) => {
    const lane = (rx, ry, colour) => {
      c.fillStyle = colour;
      c.beginPath();
      c.roundRect(512 - rx, 350 - ry, rx * 2, ry * 2, ry * 0.85);
      c.fill();
    };
    c.fillStyle = '#5f7040';
    c.fillRect(0, 0, 1024, 700);
    lane(500, 336, '#a9503a');
    c.strokeStyle = '#d9a18c';
    c.lineWidth = 2;
    for (let i = 1; i < 5; i++) {
      c.beginPath();
      c.roundRect(12 + i * 18, 14 + i * 18, 1000 - i * 36, 672 - i * 36, 280 - i * 18);
      c.stroke();
    }
    lane(404, 240, '#8b8a4e');
    for (let i = 0; i < 400; i++) {
      c.fillStyle = ['#a28d5a', '#7d8a45', '#b09868'][i % 3];
      c.globalAlpha = 0.4;
      c.beginPath();
      c.ellipse(190 + rnd() * 640, 180 + rnd() * 340, 8 + rnd() * 34, 6 + rnd() * 18, rnd() * 3, 0, Math.PI * 2);
      c.fill();
    }
  });
  flat(scene, 118, 84, -28, 0.1, -146, standard(0xffffff, { map: track, roughness: 1 }));
  const teal = standard(0x2d9aa6);
  block(scene, 9, 6, 78, 42, 0, -142, standard(0xd8d2c6));
  block(scene, 12, 1, 82, 42, 6, -142, teal);
  block(scene, 30, 7, 20, 62, 0, -112, standard(0x9db7bd));
  block(scene, 33, 1.4, 22, 62, 7, -112, teal);
}

function addClubHouse(scene, rnd) {
  const wall = standard(0xffffff, { map: facade(rnd, 4, 8, false) });
  const grey = standard(0xb9b3ac), red = standard(0xa83a2e), roof = standard(0x6f6a66);
  const body = (w, h, d, x, z) => {
    block(scene, w, h, d, x, 0, z, [wall, wall, roof, roof, wall, wall]);
    block(scene, w + 1, 0.8, d + 1, x, h, z, grey);
    block(scene, w - 3, 0.9, d - 3, x, h + 0.2, z, roof);
  };
  body(46, 17, 30, -64, 90);
  body(22, 22, 20, -80, 80);
  for (const x of [-86, -64, -43]) block(scene, 2.4, 19, 2.4, x, 0, 106, red);
  block(scene, 14, 4, 10, -58, 18, 86, red);
  // Curved tin roof beside it.
  const tin = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 30, 16, 1, false, -Math.PI / 2, Math.PI), standard(0xc9b79a));
  tin.rotation.set(Math.PI / 2, Math.PI, 0);
  tin.position.set(-82, 1, -76);
  tin.castShadow = true;
  scene.add(tin);
}

export function addCityAround(scene) {
  const rnd = random(11);
  const water = addGround(scene, rnd);
  addMarineDrive(scene, rnd);
  addRailway(scene, rnd);
  addHockeyGround(scene);
  addMaidan(scene, rnd);
  addClubHouse(scene, rnd);
  const buildings = addCity(scene, rnd);
  addTrees(scene, rnd, buildings);
  return water;
}
