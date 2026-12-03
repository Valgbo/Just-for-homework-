// Battle data: units, their keyframes and the story captions.
// World axes: +x is east, +z is south. The Romans face south (yaw 0),
// the Carthaginians face north (yaw PI). The river Aufidus runs along the west.
//
// Each unit is a formation. Its "x, z" is the middle of the front rank, "width"
// is how wide the front is, and "curve" bows the whole formation forward
// (positive) or back (negative) in a parabola. The number of ranks comes from
// how many men are still alive, so formations get shallower as men fall.

const PI = Math.PI;

export const MEN_PER_FIGURE = 15;
export const DURATION = 186;

export const PHASES = [
  {
    t: 0,
    title: 'Deployment',
    text: 'Morning, 2 August 216 BC. Some 70,000 Roman and allied infantry form an unusually deep block. Hannibal pushes his Gauls and Iberians forward in a thin crescent and holds his African veterans back on either wing.',
  },
  {
    t: 24,
    title: 'The cavalry clash by the Aufidus',
    text: 'Hasdrubal’s heavy horse charges the Roman cavalry, which is pinned between the river and its own infantry. With no room to manoeuvre, the Romans are cut down almost to a man. The consul Paullus escapes to join the infantry.',
  },
  {
    t: 50,
    title: 'The crescent bends',
    text: 'The legions drive into the Gallic and Iberian centre. Step by step the crescent gives ground, flattens, then bows inward, drawing the Romans deeper into the pocket. A south-easterly wind blows dust into their faces.',
  },
  {
    t: 82,
    title: 'The trap closes',
    text: 'As the Romans press past them, the African infantry on both wings turn inward and fall on the Roman flanks. The legions can no longer push forward.',
  },
  {
    t: 98,
    title: 'Hasdrubal’s ride',
    text: 'Hasdrubal leads his cavalry right around the back of the Roman army and scatters Varro’s allied horse. He leaves the Numidians to chase them down, then turns on the Roman rear.',
  },
  {
    t: 130,
    title: 'Encirclement',
    text: 'Surrounded on every side, the Romans are packed so tightly they can barely lift their weapons. By evening about 70,000 lie dead by Polybius’s count (Livy gives about 48,000). Hannibal loses some 5,700 men.',
  },
];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ramp = (t, a, b) => {
  const u = clamp01((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const lerp = (a, b, f) => a + (b - a) * f;

// Romans: once the lines meet, the Roman front moulds itself to the Gallic crescent.
function romeFollow(t, S, s) {
  const g = S.gauls;
  const w = ramp(t, 30, 35);
  if (w === 0) return null;
  const k = ramp(t, 34, 58); // how far the Roman wings have wrapped round the crescent
  const curve = -g.curve * (s.width / g.width) ** 2 * k;
  const tip = g.z - g.curve; // world z of the middle of the Gallic line
  const front = tip - 1.3;
  return { z: lerp(s.z, front - curve, w), curve: lerp(s.curve, curve, w) };
}

// Africans: after wheeling, they hug the Roman flank.
function africanFollow(sign) {
  return (t, S, s) => {
    const w = ramp(t, 94, 100);
    if (w === 0) return null;
    const r = S.rome;
    const x = r.x + sign * (r.width / 2 + 1.4);
    const z = r.z - r.depth / 2;
    const width = Math.min(44, Math.max(28, r.depth * 0.92));
    const yaw = sign < 0 ? PI / 2 : 1.5 * PI;
    return { x: lerp(s.x, x, w), z: lerp(s.z, z, w), width: lerp(s.width, width, w), yaw: lerp(s.yaw, yaw, w) };
  };
}

// Hasdrubal: after his ride he presses against the Roman rear and follows it as it shrinks.
function hasdrubalFollow(t, S, s) {
  const w = ramp(t, 128, 136);
  if (w === 0) return null;
  const r = S.rome;
  const width = Math.max(r.width * 0.92, 64);
  const curve = r.curve * (width / r.width) ** 2;
  const z = r.z - r.depth + r.curve - curve - 1.6;
  return {
    x: lerp(s.x, r.x, w),
    z: lerp(s.z, z, w),
    width: lerp(s.width, width, w),
    curve: lerp(s.curve, curve, w),
    yaw: lerp(s.yaw, 0, w),
  };
}

// Order matters: a unit can only follow units listed before it.
export const UNITS = [
  {
    id: 'gauls',
    name: 'Gauls & Iberians',
    sub: 'Hannibal & Mago',
    side: 'carthage',
    kind: 'carthInf',
    men: 28000,
    sx: 1.35, sz: 1.3, jitter: 0.32,
    colors: ['#b9d8f2', '#eef3f6', '#9fc4e8', '#e4ecf2'],
    keys: [
      { t: 0, x: 0, z: 46, yaw: PI, width: 150, curve: 15, alive: 1, fight: 0 },
      { t: 6, z: 46 },
      { t: 24, z: 24, curve: 18 },
      { t: 32, z: 22 },
      { t: 33, fight: 0 }, { t: 35, fight: 1 },
      { t: 34, curve: 18, width: 150, alive: 1 },
      { t: 60, curve: 0, alive: 0.93 },
      { t: 82, curve: -22, width: 146, alive: 0.88 },
      { t: 100, curve: -24, width: 140, alive: 0.86 },
      { t: 126, z: 18, width: 125, alive: 0.845 },
      { t: 145, z: 15, width: 105, curve: -22, alive: 0.835 },
      { t: 162, z: 12, width: 92, curve: -22, alive: 0.825 },
      { t: 180, z: 10, width: 80, curve: -22, alive: 0.82 },
    ],
  },
  {
    id: 'rome',
    name: 'Roman & allied infantry',
    sub: 'Servilius & Regulus',
    side: 'rome',
    kind: 'romanInf',
    men: 70000,
    sx: 1.15, sz: 1.2, jitter: 0.12,
    colors: ['#b8291f', '#a8231b', '#c33427'],
    follow: romeFollow,
    keys: [
      { t: 0, x: 0, z: -78, yaw: 0, width: 165, curve: 0, fight: 0, alive: 1 },
      { t: 4, z: -78 },
      { t: 22, z: -22 },
      { t: 30, z: -8 },
      { t: 33, fight: 0 }, { t: 35, fight: 1 },
      { t: 34, width: 165, alive: 1 },
      { t: 60, width: 155, alive: 0.985 },
      { t: 82, width: 140, alive: 0.965 },
      { t: 97, besetL: 0, besetR: 0 },
      { t: 100, besetL: 1, besetR: 1, width: 130, alive: 0.93 },
      { t: 126, width: 115, alive: 0.85 },
      { t: 132, besetB: 0 }, { t: 136, besetB: 1 },
      { t: 145, width: 95, alive: 0.6 },
      { t: 162, width: 70, alive: 0.3 },
      { t: 180, width: 44, alive: 0.06 },
    ],
  },
  {
    id: 'afrL',
    name: 'African infantry',
    sub: 'Veterans',
    side: 'carthage',
    kind: 'carthInf',
    men: 6000,
    sx: 1.05, sz: 1.1, jitter: 0.08,
    colors: ['#1d3a78', '#23428a', '#1a3369'],
    follow: africanFollow(-1),
    keys: [
      { t: 0, x: -90, z: 52, yaw: PI, width: 22, alive: 1, fight: 0 },
      { t: 6, z: 52 }, { t: 22, z: 30 },
      { t: 82, x: -90, z: 30, yaw: PI, width: 22 },
      { t: 96, x: -67.4, z: 1, yaw: PI / 2, width: 43 },
      { t: 96.5, fight: 0 }, { t: 99, fight: 1 },
      { t: 100, alive: 1 }, { t: 180, alive: 0.958 },
    ],
  },
  {
    id: 'afrR',
    name: 'African infantry',
    sub: 'Veterans',
    side: 'carthage',
    kind: 'carthInf',
    men: 6000,
    sx: 1.05, sz: 1.1, jitter: 0.08,
    colors: ['#1d3a78', '#23428a', '#1a3369'],
    follow: africanFollow(1),
    keys: [
      { t: 0, x: 90, z: 52, yaw: PI, width: 22, alive: 1, fight: 0 },
      { t: 6, z: 52 }, { t: 22, z: 30 },
      { t: 82, x: 90, z: 30, yaw: PI, width: 22 },
      { t: 96, x: 67.4, z: 1, yaw: 1.5 * PI, width: 43 },
      { t: 96.5, fight: 0 }, { t: 99, fight: 1 },
      { t: 100, alive: 1 }, { t: 180, alive: 0.958 },
    ],
  },
  {
    id: 'hasdrubal',
    name: 'Heavy cavalry',
    sub: 'Hasdrubal',
    side: 'carthage',
    kind: 'cav',
    men: 6500,
    sx: 1.9, sz: 3.0, jitter: 0.3,
    colors: ['#21407f', '#1b3570', '#28488c'],
    follow: hasdrubalFollow,
    keys: [
      { t: 0, x: -128, z: 50, yaw: PI, width: 52, alive: 1, fight: 0 },
      { t: 20, x: -128, z: 50 },
      { t: 30, x: -124, z: -15 },
      { t: 29, fight: 0 }, { t: 31, fight: 1 }, { t: 47, fight: 1 }, { t: 49, fight: 0 },
      { t: 31, alive: 1 }, { t: 48, alive: 0.985 },
      { t: 54, x: -126, z: -8, width: 48 },
      { t: 98, x: -126, z: -8, yaw: PI },
      { t: 104, x: -112, z: -60, yaw: 2.9 },
      { t: 110, x: -45, z: -92, yaw: 2.0 },
      { t: 116, x: 55, z: -92, yaw: 1.57 },
      { t: 121, x: 120, z: -51.5, yaw: 0 },
      { t: 120, fight: 0 }, { t: 122, fight: 1 }, { t: 125, fight: 1 }, { t: 127, fight: 0 },
      { t: 125, alive: 0.98 },
      { t: 129, yaw: -0.6 },
      { t: 133, x: 20, z: -45, yaw: 0, width: 80 },
      { t: 134, fight: 0 }, { t: 137, fight: 1 },
      { t: 180, alive: 0.977 },
    ],
  },
  {
    id: 'romeCav',
    name: 'Roman cavalry',
    sub: 'Paullus',
    side: 'rome',
    kind: 'cav',
    men: 2400,
    sx: 1.9, sz: 3.0, jitter: 0.3,
    colors: ['#c63b2f', '#b5322a'],
    hideAfter: 72,
    keys: [
      { t: 0, x: -122, z: -76, yaw: 0, width: 36, alive: 1, fight: 0 },
      { t: 4, z: -76 }, { t: 22, z: -26 }, { t: 26, z: -26 }, { t: 30, z: -18 },
      { t: 29, fight: 0 }, { t: 31, fight: 1 }, { t: 48, fight: 1 }, { t: 50, fight: 0 },
      { t: 31, alive: 1 }, { t: 47, alive: 0.18 },
      { t: 49, x: -122, z: -18, yaw: 0 },
      { t: 52, z: -24, yaw: PI },
      { t: 49.5, routed: 0 }, { t: 50.5, routed: 1 },
      { t: 72, x: -135, z: -380 },
    ],
  },
  {
    id: 'alliedCav',
    name: 'Allied cavalry',
    sub: 'Varro',
    side: 'rome',
    kind: 'cav',
    men: 3600,
    sx: 1.9, sz: 3.0, jitter: 0.35,
    colors: ['#cf4a32', '#bd3f2c'],
    hideAfter: 150,
    keys: [
      { t: 0, x: 122, z: -76, yaw: 0, width: 44, alive: 1, fight: 0 },
      { t: 4, z: -76 }, { t: 22, z: -26 }, { t: 30, z: -18 },
      { t: 31, skirmish: 0 }, { t: 35, skirmish: 0.25 }, { t: 120, skirmish: 0.25 }, { t: 122, skirmish: 0 },
      { t: 35, alive: 1 }, { t: 118, alive: 0.93 },
      { t: 120, besetB: 0 }, { t: 122, besetB: 1 }, { t: 125, besetB: 1 }, { t: 127, besetB: 0 },
      { t: 125, alive: 0.62 }, { t: 140, alive: 0.45 },
      { t: 126, x: 122, z: -18, yaw: 0 },
      { t: 129, x: 132, z: -22, yaw: 1.86 },
      { t: 150, x: 420, z: -110 },
      { t: 125.5, routed: 0 }, { t: 126.5, routed: 1 },
    ],
  },
  {
    id: 'numidians',
    name: 'Numidian cavalry',
    sub: 'Hanno',
    side: 'carthage',
    kind: 'cav',
    men: 3500,
    sx: 2.6, sz: 3.4, jitter: 0.9,
    colors: ['#a9cdee', '#c4def4', '#93bde6'],
    hideAfter: 152,
    keys: [
      { t: 0, x: 131, z: 50, yaw: PI, width: 60, alive: 1, fight: 0 },
      { t: 20, z: 50 }, { t: 30, z: -6 },
      { t: 31, skirmish: 0 }, { t: 35, skirmish: 1 }, { t: 124, skirmish: 1 }, { t: 127, skirmish: 0 },
      { t: 35, alive: 1 }, { t: 124, alive: 0.985 },
      { t: 126, x: 131, z: -6, yaw: PI },
      { t: 130, x: 150, z: -16, yaw: 1.86 },
      { t: 152, x: 430, z: -100 },
    ],
  },
];
