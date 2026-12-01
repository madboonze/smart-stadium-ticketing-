// Geometry of Wankhede. The stands, angles and block letters match CricketStand.java.
// Angles are degrees clockwise from the top of the seating chart (-z).
export const R0 = 40;   // radius of the boundary wall

/** ring -> first row's distance behind the wall (d), height (y), rows and rise per row. */
export const RINGS = {
  LOWER: { d: 0, y: 1.4, rows: 8, rise: 0.55 },
  UPPER: { d: 11, y: 8.4, rows: 9, rise: 0.7 },
  TOP: { d: 22, y: 17, rows: 7, rise: 0.85 }
};
export const BOX = { front: 11.4, depth: 3.8, floor: 8.4, height: 3.4 };

export const STANDS = [
  { name: 'Dilip Vengsarkar Stand', code: 'DV', rows: [['LOWER', 6, 48, 'W X Y'], ['TOP', -7, 48, 'G H I J K']] },
  { name: 'Sunil Gavaskar Pavilion', code: 'SG', rows: [['LOWER', 51, 111, 'L K J I H G'], ['UPPER', 51, 111, 'A B C D E F']] },
  { name: 'Vithal Divecha Stand', code: 'VD', rows: [['LOWER', 114, 139, 'G H I'], ['UPPER', 114, 139, 'F E D']] },
  { name: 'Rohit Sharma Stand', code: 'RS', rows: [['TOP', 114, 139, '3 2 1']] },
  { name: 'MCA Pavilion', code: 'MCA', rows: [['LOWER', 142, 171, 'J K L M']] },
  { name: 'Grand Stand', code: 'GS', rows: [['LOWER', 173, 189, 'L2'], ['UPPER', 173, 189, 'SP'], ['TOP', 173, 189, 'AW']] },
  { name: 'Garware Pavilion', code: 'GW', rows: [['LOWER', 192, 232, 'L K J I H G'], ['UPPER', 192, 232, 'F E D C B A']] },
  { name: 'Vijay Merchant Pavilion', code: 'VM', rows: [['LOWER', 236, 289, 'L K J I H G F'], ['UPPER', 238, 287, 'A B C D E']] },
  { name: 'Sachin Tendulkar Pavilion', code: 'ST', rows: [['LOWER', 302, 354, 'Q R S T U V'], ['UPPER', 296, 352, 'P O N'], ['TOP', 292, 350, 'A B C D E F']] }
];

/** Hospitality boxes 1 to 6: [from, to] angles. 1-4 are in the MCA Pavilion, 5-6 in Vengsarkar. */
export const BOXES = [[142, 149.2], [149.3, 156.4], [156.5, 163.7], [163.8, 171], [20, 34], [34.2, 48]];

const BLOCKS = new Map();
for (const stand of STANDS) {
  for (const [ring, from, to, letters] of stand.rows) {
    const list = letters.split(' ');
    const width = (to - from) / list.length;
    list.forEach((letter, i) => BLOCKS.set(stand.code + letter,
      { kind: 'block', ring, stand: stand.code, letter, from: from + i * width, to: from + (i + 1) * width }));
  }
}
BOXES.forEach(([from, to], i) => BLOCKS.set(`BOX${i + 1}`, { kind: 'box', from, to }));

/** Where a section code sits, or null for codes the Wankhede plan does not know. */
export const place = (code) => BLOCKS.get(code) || null;

/** The point at an angle, d units behind the boundary wall, with its outward direction. */
export function polar(angle, d) {
  const a = (angle * Math.PI) / 180;
  const nx = Math.sin(a), nz = -Math.cos(a);
  return { x: nx * (R0 + d), z: nz * (R0 + d), nx, nz };
}
