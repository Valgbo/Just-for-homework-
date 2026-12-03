// Turns the keyframes in battle.js into the state of every unit at any time t.
// Each property is a smooth, monotone curve through its keyframes, so units
// ease into and out of each move without overshooting.
import { MEN_PER_FIGURE } from './battle.js';

const PROPS = ['x', 'z', 'yaw', 'width', 'curve', 'fight', 'besetL', 'besetR', 'besetB', 'alive', 'skirmish', 'routed'];
const DEFAULTS = { x: 0, z: 0, yaw: 0, width: 10, curve: 0, fight: 0, besetL: 0, besetR: 0, besetB: 0, alive: 1, skirmish: 0, routed: 0 };

class Track {
  constructor(points) {
    points.sort((a, b) => a[0] - b[0]);
    // merge duplicate times (the later key wins)
    const pts = [];
    for (const p of points) {
      if (pts.length && Math.abs(pts[pts.length - 1][0] - p[0]) < 1e-6) pts[pts.length - 1] = p;
      else pts.push(p);
    }
    this.t = pts.map((p) => p[0]);
    this.v = pts.map((p) => p[1]);
    const n = pts.length;
    this.m = new Array(n).fill(0);
    // Fritsch–Butland tangents: smooth and never overshooting
    for (let i = 1; i < n - 1; i++) {
      const h0 = this.t[i] - this.t[i - 1], h1 = this.t[i + 1] - this.t[i];
      const d0 = (this.v[i] - this.v[i - 1]) / h0, d1 = (this.v[i + 1] - this.v[i]) / h1;
      if (d0 * d1 <= 0) continue;
      const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
      this.m[i] = (w1 + w2) / (w1 / d0 + w2 / d1);
    }
  }
  at(t) {
    const T = this.t, V = this.v, n = T.length;
    if (t <= T[0]) return V[0];
    if (t >= T[n - 1]) return V[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (T[mid] <= t) lo = mid; else hi = mid;
    }
    const h = T[hi] - T[lo], s = (t - T[lo]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * V[lo] + (s3 - 2 * s2 + s) * h * this.m[lo]
      + (-2 * s3 + 3 * s2) * V[hi] + (s3 - s2) * h * this.m[hi];
  }
}

export class Timeline {
  constructor(units) {
    this.units = units;
    for (const u of units) {
      u.figs = Math.round(u.men / MEN_PER_FIGURE);
      u.cav = u.kind === 'cav';
      u.tracks = {};
      for (const p of PROPS) {
        const pts = u.keys.filter((k) => k[p] !== undefined).map((k) => [k.t, k[p]]);
        u.tracks[p] = new Track(pts.length ? pts : [[0, DEFAULTS[p]]]);
      }
    }
  }

  evaluate(t) {
    const S = {};
    for (const u of this.units) {
      const s = {};
      for (const p of PROPS) s[p] = u.tracks[p].at(t);
      if (u.follow) {
        const o = u.follow(t, S, s);
        if (o) Object.assign(s, o);
      }
      s.aliveCount = u.figs * s.alive;
      s.colsF = Math.max(1, s.width / u.sx);
      const c = Math.max(1, Math.floor(s.colsF));
      s.rows = Math.max(1, Math.ceil(s.aliveCount / c));
      s.depth = s.rows * u.sz;
      s.hidden = u.hideAfter !== undefined && t > u.hideAfter;
      s.men = Math.round(u.men * s.alive);
      S[u.id] = s;
    }
    return S;
  }
}

// Local formation coordinates (lx across the front, lz forward) to world x/z.
export function toWorld(s, lx, lz) {
  const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
  return [s.x + lx * c + lz * sn, s.z - lx * sn + lz * c];
}

// Middle of a formation, for banners and the camera.
export function centroid(s) {
  return toWorld(s, 0, -s.depth / 2 + s.curve * 0.6);
}
