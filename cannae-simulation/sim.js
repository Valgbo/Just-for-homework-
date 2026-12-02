/* ==========================================================================
   CANNAE, 216 BC — simulation core
   --------------------------------------------------------------------------
   An agent-based model of the battle. Every block (about 500 men) moves,
   fights and breaks on its own; each group only has a few simple orders.
   Hannibal's double envelopment is NOT scripted: it has to emerge from the
   orders, the movement and the combat rules below.

   No DOM here, so the same file runs in the browser (window.CannaeSim) and in
   Node (require('./sim.js')) for headless testing.

   Map coordinates are metres. x grows to the east, y grows to the SOUTH.
   The Romans start in the north facing south; the Aufidus river runs along
   the west edge, on the Roman right.
   ========================================================================== */
(function (root) {
  'use strict';

  const MAP = Object.freeze({ w: 3600, h: 3000 });
  const CX = 1900;            // centre line of both armies
  const DT = 1;               // battle seconds per tick
  const REC_EVERY = 10;       // record a playback frame every N ticks
  const MAX_T = 5 * 3600;     // hard stop after 5 hours of battle
  const BLOCK = 500;          // men per full block
  const BASE = 0.055;         // men killed per second by a full block, frontal, even match
  const SIDE_MULT = [1, 1.8, 2.6]; // front / flank / rear

  const DEFAULTS = Object.freeze({
    seed: 216,
    romanDepth: 5,        // ranks of blocks in the Roman infantry mass (3 = a normal Roman line)
    romanCavalry: 6000,
    carthCavalry: 10000,
    centreYield: 1,       // 0 rigid, 1 historical, 2 falls back quickly
    hasdrubalRide: true,  // Hasdrubal rides behind the Roman army after beating its cavalry
  });

  const TYPES = {
    HI: { speed: 0.9, run: 1.6, radius: 24, turn: 0.06, reach: 0,   name: 'Heavy infantry' },
    LI: { speed: 1.3, run: 2.2, radius: 20, turn: 0.15, reach: 110, name: 'Light infantry' },
    HC: { speed: 3.0, run: 4.6, radius: 22, turn: 0.12, reach: 0,   name: 'Heavy cavalry' },
    LC: { speed: 3.6, run: 5.2, radius: 22, turn: 0.20, reach: 45,  name: 'Light cavalry' },
  };

  // How well the attacker's type does against the defender's type.
  const MATCH = {
    HI: { HI: 1.0,  LI: 1.3, HC: 0.7,  LC: 0.5 },
    LI: { HI: 0.35, LI: 0.7, HC: 0.35, LC: 0.5 },
    HC: { HI: 0.55, LI: 1.5, HC: 1.7,  LC: 1.0 },
    LC: { HI: 0.35, LI: 0.9, HC: 0.55, LC: 0.8 },
  };

  const GROUPS = {
    velites:   { side: 'R', type: 'LI', label: 'Velites', desc: 'Roman light skirmishers', att: 1, def: 1, mor: 0.8 },
    legions:   { side: 'R', type: 'HI', label: 'Legions', desc: 'Heavy infantry of eight legions and their Italian allies', att: 1.1, def: 1.05, mor: 1 },
    romCav:    { side: 'R', type: 'HC', label: 'Roman cavalry', desc: 'Citizen horse by the river, under the consul Aemilius Paullus', att: 1, def: 1, mor: 1 },
    alliedCav: { side: 'R', type: 'HC', label: 'Allied cavalry', desc: 'Italian allied horse on the open flank, under the consul Terentius Varro', att: 0.95, def: 0.95, mor: 0.85 },
    lights:    { side: 'C', type: 'LI', label: 'Slingers & spearmen', desc: 'Balearic slingers and light spearmen', att: 1.1, def: 1, mor: 0.8 },
    centre:    { side: 'C', type: 'HI', label: 'Gauls & Spaniards', desc: 'The crescent-shaped centre, led by Hannibal and his brother Mago', att: 1, def: 0.8, mor: 1.2 },
    afrL:      { side: 'C', type: 'HI', label: 'Africans', desc: 'African veteran infantry in captured Roman armour (left wing)', att: 1.2, def: 1.15, mor: 1.4 },
    afrR:      { side: 'C', type: 'HI', label: 'Africans', desc: 'African veteran infantry in captured Roman armour (right wing)', att: 1.2, def: 1.15, mor: 1.4 },
    hasdrubal: { side: 'C', type: 'HC', label: 'Hasdrubal', desc: "Hasdrubal's Gallic and Spanish heavy cavalry", att: 1.15, def: 1.0, mor: 1.15 },
    numidians: { side: 'C', type: 'LC', label: 'Numidians', desc: 'Numidian light horse with javelins', att: 0.8, def: 0.9, mor: 1.2 },
  };

  const INITIAL_PHASE = {
    velites: 'skirmish', legions: 'wait', romCav: 'engage', alliedCav: 'engage',
    lights: 'skirmish', centre: 'hold', afrL: 'hold', afrR: 'hold',
    hasdrubal: 'engage', numidians: 'skirmish',
  };

  // Captions for the moments the simulation detects. `act` is the stage of
  // the battle (used to colour the timeline).
  const EVENTS = {
    deploy: { act: 0, title: 'The armies deploy',
      text: 'Varro has packed the Roman infantry into a deep, narrow mass to smash through the centre. Hannibal answers with a thin crescent of Gauls and Spaniards, his African veterans held back at both ends and his cavalry on the wings.' },
    skirmish: { act: 0, title: 'Skirmish between the lines',
      text: 'Velites, Balearic slingers and light spearmen trade missiles while the heavy infantry moves up behind them.' },
    cavalry: { act: 1, title: 'Cavalry clash by the Aufidus',
      text: "Hasdrubal's Gallic and Spanish horse collide with the Roman cavalry in the cramped ground by the river. Polybius says many riders dismounted and fought on foot." },
    infantry: { act: 2, title: 'The legions strike the crescent',
      text: 'The Roman mass drives into the Gauls and Spaniards. The crescent gives ground, bending from convex to concave and drawing the Romans in.' },
    romCavBroken: { act: 2, title: 'The Roman cavalry breaks',
      text: "Paullus' horsemen are cut down or flee. Hasdrubal re-forms his squadrons and rides behind the whole Roman army." },
    romCavBrokenNoRide: { act: 2, title: 'The Roman cavalry breaks',
      text: "Paullus' horsemen are cut down or flee. In this what-if, Hasdrubal turns straight onto the flank of the Roman infantry." },
    alliedBroken: { act: 3, title: 'The allied cavalry flees',
      text: "Pinned by the Numidians and with Hasdrubal's horse closing in, Varro's cavalry scatters. The Numidians ride after the fugitives." },
    wheel: { act: 3, title: 'The Africans wheel inward',
      text: 'The Romans have pushed deep into the pocket. The African veterans at both ends turn and fall on the flanks of the Roman mass.' },
    rear: { act: 4, title: 'The trap closes',
      text: "Hasdrubal's cavalry charges into the Roman rear. The Roman army is surrounded on every side." },
    flankStrike: { act: 4, title: 'Hasdrubal hits the flank',
      text: "Hasdrubal's cavalry charges the western flank of the Roman infantry. The rear stays open." },
    centreBroken: { act: 3, title: 'The centre breaks',
      text: 'The Carthaginian centre cannot hold the weight of the Roman mass and gives way.' },
    collapse: { act: 5, title: 'Collapse',
      text: 'Crushed together, unable to use their weapons or to flee, the Roman soldiers are cut down where they stand.' },
    end: { act: 5, title: 'Aftermath', text: '' },
  };

  /* ------------------------------------------------------------------ utils */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  function angDiff(a, b) {
    let d = (b - a) % (2 * Math.PI);
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    return d;
  }
  const popcount4 = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);

  // Spatial hash so neighbour queries stay cheap.
  const CELL = 100, GPAD = 600;
  const GW = Math.ceil((MAP.w + 2 * GPAD) / CELL), GH = Math.ceil((MAP.h + 2 * GPAD) / CELL);
  const gcx = (x) => clamp(((x + GPAD) / CELL) | 0, 0, GW - 1);
  const gcy = (y) => clamp(((y + GPAD) / CELL) | 0, 0, GH - 1);

  /* ================================================================ Battle */
  function Battle(params) {
    const p = (this.p = Object.assign({}, DEFAULTS, params || {}));
    p.romanDepth = clamp(Math.round(+p.romanDepth), 3, 8);
    p.romanCavalry = clamp(+p.romanCavalry, 1000, 16000);
    p.carthCavalry = clamp(+p.carthCavalry, 1000, 16000);
    p.centreYield = clamp(+p.centreYield, 0, 2);
    p.seed = (+p.seed >>> 0) || 1;
    p.hasdrubalRide = !!p.hasdrubalRide;

    this.rng = mulberry32(p.seed);
    this.t = 0;
    this.done = false;
    this.endT = null;
    this.result = null;
    this.events = [];
    this.fired = {};
    this.units = [];
    this.act = [];
    this.grid = Array.from({ length: GW * GH }, () => []);
    this.killed = { R: 0, C: 0 };
    this.escaped = { R: 0, C: 0 };
    this.gKilled = {};
    this.init = {};
    this.gs = {};
    for (const k in GROUPS) { this.gs[k] = { phase: INITIAL_PHASE[k], t0: 0 }; this.gKilled[k] = 0; this.init[k] = 0; }
    this.frames = [];
    this.series = [];

    this.deploy();
    this.initSide = { R: 0, C: 0 };
    for (const u of this.units) { this.init[u.group] += u.strength; this.initSide[u.side] += u.strength; }
    this.aggregate();
    this.event('deploy');
    this.record();
  }

  Battle.prototype.riverX = function (y) {
    return this.geo.riverX0 + 45 * Math.sin(y / 520 + 0.6) - Math.max(0, y - 2300) * 0.35;
  };

  /* -------------------------------------------------------------- deploy */
  Battle.prototype.add = function (group, x, y, strength, name, q) {
    const g = GROUPS[group], ty = TYPES[g.type];
    this.units.push({
      id: this.units.length, group, side: g.side, type: g.type, name: name || g.label,
      x, y, r: ty.radius, facing: g.side === 'R' ? Math.PI / 2 : -Math.PI / 2,
      strength, maxStrength: strength, morale: 1, fatigue: 0,
      att: g.att * ((q && q.att) || 1), def: g.def * ((q && q.def) || 1), mor: g.mor,
      state: 'ok', target: -1, seek: -1, homeX: x, homeY: y,
      vx: 0, vy: 0, speedNow: 0, chargeT: 0, wp: 0, offX: 0, offY: 0, slot: null,
      pend: 0, flankHits: 0, rearHits: 0, crowd: 0, surrounded: false, routNear: 0,
      enemyNear: false, eff: 1, ghost: false, yielding: false,
    });
  };

  Battle.prototype.deploy = function () {
    const p = this.p;
    const split = (total) => { const n = Math.max(1, Math.round(total / BLOCK)); return { n, s: total / n }; };

    // Roman heavy infantry: 62,000 men, 124 blocks, `romanDepth` ranks deep.
    const depth = p.romanDepth, nLeg = 124, W = Math.ceil(nLeg / depth);
    const sx = 56, sy = 50, frontY = 1000;
    let placed = 0, k = 0;
    for (let row = 0; row < depth && placed < nLeg; row++) {
      const inRow = Math.min(W, nLeg - placed);
      for (let j = 0; j < inRow; j++) {
        const leg = (j * 4 / inRow) | 0; // four legion "columns" across the front, purely for labels
        this.add('legions', CX + (j - (inRow - 1) / 2) * sx, frontY - row * sy, BLOCK,
          (row % 2 ? 'Italian allied' : 'Roman') + ' infantry, ' + ['1st', '2nd', '3rd', '4th'][leg] + ' column');
        k++;
      }
      placed += inRow;
    }
    const romW = CX - ((W - 1) / 2) * sx, romE = CX + ((W - 1) / 2) * sx;
    this.romW = romW; this.romE = romE;

    // Velites: 8,000 in a loose screen ahead of the legions.
    const vw = Math.min(romE - romW, 1300);
    for (let i = 0; i < 16; i++) this.add('velites', CX - vw / 2 + (vw * i) / 15, 1250 + (i % 2) * 24, BLOCK, 'Velites');

    // Roman cavalry: crammed between the infantry and the river.
    { const { n, s } = split(p.romanCavalry * 0.4);
      for (let i = 0; i < n; i++) this.add('romCav', romW - 72 - Math.floor(i / 3) * 50, frontY - (i % 3) * 48, s, 'Roman cavalry'); }
    // Allied cavalry: on the open eastern flank.
    { const { n, s } = split(p.romanCavalry * 0.6);
      for (let i = 0; i < n; i++) this.add('alliedCav', romE + 72 + Math.floor(i / 2) * 50, frontY - (i % 2) * 48, s, 'Allied cavalry'); }

    // Carthaginian centre: 22,000 Gauls and Spaniards, 22 wide x 2 deep, bulging toward the Romans.
    const cw = 22, csx = 56, hw = ((cw - 1) / 2) * csx;
    this.geo = { hw, baseY: 1700, afrFrontY: 1760, romW: this.romW, romE: this.romE };
    for (let row = 0; row < 2; row++) {
      for (let j = 0; j < cw; j++) {
        const dx = (j - (cw - 1) / 2) * csx;
        const y = 1700 - 260 * (1 - (dx / hw) * (dx / hw)) + row * 50;
        const gaul = (j + row) % 2 === 0; // Polybius: companies of Gauls and Spaniards alternated
        this.add('centre', CX + dx, y, BLOCK, gaul ? 'Gallic warband' : 'Spanish infantry',
          gaul ? { att: 1.05, def: 0.94 } : { att: 1, def: 1.1 });
      }
    }
    // African veterans: 10,000, a deep column at each end of the crescent, set back.
    const afrIn = hw + 90;
    for (let i = 0; i < 10; i++) {
      const c = i % 2, r = (i / 2) | 0;
      this.add('afrL', CX - afrIn - c * 56, this.geo.afrFrontY + r * 50, BLOCK, 'African veterans (left)');
    }
    for (let i = 0; i < 10; i++) {
      const c = i % 2, r = (i / 2) | 0;
      this.add('afrR', CX + afrIn + c * 56, this.geo.afrFrontY + r * 50, BLOCK, 'African veterans (right)');
    }
    this.geo.afrLx = CX - afrIn; this.geo.afrRx = CX + afrIn;

    // Light infantry screen: 8,000.
    for (let i = 0; i < 16; i++) this.add('lights', CX - 560 + (1120 * i) / 15, 1350 + (i % 2) * 24, BLOCK, i % 2 ? 'Light spearmen' : 'Balearic slingers');

    // Hasdrubal's heavy horse by the river (west), Numidians on the open flank (east).
    { const { n, s } = split(p.carthCavalry * 0.6);
      const x0 = CX - afrIn - 56 - 80;
      for (let i = 0; i < n; i++) this.add('hasdrubal', x0 - Math.floor(i / 3) * 50, 1720 + (i % 3) * 48, s, 'Gallic & Spanish horse'); }
    { const { n, s } = split(p.carthCavalry * 0.4);
      const x0 = CX + afrIn + 56 + 90;
      for (let i = 0; i < n; i++) this.add('numidians', x0 + Math.floor(i / 2) * 62, 1720 + (i % 2) * 54, s, 'Numidian horse'); }

    // The river sits just west of whichever wing reaches furthest west.
    let minX = 1e9;
    for (const u of this.units) minX = Math.min(minX, u.x - u.r);
    this.geo.riverX0 = minX - 140;
    // Camps (for drawing and as rally points)
    this.geo.romanCamp = { x: CX + 450, y: 170 };
    this.geo.carthCamp = { x: CX - 250, y: 2830 };
  };

  /* --------------------------------------------------------------- events */
  Battle.prototype.event = function (key, extra) {
    if (this.fired[key] != null) return;
    this.fired[key] = this.t;
    const e = EVENTS[key];
    this.events.push(Object.assign({ t: this.t, key, act: e.act, title: e.title, text: e.text }, extra || {}));
  };

  /* ------------------------------------------------------------ bookkeeping */
  Battle.prototype.aggregate = function () {
    const A = {};
    for (const k in GROUPS) A[k] = { n: 0, str: 0, rout: 0, cx: 0, cy: 0, minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9 };
    const ok = { R: 0, C: 0 };
    for (const u of this.units) {
      if (u.state === 'dead' || u.state === 'escaped') continue;
      const a = A[u.group];
      if (u.state === 'rout') { a.rout++; continue; }
      a.n++; a.str += u.strength; a.cx += u.x; a.cy += u.y;
      if (u.x < a.minX) a.minX = u.x; if (u.x > a.maxX) a.maxX = u.x;
      if (u.y < a.minY) a.minY = u.y; if (u.y > a.maxY) a.maxY = u.y;
      ok[u.side] += u.strength;
    }
    for (const k in A) if (A[k].n) { A[k].cx /= A[k].n; A[k].cy /= A[k].n; }
    this.agg = A;
    this.ok = ok;
  };

  /* ---------------------------------------------------------------- orders */
  Battle.prototype.updateOrders = function () {
    const A = this.agg, gs = this.gs, t = this.t, G = this.geo, L = A.legions;

    if (gs.legions.phase === 'wait' && t >= 150) gs.legions.phase = 'advance';

    const V = gs.velites;
    if (V.phase === 'skirmish' && (t >= 480 || (L.n && L.maxY > 1250 - 160))) { V.phase = 'withdraw'; V.t0 = t; }
    if (V.phase === 'withdraw' && t - V.t0 > 320) V.phase = 'reserve';

    const Li = gs.lights;
    if (Li.phase === 'skirmish' && (t >= 480 || (L.n && L.maxY > 1350 - 230))) { Li.phase = 'withdraw'; Li.t0 = t; }
    if (Li.phase === 'withdraw' && t - Li.t0 > 520) Li.phase = 'support';

    // The Africans wait until the Romans have pushed level with them.
    if (gs.afrL.phase === 'hold') {
      let deep = 0;
      for (const u of this.act) {
        if (u.group === 'legions' && u.state === 'ok' && u.y > G.afrFrontY - 40 && u.x > G.afrLx && u.x < G.afrRx) deep++;
      }
      if (deep >= 4 || t > 7200) {
        gs.afrL.phase = gs.afrR.phase = 'wheel';
        this.event('wheel');
      }
    }

    const H = gs.hasdrubal;
    if (H.phase === 'engage' && A.romCav.n === 0 && t > 60) {
      if (this.p.hasdrubalRide) {
        this.event('romCavBroken');
        H.phase = 'ride'; H.t0 = t;
        const H_ = A.hasdrubal;
        const ry = Math.max(140, (L.n ? L.minY : 800) - 330);
        const east = (L.n ? L.maxX : CX + 700) + 260;
        H.wps = [{ x: H_.n ? H_.cx : 900, y: ry }, { x: east, y: ry }];
        for (const u of this.act) if (u.group === 'hasdrubal') {
          u.wp = 0;
          u.offX = clamp((u.x - H_.cx) * 0.5, -140, 140);
          u.offY = clamp((u.y - H_.cy) * 0.5, -100, 100);
        }
      } else {
        this.event('romCavBrokenNoRide');
        H.phase = 'flank';
      }
    }
    if (H.phase === 'ride') {
      let arrived = 0, n = 0;
      for (const u of this.act) if (u.group === 'hasdrubal' && u.state === 'ok') { n++; if (u.wp >= H.wps.length) arrived++; }
      const Ac = A.alliedCav, Hc = A.hasdrubal;
      const near = Ac.n && Hc.n && Math.hypot(Ac.cx - Hc.cx, Ac.cy - Hc.cy) < 420;
      if (A.alliedCav.n === 0) H.phase = 'rear';
      else if (n === 0 || arrived >= n * 0.5 || near) H.phase = 'strike';
    }
    if (H.phase === 'strike' && A.alliedCav.n === 0) H.phase = 'rear';
    if (H.phase === 'rear' && !H.slotted) { H.slotted = true; this.assignSlots('hasdrubal'); }

    const N = gs.numidians;
    if (N.phase === 'skirmish' && A.alliedCav.n === 0 && t > 60) {
      this.event('alliedBroken');
      N.phase = 'pursue'; N.t0 = t;
    }
    if (N.phase === 'pursue') {
      let fleeing = 0;
      for (const u of this.act) if (u.state === 'rout' && (u.group === 'alliedCav' || u.group === 'romCav')) fleeing++;
      if (t - N.t0 > 900 || fleeing === 0) N.phase = 'rear';
    }
    if (N.phase === 'rear' && !N.slotted) { N.slotted = true; this.assignSlots('numidians'); }


    if (this.fired.infantry != null && this.fired.wheel == null && A.centre.str < 0.3 * this.init.centre) this.event('centreBroken');
    if (this.fired.infantry != null && L.str < 0.4 * this.init.legions) this.event('collapse');
  };

  // Spread a cavalry group along the rear of the Roman army, sorted west to east.
  Battle.prototype.assignSlots = function (group) {
    const us = this.act.filter((u) => u.group === group && u.state === 'ok').sort((a, b) => a.x - b.x);
    us.forEach((u, i) => { u.slot = (i + 0.5) / us.length; });
  };

  // Nearest-enemy search used by movement; recomputed every few ticks.
  Battle.prototype.seekTarget = function (u, scoreFn, maxR) {
    const U = this.units;
    if (u.seek >= 0 && (this.t + u.id) % 4 !== 0) {
      const s = U[u.seek];
      if (s.state === 'ok' || s.state === 'rout') {
        const sc = scoreFn(u, s);
        if (sc < Infinity) return s;
      }
    }
    let best = null, bs = Infinity;
    const mr2 = maxR ? maxR * maxR : Infinity;
    for (const e of this.act) {
      if (e.side === u.side) continue;
      const dx = e.x - u.x, dy = e.y - u.y, d2 = dx * dx + dy * dy;
      if (d2 > mr2) continue;
      const pen = scoreFn(u, e);
      if (pen === Infinity) continue;
      const s = Math.sqrt(d2) + pen;
      if (s < bs) { bs = s; best = e; }
    }
    u.seek = best ? best.id : -1;
    return best;
  };

  const okOnly = (u, e) => (e.state === 'ok' ? 0 : Infinity);
  const isCav = (e) => e.type === 'HC' || e.type === 'LC';
  const isRomanFoot = (e) => e.group === 'legions' || e.group === 'velites';

  // Where an un-engaged unit wants to go: [x, y, speed, ghost?] or null to hold.
  Battle.prototype.desire = function (u) {
    const gs = this.gs, A = this.agg, ty = TYPES[u.type], ph = gs[u.group].phase, L = A.legions;
    const approach = (e, run) => {
      const d = Math.hypot(e.x - u.x, e.y - u.y);
      let x = e.x, y = e.y;
      // Spare horsemen ride for the flank of an enemy who is already busy with someone else.
      if (isCav(u) && e.target >= 0 && e.target !== u.id && d < 400) {
        const px = -Math.sin(e.facing), py = Math.cos(e.facing);
        const s = (u.x - e.x) * px + (u.y - e.y) * py >= 0 ? 1 : -1;
        x = e.x + px * s * 52 - Math.cos(e.facing) * 20;
        y = e.y + py * s * 52 - Math.sin(e.facing) * 20;
      }
      return [x, y, run && d < 260 ? ty.run : ty.speed];
    };
    const hover = (e, dist) => {
      const dx = u.x - e.x, dy = u.y - e.y, d = Math.hypot(dx, dy) || 1;
      return [e.x + (dx / d) * dist, e.y + (dy / d) * dist, d < dist - 15 ? ty.run : ty.speed];
    };

    switch (u.group) {
      case 'legions': {
        if (ph === 'wait') return null;
        const afrHold = gs.afrL.phase === 'hold';
        const e = this.seekTarget(u, (u, e) => {
          if (e.state !== 'ok') return Infinity;
          let pen = 0;
          if (afrHold && (e.group === 'afrL' || e.group === 'afrR')) pen += 250;
          if (isCav(e)) { // infantry turns to face horsemen, but never chases them
            const d = Math.hypot(e.x - u.x, e.y - u.y);
            if (d > 200) return Infinity;
            pen += 100;
          }
          return pen;
        });
        if (!e) return null;
        const cx = L.n ? L.cx : u.x;
        return [e.x + (cx - u.x) * 0.25, e.y, ty.speed];
      }
      case 'velites': {
        if (ph === 'skirmish') return [u.homeX, 1250, ty.speed];
        if (!L.n) return null;
        if (ph === 'withdraw') return [clamp(u.homeX, L.minX, L.maxX), L.minY - 80, ty.speed * 1.3, true];
        const e = this.seekTarget(u, okOnly, 260);
        if (e) return hover(e, 90);
        return [clamp(u.x, L.minX, L.maxX), L.minY - 70, ty.speed];
      }
      case 'romCav':
      case 'alliedCav': {
        const e = this.seekTarget(u, (u, e) => (e.state !== 'ok' ? Infinity : isCav(e) ? 0 : 400));
        if (!e) return null;
        const a = approach(e, true);
        // Each Roman cavalry wing stays on its own flank.
        const G = this.geo;
        a[1] = clamp(a[1], 650, 1750);
        if (u.group === 'romCav') a[0] = Math.min(a[0], G.romW);
        else a[0] = clamp(a[0], G.romE + 30, MAP.w - 60);
        return a;
      }
      case 'lights': {
        if (ph === 'skirmish') return [u.homeX, 1350, ty.speed];
        if (ph === 'withdraw') return [u.homeX, 2170, ty.speed * 1.2, true];
        const e = this.seekTarget(u, okOnly, 280);
        if (e) return hover(e, 95);
        return [u.homeX, 2170, ty.speed];
      }
      case 'centre': {
        // Keep the line together: if neighbours have fallen back further, fall back with them.
        let sum = 0, n = 0;
        for (const v of this.act) {
          if (v.group !== 'centre' || v.state !== 'ok' || v === u) continue;
          if (Math.abs(v.x - u.x) < 150 && Math.abs(v.y - u.y) < 220) { sum += v.y - v.homeY; n++; }
        }
        if (n) {
          const avg = sum / n, mine = u.y - u.homeY;
          if (avg > mine + 25) return [u.x, u.homeY + avg, 0.4];
        }
        return null;
      }
      case 'afrL':
      case 'afrR': {
        if (ph === 'hold') return null;
        const e = this.seekTarget(u, (u, e) => (e.state !== 'ok' ? Infinity : isRomanFoot(e) ? 0 : 200));
        return e ? approach(e, false) : null;
      }
      case 'hasdrubal': {
        const H = gs.hasdrubal;
        if (ph === 'engage') {
          const e = this.seekTarget(u, (u, e) => (e.state !== 'ok' ? Infinity : isCav(e) ? 0 : 500));
          return e ? approach(e, true) : null;
        }
        if (ph === 'ride') {
          if (u.wp < H.wps.length) {
            const w = H.wps[u.wp], tx = w.x + u.offX, ty_ = w.y + u.offY;
            if (Math.hypot(tx - u.x, ty_ - u.y) < 60) u.wp++;
            return [tx, ty_, ty.speed * 1.3];
          }
          const e = this.seekTarget(u, (u, e) => (e.state !== 'ok' ? Infinity : e.group === 'alliedCav' ? 0 : 600));
          return e ? approach(e, true) : null;
        }
        if (ph === 'strike') {
          const e = this.seekTarget(u, (u, e) => (e.state !== 'ok' ? Infinity : e.group === 'alliedCav' ? 0 : 600));
          return e ? approach(e, true) : null;
        }
        if (ph === 'rear') {
          // Ride down anyone fleeing; otherwise take a place in the cordon behind the
          // Roman army and charge whoever is closest to it.
          const L = A.legions;
          const runner = this.seekTarget(u, (u, e) => (e.state === 'rout' ? 0 : e.state === 'ok' && isRomanFoot(e) ? 140 : Infinity), 420);
          if (runner) return approach(runner, true);
          if (L.n && u.slot != null) {
            const sx = L.minX + u.slot * (L.maxX - L.minX), sy = L.minY - 70;
            if (Math.hypot(sx - u.x, sy - u.y) > 90) return [sx, sy, ty.speed * 1.2];
          }
        }
        // go for the Roman infantry
        const e = this.seekTarget(u, (u, e) => (e.state !== 'ok' ? Infinity : isRomanFoot(e) ? 0 : 300));
        return e ? approach(e, true) : null;
      }
      case 'numidians': {
        if (ph === 'skirmish') {
          // Harass and pin the allied cavalry without being drawn off the wing.
          const e = this.seekTarget(u, (u, e) => (e.state !== 'ok' ? Infinity : isCav(e) ? (e.group === 'alliedCav' ? 0 : 300) : 900));
          if (!e) return null;
          const h = hover(e, 72);
          h[0] = clamp(h[0], this.geo.afrRx + 60, MAP.w - 60);
          h[1] = clamp(h[1], 1050, 2150);
          return h;
        }
        if (ph === 'pursue') {
          const e = this.seekTarget(u, (u, e) => (e.state === 'rout' ? 0 : Infinity));
          if (e) return [e.x, e.y, ty.run];
        }
        // Screen the Roman rear and cut down anyone who gets out.
        const runner = this.seekTarget(u, (u, e) => (e.state === 'rout' ? 0 : Infinity), 600);
        if (runner) return [runner.x, runner.y, ty.run];
        const L = A.legions;
        if (L.n && u.slot != null) return [L.minX - 150 + u.slot * (L.maxX - L.minX + 300), L.minY - 220, ty.speed];
        const e = this.seekTarget(u, okOnly);
        return e ? hover(e, 75) : null;
      }
    }
    return null;
  };

  // Units that keep moving while they fight (riding past, or hit-and-run).
  Battle.prototype.movingFight = function (u) {
    const ph = this.gs[u.group].phase;
    if (u.group === 'hasdrubal' && (ph === 'ride' || ph === 'strike')) return true;
    if (u.group === 'numidians') return true;
    return false;
  };
  Battle.prototype.canFight = function (u) {
    const ph = this.gs[u.group].phase;
    if ((u.group === 'velites' || u.group === 'lights') && ph === 'withdraw') return false;
    return true;
  };

  /* ------------------------------------------------------------------ step */
  Battle.prototype.step = function () {
    if (this.done) return;
    const act = this.act;
    act.length = 0;
    for (const u of this.units) if (u.state === 'ok' || u.state === 'rout') act.push(u);

    const grid = this.grid;
    for (let i = 0; i < grid.length; i++) grid[i].length = 0;
    for (const u of act) grid[gcy(u.y) * GW + gcx(u.x)].push(u);

    this.aggregate();
    this.updateOrders();
    this.sense();
    this.combat();
    this.resolve();
    this.move();
    this.collide();
    this.bounds();

    this.t += DT;
    if (this.t % REC_EVERY === 0) this.record();
    this.checkEnd();
  };

  // Look around: crowding, encirclement, nearby routs, and pick a target.
  Battle.prototype.sense = function () {
    const U = this.units, grid = this.grid, R = 160, R2 = R * R;
    const cand = [], candD = [];
    for (const u of this.act) {
      u.crowd = 0; u.routNear = 0; u.enemyNear = false; u.flankHits = 0; u.rearHits = 0; u.pend = 0;
      let quads = 0;
      cand.length = 0; candD.length = 0;
      const reach = TYPES[u.type].reach;
      const x0 = gcx(u.x - R), x1 = gcx(u.x + R), y0 = gcy(u.y - R), y1 = gcy(u.y + R);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
        const cell = grid[cy * GW + cx];
        for (let i = 0; i < cell.length; i++) {
          const v = cell[i];
          if (v === u) continue;
          const dx = v.x - u.x, dy = v.y - u.y, d2 = dx * dx + dy * dy;
          if (d2 > R2) continue;
          if (v.side === u.side) {
            if (d2 < 110 * 110) u.crowd++;
            if (v.state === 'rout' && d2 < 150 * 150) u.routNear++;
          } else {
            if (v.state === 'ok') {
              u.enemyNear = true;
              // quadrant relative to where the unit faces: 1 front, 2 right, 4 left, 8 behind
              const rel = angDiff(u.facing, Math.atan2(dy, dx));
              quads |= rel > -0.785 && rel < 0.785 ? 1 : rel >= 2.356 || rel <= -2.356 ? 8 : rel > 0 ? 2 : 4;
            }
            const d = Math.sqrt(d2);
            if (d <= u.r + v.r + 10 + reach) { cand.push(v); candD.push(d); }
          }
        }
      }
      u.surrounded = (quads & 8) !== 0 && popcount4(quads) >= 3; // enemies behind and on two other sides
      u.eff = u.crowd <= 14 ? 1 : Math.max(0.3, 1 - 0.08 * (u.crowd - 14));

      if (u.state !== 'ok' || !this.canFight(u)) { u.target = -1; continue; }
      const ph = this.gs[u.group].phase;
      const rideOnly = u.group === 'hasdrubal' && ph === 'ride';
      const strike = u.group === 'hasdrubal' && ph === 'strike';
      const pursuer = isCav(u) && u.side === 'C' && ph !== 'engage';
      const prev = u.target;
      let best = null, bs = Infinity;
      for (let i = 0; i < cand.length; i++) {
        const v = cand[i], d = candD[i];
        const melee = d <= u.r + v.r + 10;
        if (rideOnly && (v.state !== 'rout' || !melee)) continue;
        let s = d + Math.abs(angDiff(u.facing, Math.atan2(v.y - u.y, v.x - u.x))) * 35;
        if (v.state === 'rout') s += pursuer ? -40 : 300;
        if (strike && v.group !== 'alliedCav') s += 150;
        if (v.id === prev) s -= 200; // keep fighting the same enemy
        if (s < bs) { bs = s; best = v; }
      }
      u.target = best ? best.id : -1;
      if (best && prev !== best.id && prev < 0 && isCav(u) && u.speedNow >= 2.4) u.chargeT = 30;
    }
  };

  Battle.prototype.combat = function () {
    const U = this.units, rng = this.rng, gs = this.gs;
    for (const u of this.act) {
      if (u.chargeT > 0) u.chargeT -= DT;
      if (u.state !== 'ok' || u.target < 0) continue;
      const e = U[u.target];
      const dx = u.x - e.x, dy = u.y - e.y, d = Math.hypot(dx, dy);
      const melee = d <= u.r + e.r + 12;
      const ang = Math.abs(angDiff(e.facing, Math.atan2(dy, dx)));
      const side = ang < 1.22 ? 0 : ang < 2.18 ? 1 : 2;

      let k = BASE * (u.strength / BLOCK) * (u.att / e.def) * MATCH[u.type][e.type];
      k *= (1 - 0.45 * u.fatigue) * u.eff;
      if (melee) {
        k *= SIDE_MULT[side];
        if (side === 1) e.flankHits++; else if (side === 2) e.rearHits++;
        if (u.chargeT > 0) k *= 2;
      } else {
        k *= 1 + 0.15 * side;
      }
      if (e.state === 'rout') k *= isCav(u) ? 10 : 5; // a fleeing man cannot defend himself, least of all from horsemen
      k *= 0.8 + 0.4 * rng();
      e.pend += k * DT;
      u.fatigue = Math.min(1, u.fatigue + 0.00011 * DT);

      // Detect the big moments of the battle.
      if (melee) {
        if (this.fired.cavalry == null && isCav(u) && isCav(e) && u.type === 'HC' && e.type === 'HC') this.event('cavalry');
        if (this.fired.infantry == null && u.group === 'legions' && e.group === 'centre') this.event('infantry');
        if (u.group === 'hasdrubal' && isRomanFoot(e)) {
          if (gs.hasdrubal.phase === 'rear') {
            this.event('rear', this.fired.wheel == null
              ? { text: "Hasdrubal's cavalry charges into the Roman rear. With the Africans still poised on both flanks, the Roman army is being hemmed in from behind." }
              : null);
          }
          else if (gs.hasdrubal.phase === 'flank') this.event('flankStrike');
        }
      } else if (this.fired.skirmish == null && u.type === 'LI' && e.type === 'LI') this.event('skirmish');
    }
  };

  // Apply casualties, update morale, break or rally.
  Battle.prototype.resolve = function () {
    const ok = this.ok, init = this.initSide;
    for (const u of this.act) {
      const loss = Math.min(u.pend, u.strength);
      if (loss > 0) { u.strength -= loss; this.killed[u.side] += loss; this.gKilled[u.group] += loss; }

      // Cavalry fights were decided by nerve more than by killing.
      let dm = -(loss / u.maxStrength) * (isCav(u) ? 2.6 : 1.8) * (u.yielding ? 0.55 : 1);
      dm -= 0.0008 * Math.min(u.flankHits, 3) + 0.0025 * Math.min(u.rearHits, 3);
      const pressed = u.surrounded || u.flankHits > 0 || u.rearHits > 0;
      if (u.surrounded) dm -= 0.0012;
      if (pressed && u.crowd > 14) dm -= 0.0003 * (u.crowd - 14); // crushed together
      if (u.enemyNear) dm -= 0.0005 * Math.min(u.routNear, 4);   // panic spreads
      const armyLeft = ok[u.side] / init[u.side];
      if (armyLeft < 0.5) dm -= 0.0012 * (0.5 - armyLeft);
      dm /= u.mor;
      if (!u.enemyNear) dm += u.state === 'rout' ? 0.0025 : 0.002;
      u.morale = clamp(u.morale + dm, 0, 1);
      if (u.target < 0 && u.state === 'ok') u.fatigue = Math.max(0, u.fatigue - 0.00005);

      if (u.strength < 40) {
        this.killed[u.side] += u.strength; this.gKilled[u.group] += u.strength;
        u.strength = 0; u.state = 'dead'; u.target = -1;
        continue;
      }
      if (u.state === 'ok' && u.morale < 0.18) {
        // Packed in among their own side with the enemy close, men cannot run: they
        // stand and die. Only blocks with room around them can break and flee.
        if (u.crowd >= 12 && u.enemyNear) u.morale = Math.max(u.morale, 0.02);
        else { u.state = 'rout'; u.target = -1; }
      }
      // Hannibal's steadiest troops could be rallied; a broken Roman unit at Cannae was not.
      else if (u.side === 'C' && u.mor >= 1.2 && u.state === 'rout' && !u.enemyNear && u.morale > 0.5 && u.strength > 0.25 * u.maxStrength) u.state = 'ok';
    }
  };

  Battle.prototype.move = function () {
    const U = this.units, G = this.geo, cy_ = this.p.centreYield;
    const yieldSpeed = 0.15 * cy_;
    for (const u of this.act) {
      const ty = TYPES[u.type];
      let vx = 0, vy = 0, face = null;
      u.ghost = false; u.yielding = false;

      if (u.state === 'rout') {
        let fx = 0, fy = u.side === 'R' ? -1 : 1;
        for (const e of this.act) {
          if (e.side === u.side || e.state !== 'ok') continue;
          const dx = u.x - e.x, dy = u.y - e.y, d2 = dx * dx + dy * dy;
          if (d2 > 300 * 300 || d2 < 1) continue;
          const d = Math.sqrt(d2), w = 120 / d;
          fx += (dx / d) * w; fy += (dy / d) * w;
        }
        const n = Math.hypot(fx, fy) || 1;
        const sp = ty.run * (1 - 0.3 * u.fatigue) * clamp(1.2 - u.crowd / 12, 0.15, 1); // hard to run through a crowd
        vx = (fx / n) * sp; vy = (fy / n) * sp;
        face = Math.atan2(vy, vx);
        u.fatigue = Math.min(1, u.fatigue + 0.00008);
      } else {
        const e = u.target >= 0 ? U[u.target] : null;
        if (e && !this.movingFight(u)) {
          const dx = e.x - u.x, dy = e.y - u.y, d = Math.hypot(dx, dy) || 1;
          face = Math.atan2(dy, dx);
          const melee = d <= u.r + e.r + 12;
          if (u.group === 'centre' && yieldSpeed > 0 && melee) {
            const dxc = clamp((u.x - CX) / G.hw, -1, 1);
            const limitY = G.baseY + cy_ * (60 + 330 * (1 - dxc * dxc));
            if (u.y < limitY) { vy = yieldSpeed; u.yielding = true; }
          } else if (melee) {
            // Press forward: hard if we have the enemy's flank or rear, gently otherwise.
            const ang = Math.abs(angDiff(e.facing, Math.atan2(-dy, -dx)));
            const press = ang >= 1.22 ? 0.15 : 0.03;
            vx = (dx / d) * press; vy = (dy / d) * press;
          }
        } else {
          const des = this.desire(u);
          if (des) {
            const dx = des[0] - u.x, dy = des[1] - u.y, d = Math.hypot(dx, dy);
            if (d > 2) {
              const sp = Math.min(des[2] * (1 - 0.35 * u.fatigue), d);
              vx = (dx / d) * sp; vy = (dy / d) * sp;
              face = Math.atan2(dy, dx);
              u.ghost = !!des[3];
              if (sp > ty.speed + 0.1) u.fatigue = Math.min(1, u.fatigue + 0.00006);
            }
          }
          if (e && this.movingFight(u) && u.group === 'numidians') face = Math.atan2(e.y - u.y, e.x - u.x);
        }
      }
      if (face != null) {
        const turn = (u.state === 'rout' ? 3 : 1) * ty.turn * DT;
        const dA = angDiff(u.facing, face);
        u.facing += clamp(dA, -turn, turn);
      }
      u.x += vx * DT; u.y += vy * DT;
      u.vx = vx; u.vy = vy;
      u.speedNow = Math.hypot(vx, vy);
    }
  };

  // Units are solid: push overlapping blocks apart. Engaged units are not
  // shoved around by their own side, so the rear ranks cannot bulldoze the front.
  Battle.prototype.collide = function () {
    const grid = this.grid;
    for (let iter = 0; iter < 2; iter++) {
      for (const a of this.act) {
        const x0 = gcx(a.x - 60), x1 = gcx(a.x + 60), y0 = gcy(a.y - 60), y1 = gcy(a.y + 60);
        for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
          const cell = grid[cy * GW + cx];
          for (let i = 0; i < cell.length; i++) {
            const b = cell[i];
            if (b.id <= a.id || (b.state !== 'ok' && b.state !== 'rout')) continue;
            const rr = a.r + b.r;
            let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
            if (d2 >= rr * rr) continue;
            if (d2 < 1e-6) { dx = 0.5 - this.rng(); dy = 0.5 - this.rng(); d2 = dx * dx + dy * dy; }
            const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
            let ov = rr - d, wa = 0.5, wb = 0.5;
            if (a.side === b.side) {
              if (a.ghost || b.ghost) continue;
              const aA = a.state === 'ok' && a.target >= 0, bA = b.state === 'ok' && b.target >= 0;
              if (aA && !bA) { wa = 0; wb = 1; } else if (bA && !aA) { wa = 1; wb = 0; }
              ov *= 0.6;
            } else if (a.state === 'rout' && b.state !== 'rout') { wa = 0.8; wb = 0.2; }
            else if (b.state === 'rout' && a.state !== 'rout') { wa = 0.2; wb = 0.8; }
            a.x -= nx * ov * wa; a.y -= ny * ov * wa;
            b.x += nx * ov * wb; b.y += ny * ov * wb;
          }
        }
      }
    }
  };

  Battle.prototype.bounds = function () {
    for (const u of this.act) {
      if (u.state !== 'ok' && u.state !== 'rout') continue;
      const rx = this.riverX(u.y) + u.r;
      if (u.x < rx) u.x = rx;
      if (u.state === 'rout') {
        const out = u.side === 'R' ? (u.y < -30 || u.x > MAP.w + 30) : (u.y > MAP.h + 30 || u.x > MAP.w + 30);
        if (out) {
          this.escaped[u.side] += u.strength;
          u.state = 'escaped'; u.target = -1;
          continue;
        }
        if (u.side === 'R') { u.y = Math.min(u.y, MAP.h - u.r); }
        else { u.y = Math.max(u.y, u.r); }
      } else {
        u.x = clamp(u.x, u.r, MAP.w - u.r);
        u.y = clamp(u.y, u.r, MAP.h - u.r);
      }
    }
  };

  Battle.prototype.checkEnd = function () {
    const ok = this.ok, init = this.initSide, t = this.t;
    if (this.endT == null) {
      if (ok.R < 0.03 * init.R || ok.C < 0.15 * init.C) this.endT = Math.min(MAX_T, t + 1800); // pursuit and slaughter
      else if (t >= MAX_T) this.endT = t;
    } else if (t < this.endT && t % 60 === 0) {
      // Stop early once the losing side has nobody left on the field.
      const loser = ok.R < 0.03 * init.R ? 'R' : 'C';
      let left = 0;
      for (const u of this.units) if (u.side === loser && u.state === 'rout') left += u.strength;
      if (left < 0.04 * init[loser]) this.endT = t;
    }
    if (this.endT != null && t >= this.endT) this.finish();
  };

  Battle.prototype.finish = function () {
    this.done = true;
    let trappedR = 0, trappedC = 0, fightingR = 0, fightingC = 0;
    for (const u of this.units) {
      if (u.state === 'rout') { if (u.side === 'R') trappedR += u.strength; else trappedC += u.strength; }
      if (u.state === 'ok') { if (u.side === 'R') fightingR += u.strength; else fightingC += u.strength; }
    }
    const romanCrushed = this.ok.R < 0.15 * this.initSide.R;
    const carthBroken = this.ok.C < 0.3 * this.initSide.C;
    const winner = romanCrushed && !carthBroken ? 'C' : carthBroken && !romanCrushed ? 'R' : 'draw';
    this.result = {
      winner,
      t: this.t,
      romanKilled: Math.round(this.killed.R),
      romanEscaped: Math.round(this.escaped.R),
      romanTrapped: Math.round(trappedR),       // fleeing but still on the field: taken prisoner
      romanStanding: Math.round(fightingR),
      carthKilled: Math.round(this.killed.C),
      carthEscaped: Math.round(this.escaped.C + trappedC),
      carthStanding: Math.round(fightingC),
      initial: { R: Math.round(this.initSide.R), C: Math.round(this.initSide.C) },
      groupKilled: Object.fromEntries(Object.entries(this.gKilled).map(([k, v]) => [k, Math.round(v)])),
    };
    const r = this.result, f = (n) => n.toLocaleString('en-US');
    const text = winner === 'C'
      ? `Rome has lost ${f(r.romanKilled)} men killed; ${f(r.romanEscaped)} escaped and ${f(r.romanTrapped + r.romanStanding)} were trapped on the field. Carthage lost ${f(r.carthKilled)}.`
      : winner === 'R'
        ? `The Carthaginian army breaks. Carthage lost ${f(r.carthKilled)} men; Rome lost ${f(r.romanKilled)}.`
        : `Neither army is destroyed. Rome lost ${f(r.romanKilled)} men, Carthage ${f(r.carthKilled)}.`;
    this.event('end', { text, title: winner === 'C' ? 'Aftermath: a Carthaginian victory' : winner === 'R' ? 'Aftermath: a Roman victory' : 'Aftermath: no decision' });
    if (this.t % REC_EVERY !== 0) this.record();
  };

  /* ------------------------------------------------------------- recording */
  // Each frame: 7 floats per unit: x, y, facing, strength, morale, state, target.
  // state: 0 ok, 1 fighting, 2 routing, 3 dead, 4 escaped
  const STRIDE = 7;
  Battle.prototype.record = function () {
    const n = this.units.length, f = new Float32Array(n * STRIDE);
    const ok = { R: 0, C: 0 }, rout = { R: 0, C: 0 };
    for (let i = 0; i < n; i++) {
      const u = this.units[i], o = i * STRIDE;
      f[o] = u.x; f[o + 1] = u.y; f[o + 2] = u.facing; f[o + 3] = u.strength; f[o + 4] = u.morale;
      f[o + 5] = u.state === 'dead' ? 3 : u.state === 'escaped' ? 4 : u.state === 'rout' ? 2 : u.target >= 0 ? 1 : 0;
      f[o + 6] = u.target;
      if (u.state === 'ok') ok[u.side] += u.strength;
      else if (u.state === 'rout') rout[u.side] += u.strength;
    }
    this.frames.push(f);
    this.series.push({
      t: this.t, okR: ok.R, okC: ok.C, routR: rout.R, routC: rout.C,
      killedR: this.killed.R, killedC: this.killed.C, escR: this.escaped.R, escC: this.escaped.C,
    });
  };

  // Run until finished (headless).
  Battle.prototype.runToEnd = function () { while (!this.done) this.step(); return this.result; };

  const api = { Battle, MAP, DEFAULTS, GROUPS, TYPES, EVENTS, DT, REC_EVERY, STRIDE, BLOCK, MAX_T };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CannaeSim = api;
})(typeof window !== 'undefined' ? window : this);
