// Places every figure each frame from its unit's state, decides what it is doing
// (marching, fighting, galloping, dead) and feeds that to the GPU animation.
import * as THREE from 'three';
import { DURATION } from './battle.js';
import { toWorld } from './timeline.js';
import { romanInfantryGeometry, carthInfantryGeometry, cavalryGeometry, figureMaterials } from './figures.js';

const HALF_PI = Math.PI / 2;
const VEL_DT = 0.25;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Army {
  constructor(scene, timeline, world) {
    this.timeline = timeline;
    this.world = world;
    this.units = timeline.units;

    const geos = { romanInf: romanInfantryGeometry(), carthInf: carthInfantryGeometry(), cav: cavalryGeometry() };
    this.meshes = {};
    this.uniforms = [];
    for (const kind of Object.keys(geos)) {
      const units = this.units.filter((u) => u.kind === kind);
      const count = units.reduce((n, u) => n + u.figs, 0);
      const { mat, depth, uniforms } = figureMaterials(kind === 'cav');
      this.uniforms.push(uniforms);
      const mesh = new THREE.InstancedMesh(geos[kind], mat, count);
      mesh.customDepthMaterial = depth;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const anim = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
      anim.setUsage(THREE.DynamicDrawUsage);
      const team = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
      mesh.geometry.setAttribute('aAnim', anim);
      mesh.geometry.setAttribute('aTeam', team);
      let offset = 0;
      for (const u of units) {
        u.mesh = mesh;
        u.offset = offset;
        offset += u.figs;
      }
      this.meshes[kind] = mesh;
      scene.add(mesh);
    }

    // per-figure random traits
    let seed = 7;
    for (const u of this.units) {
      const r = rng(seed++ * 9973);
      const N = u.figs;
      u.d = {
        jx: new Float32Array(N), jz: new Float32Array(N), yawJ: new Float32Array(N), scale: new Float32Array(N),
        deathT: new Float32Array(N), deathX: new Float32Array(N), deathZ: new Float32Array(N), deathYaw: new Float32Array(N),
      };
      const team = u.mesh.geometry.attributes.aTeam.array;
      const anim = u.mesh.geometry.attributes.aAnim.array;
      const cols = u.colors.map((h) => new THREE.Color(h));
      for (let k = 0; k < N; k++) {
        u.d.jx[k] = r() * 2 - 1;
        u.d.jz[k] = r() * 2 - 1;
        u.d.yawJ[k] = r() * 2 - 1;
        u.d.scale[k] = (u.cav ? 0.95 : 0.92) + r() * 0.12;
        const c = cols[Math.floor(r() * cols.length)];
        const i = u.offset + k;
        team[i * 3] = c.r; team[i * 3 + 1] = c.g; team[i * 3 + 2] = c.b;
        anim[i * 4 + 1] = r();
        anim[i * 4 + 3] = r();
      }
    }
    this.precomputeDeaths();
  }

  // Figure k of a unit falls when the unit's living count drops to k. We find
  // that moment once, and where the body should lie, so scrubbing is exact.
  precomputeDeaths() {
    const memo = new Map();
    const stateAt = (t) => {
      const key = Math.round(t * 20);
      if (!memo.has(key)) memo.set(key, this.timeline.evaluate(key / 20));
      return memo.get(key);
    };
    for (const u of this.units) {
      const N = u.figs, track = u.tracks.alive, d = u.d;
      const r = rng(u.figs * 31 + u.id.length * 101);
      const final = N * track.at(DURATION);
      for (let k = 0; k < N; k++) {
        if (k + 0.5 < final) { d.deathT[k] = Infinity; continue; }
        let lo = 0, hi = DURATION;
        for (let it = 0; it < 32; it++) {
          const mid = (lo + hi) / 2;
          if (N * track.at(mid) <= k + 0.5) hi = mid; else lo = mid;
        }
        const t = hi;
        d.deathT[k] = t;
        const s = stateAt(t)[u.id];
        const W = s.width;
        const wF = u.cav ? 1 : (s.fight > 0.3 ? 1 : 0.15);
        const wL = s.besetL * 1.3, wR = s.besetR * 1.3, wB = s.besetB * 1.6 + s.routed * 4;
        let pick = r() * (wF + wL + wR + wB);
        let lx, lz, yaw;
        if ((pick -= wF) < 0) {
          lx = (r() - 0.5) * W * 0.96;
          const u2 = lx / W;
          lz = s.curve * (1 - 4 * u2 * u2) + (u.cav ? -r() * s.depth * 0.5 + 1.2 : 0.2 + r() * 1.4);
          yaw = 0;
        } else if ((pick -= wL) < 0) {
          lx = -W / 2 - 0.3 - r() * 1.2; lz = -r() * s.depth; yaw = -HALF_PI;
        } else if ((pick -= wR) < 0) {
          lx = W / 2 + 0.3 + r() * 1.2; lz = -r() * s.depth; yaw = HALF_PI;
        } else {
          lx = (r() - 0.5) * W * 0.96;
          const u2 = lx / W;
          lz = s.curve * (1 - 4 * u2 * u2) - s.depth - 0.3 - r() * 1.5;
          yaw = Math.PI;
        }
        const [wx, wz] = toWorld(s, lx, lz);
        d.deathX[k] = wx;
        d.deathZ[k] = wz;
        d.deathYaw[k] = s.yaw + yaw + (r() - 0.5) * 1.4;
      }
    }
  }

  update(t, S, Sn, clock, simDt, emit) {
    for (const un of this.uniforms) un.uTime.value = clock;
    const heightAt = this.world.heightAt;
    for (const u of this.units) {
      const s = S[u.id], sn = Sn[u.id], d = u.d;
      const mat = u.mesh.instanceMatrix.array;
      const anim = u.mesh.geometry.attributes.aAnim.array;
      const speed = Math.hypot(sn.x - s.x, sn.z - s.z) / VEL_DT;
      const fast = speed > (u.cav ? 2.4 : 2.8);
      const moving = speed > 0.35;
      const W = s.width;
      const c0 = Math.max(1, Math.floor(s.colsF)), c1 = c0 + 1, f = s.colsF - c0;
      const sp0 = W / c0, sp1 = W / c1;
      const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw);
      const rows = s.rows;
      const fightOn = s.fight > 0.5;
      const fightRows = u.cav ? Math.max(2, Math.ceil(rows * 0.7)) : 3;
      const emitDt = simDt;

      for (let k = 0; k < u.figs; k++) {
        const i = u.offset + k, m = i * 16, a = i * 4;
        const ph = anim[a + 1];
        const dT = d.deathT[k];
        if (t >= dT) {
          const x = d.deathX[k], z = d.deathZ[k];
          const y = Math.abs(x) > 230 || Math.abs(z) > 230 ? heightAt(x, z) : 0;
          writeMatrix(mat, m, x, y, z, d.deathYaw[k], d.scale[k]);
          anim[a] = 4;
          anim[a + 2] = Math.min(1, (t - dT) / 0.9);
          continue;
        }
        anim[a + 2] = 0;
        if (s.hidden) { hide(mat, m); continue; }

        const r0 = Math.floor(k / c0), col0 = k - r0 * c0;
        const r1 = Math.floor(k / c1), col1 = k - r1 * c1;
        let lx = ((col0 + 0.5) * sp0 - W / 2) * (1 - f) + ((col1 + 0.5) * sp1 - W / 2) * f;
        let lz = -(r0 * (1 - f) + r1 * f) * u.sz;
        const un = lx / W;
        lz += s.curve * (1 - 4 * un * un);
        lx += d.jx[k] * u.jitter;
        lz += d.jz[k] * u.jitter;

        let eng = fightOn && r0 < fightRows;
        let yawOff = 0;
        if (s.besetL > 0.05 && col0 < 2) { yawOff = -HALF_PI * s.besetL; if (s.besetL > 0.5) eng = true; }
        else if (s.besetR > 0.05 && col0 >= c0 - 2) { yawOff = HALF_PI * s.besetR; if (s.besetR > 0.5) eng = true; }
        if (s.besetB > 0.05 && r0 >= rows - 2) { yawOff = Math.PI * s.besetB; if (s.besetB > 0.5) eng = true; }

        if (eng) lz += 0.22 * Math.sin(clock * 1.6 + ph * 6.283);
        if (s.skirmish > 0.01) {
          lz += s.skirmish * 6 * Math.sin(clock * 0.45 + ph * 6.283);
          lx += s.skirmish * 2 * Math.sin(clock * 0.3 + ph * 3.1);
        }

        let st;
        if (fast || (s.routed > 0.5 && moving)) st = 3;
        else if (eng) st = 2;
        else if (s.skirmish > 0.2) st = Math.cos(clock * 0.45 + ph * 6.283) > -0.2 ? 3 : 1;
        else if (moving) st = 1;
        else st = 0;
        anim[a] = st;

        const x = s.x + lx * cy + lz * sy;
        const z = s.z - lx * sy + lz * cy;
        const y = Math.abs(x) > 230 || Math.abs(z) > 230 ? heightAt(x, z) : 0;
        writeMatrix(mat, m, x, y, z, s.yaw + yawOff + d.yawJ[k] * (eng ? 0.18 : 0.06), d.scale[k]);

        if (emitDt > 0) {
          const rate = st === 2 ? 0.09 : st === 3 ? (u.cav ? 0.55 : 0.12) : st === 1 ? (u.cav ? 0.05 : 0.012) : 0;
          if (rate && Math.random() < rate * emitDt) emit(x, y, z, st);
        }
      }
      u.mesh.instanceMatrix.needsUpdate = true;
      u.mesh.geometry.attributes.aAnim.needsUpdate = true;
    }
  }
}

function writeMatrix(e, m, x, y, z, yaw, sc) {
  const c = Math.cos(yaw) * sc, s = Math.sin(yaw) * sc;
  e[m] = c; e[m + 1] = 0; e[m + 2] = -s; e[m + 3] = 0;
  e[m + 4] = 0; e[m + 5] = sc; e[m + 6] = 0; e[m + 7] = 0;
  e[m + 8] = s; e[m + 9] = 0; e[m + 10] = c; e[m + 11] = 0;
  e[m + 12] = x; e[m + 13] = y; e[m + 14] = z; e[m + 15] = 1;
}

function hide(e, m) {
  for (let j = 0; j < 15; j++) e[m + j] = 0;
  e[m + 15] = 1;
}
