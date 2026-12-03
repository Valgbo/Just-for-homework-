// Cinematic camera: a smooth path through hand-placed shots, keyed to battle time.
// Some shots track a unit as it moves. Any drag or scroll switches to free orbit.
import * as THREE from 'three';
import { centroid } from './timeline.js';

const track = (id, off, lookOff = [0, 0, 0]) => ({
  p: (S) => { const [x, z] = centroid(S[id]); return [x + off[0], off[1], z + off[2]]; },
  l: (S) => { const [x, z] = centroid(S[id]); return [x + lookOff[0], 2 + lookOff[1], z + lookOff[2]]; },
});

const SHOTS = [
  { t: 0, p: [230, 110, 210], l: [-10, 0, -10] },
  { t: 9, p: [130, 26, 85], l: [0, 2, 18] },
  { t: 18, p: [-45, 16, 70], l: [-115, 3, 10] },
  { t: 27, p: [-72, 10, 12], l: [-125, 2, -8] },
  { t: 38, p: [-85, 30, -78], l: [-122, 0, -16] },
  { t: 50, p: [-60, 48, -150], l: [-5, 0, -15] },
  { t: 62, p: [70, 95, -125], l: [0, 0, 15] },
  { t: 69, p: [175, 80, 10], l: [0, 0, 12] },
  { t: 77, p: [-10, 95, 160], l: [0, 0, 10] },
  { t: 87, p: [-150, 38, 55], l: [-62, 0, 8] },
  { t: 96, p: [-110, 62, 92], l: [-45, 0, 0] },
  { t: 103, ...track('hasdrubal', [-40, 48, -70]) },
  { t: 112, ...track('hasdrubal', [10, 42, -85]) },
  { t: 122, p: [175, 48, -115], l: [120, 0, -40] },
  { t: 133, p: [70, 62, -150], l: [5, 0, -25] },
  { t: 146, p: [-125, 110, -70], l: [0, 0, 8] },
  { t: 153, p: [-175, 95, 60], l: [0, 0, 8] },
  { t: 161, p: [60, 140, 175], l: [0, 0, 8] },
  { t: 172, p: [-140, 150, 105], l: [0, 0, 5] },
  { t: 186, p: [-75, 135, 140], l: [0, 0, 12] },
];

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

function catmull(p0, p1, p2, p3, u, out) {
  const u2 = u * u, u3 = u2 * u;
  return out.set(0, 0, 0)
    .addScaledVector(p0, -0.5 * u3 + u2 - 0.5 * u)
    .addScaledVector(p1, 1.5 * u3 - 2.5 * u2 + 1)
    .addScaledVector(p2, -1.5 * u3 + 2 * u2 + 0.5 * u)
    .addScaledVector(p3, 0.5 * u3 - 0.5 * u2);
}

export class CameraDirector {
  constructor(camera, controls, onModeChange) {
    this.camera = camera;
    this.controls = controls;
    this.mode = 'cine';
    this.onModeChange = onModeChange;
    this.look = new THREE.Vector3();
    this.goalP = new THREE.Vector3();
    this.goalL = new THREE.Vector3();
    this.snap = true;
    this.zoom = 1;
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.controls.enabled = mode === 'free';
    if (mode === 'free') this.controls.target.copy(this.look);
    this.onModeChange?.(mode);
  }

  shot(t, S) {
    let i = 0;
    while (i < SHOTS.length - 2 && SHOTS[i + 1].t <= t) i++;
    const a = SHOTS[i], b = SHOTS[i + 1];
    const u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
    const get = (k, key) => {
      const s = SHOTS[Math.min(SHOTS.length - 1, Math.max(0, k))];
      const v = s[key];
      return v3(typeof v === 'function' ? v(S) : v);
    };
    catmull(get(i - 1, 'p'), get(i, 'p'), get(i + 1, 'p'), get(i + 2, 'p'), u, this.goalP);
    catmull(get(i - 1, 'l'), get(i, 'l'), get(i + 1, 'l'), get(i + 2, 'l'), u, this.goalL);
    // narrow screens see less of the field, so stand further back
    if (this.zoom !== 1) this.goalP.sub(this.goalL).multiplyScalar(this.zoom).add(this.goalL);
  }

  update(t, S, dt) {
    if (this.mode !== 'cine') {
      this.controls.update();
      this.look.copy(this.controls.target);
      return;
    }
    this.shot(t, S);
    if (this.snap) {
      this.camera.position.copy(this.goalP);
      this.look.copy(this.goalL);
      this.snap = false;
    } else {
      const k = 1 - Math.exp(-dt * 2.5);
      this.camera.position.lerp(this.goalP, k);
      this.look.lerp(this.goalL, k);
    }
    this.camera.lookAt(this.look);
  }
}
