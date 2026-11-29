// Geometry of the bowl. The slot and tier numbers match Zone.java and Tier.java.
export const A = 32, B = 23, R = 12;           // inner edge: half length, half width, corner radius

/** level -> first row's distance from the inner edge (d), height (y) and rise per row. */
export const TIERS = {
  1: { d: 0, y: 1.2, rows: 8, rise: 0.5 },
  2: { d: 9, y: 6.2, rows: 8, rise: 0.62 },
  3: { d: 19, y: 16.4, rows: 10, rise: 0.85 }
};
export const BOX = { front: 17.6, depth: 3.6, floor: 11.6, height: 3.4 };

const STRAIGHT_X = A - R, STRAIGHT_Z = B - R;
const rad = Math.PI / 180;

// Runs of slots, clockwise from the left end of the north stand.
const RUNS = [
  { count: 5, line: (t) => ({ x: -STRAIGHT_X + 2 * STRAIGHT_X * t, z: -B, nx: 0, nz: -1 }) },
  { count: 3, arc: [STRAIGHT_X, -STRAIGHT_Z, -90] },
  { count: 3, line: (t) => ({ x: A, z: -STRAIGHT_Z + 2 * STRAIGHT_Z * t, nx: 1, nz: 0 }) },
  { count: 3, arc: [STRAIGHT_X, STRAIGHT_Z, 0] },
  { count: 5, line: (t) => ({ x: STRAIGHT_X - 2 * STRAIGHT_X * t, z: B, nx: 0, nz: 1 }) },
  { count: 3, arc: [-STRAIGHT_X, STRAIGHT_Z, 90] },
  { count: 3, line: (t) => ({ x: -A, z: STRAIGHT_Z - 2 * STRAIGHT_Z * t, nx: -1, nz: 0 }) },
  { count: 3, arc: [-STRAIGHT_X, -STRAIGHT_Z, 180] }
];
export const SLOTS = 28;

/** The point at fraction u (0..1) across a slot, d units out from the inner edge. */
export function at(slot, u, d) {
  let first = 0;
  for (const run of RUNS) {
    if (slot < first + run.count) {
      const t = (slot - first + u) / run.count;
      if (run.line) {
        const p = run.line(t);
        return { x: p.x + p.nx * d, z: p.z + p.nz * d, nx: p.nx, nz: p.nz };
      }
      const [cx, cz, start] = run.arc;
      const angle = (start + 90 * t) * rad;
      const nx = Math.cos(angle), nz = Math.sin(angle);
      return { x: cx + nx * (R + d), z: cz + nz * (R + d), nx, nz };
    }
    first += run.count;
  }
  throw new Error('No such slot: ' + slot);
}

// Skybox 1..16 sit behind the straight stands.
const BOX_SLOTS = [0, 1, 2, 3, 4, 8, 9, 10, 14, 15, 16, 17, 18, 22, 23, 24];

/** Where a section code sits, or null for codes the bowl plan does not know. */
export function place(code) {
  const box = /^SB(\d+)$/.exec(code);
  if (box) {
    const slot = BOX_SLOTS[Number(box[1]) - 1];
    return slot === undefined ? null : { kind: 'box', slot };
  }
  if (!/^[123]\d\d$/.test(code)) return null;
  const slot = Number(code.slice(1)) - 1;
  return slot >= 0 && slot < SLOTS ? { kind: 'block', level: Number(code[0]), slot } : null;
}
