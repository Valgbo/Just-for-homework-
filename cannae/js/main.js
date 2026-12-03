import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DURATION, PHASES, UNITS } from './battle.js';
import { Timeline } from './timeline.js';
import { buildWorld } from './world.js';
import { Army } from './army.js';
import { Dust } from './dust.js';
import { CameraDirector } from './camera.js';
import { UI } from './ui.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 6000);

const world = buildWorld(scene, renderer);
const timeline = new Timeline(UNITS);
const army = new Army(scene, timeline, world);
const dust = new Dust(scene);

const controls = new OrbitControls(camera, canvas);
controls.enabled = false;
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = 1.48;
controls.minDistance = 6;
controls.maxDistance = 1100;

const params = new URLSearchParams(location.search);
const state = {
  t: Math.min(DURATION, Math.max(0, +params.get('t') || 0)),
  playing: false,
  speed: 1,
  clock: 0,
  banners: params.get('banners') !== '0',
};

const ui = new UI({
  units: UNITS,
  onSeek: (t, jump) => seek(t, jump),
  onToggle: () => setPlaying(!state.playing),
  onSpeed: (s) => { state.speed = s; },
  onCamera: () => director.setMode(director.mode === 'cine' ? 'free' : 'cine'),
  onBanners: () => { state.banners = !state.banners; ui.setBanners(state.banners); },
});
const director = new CameraDirector(camera, controls, (m) => ui.setCameraMode(m));
ui.setCameraMode('cine');
ui.setBanners(state.banners);

function setPlaying(p) {
  if (p && state.t >= DURATION) seek(0, true);
  state.playing = p;
  ui.setPlaying(p);
}

function seek(t, jump) {
  const prev = state.t;
  state.t = Math.min(DURATION, Math.max(0, t));
  if (Math.abs(state.t - prev) > 3) dust.clear();
  if (jump && director.mode === 'cine') director.snap = true;
}

// Any drag or scroll on the scene hands the camera to the viewer.
const takeControl = () => director.setMode('free');
canvas.addEventListener('pointerdown', takeControl);
canvas.addEventListener('wheel', takeControl, { passive: true });

window.addEventListener('keydown', (e) => {
  if (e.target.closest('input, button') && e.code === 'Space') e.preventDefault();
  if (e.code === 'Space') { e.preventDefault(); setPlaying(!state.playing); }
  else if (e.code === 'ArrowRight') seek(state.t + 5, true);
  else if (e.code === 'ArrowLeft') seek(state.t - 5, true);
  else if (e.key >= '1' && e.key <= String(PHASES.length)) seek(PHASES[+e.key - 1].t + 0.01, true);
  else if (e.key === 'c' || e.key === 'C') director.setMode(director.mode === 'cine' ? 'free' : 'cine');
  else if (e.key === 'b' || e.key === 'B') { state.banners = !state.banners; ui.setBanners(state.banners); }
});

const intro = document.getElementById('intro');
document.getElementById('start').addEventListener('click', () => {
  intro.classList.add('gone');
  setTimeout(() => { intro.hidden = true; }, 700);
  setPlaying(true);
});
if (params.has('t')) { intro.hidden = true; }
if (params.has('cam')) {
  const c = params.get('cam').split(',').map(Number);
  director.setMode('free');
  camera.position.set(c[0], c[1], c[2]);
  controls.target.set(c[3], c[4], c[5]);
}

let W = 0, H = 0;
function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.fov = W < H ? 58 : 42;
  director.zoom = W < H ? 1.45 : 1;
  camera.updateProjectionMatrix();
  dust.setScale(H * renderer.getPixelRatio(), camera.fov);
}
window.addEventListener('resize', resize);
resize();

// Warm the dust for a still frame opened at a given time.
function prewarm() {
  let simT = Math.max(0, state.t - 6);
  while (simT < state.t) {
    const S = timeline.evaluate(simT), Sn = timeline.evaluate(simT + 0.25);
    army.update(simT, S, Sn, simT, 0.1, (x, y, z, k) => dust.emit(x, y, z, k));
    dust.update(0.1);
    simT += 0.1;
  }
}
prewarm();

const clock = new THREE.Clock();
let real = 0;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  real += dt;
  let simDt = 0;
  if (state.playing) {
    simDt = dt * state.speed;
    state.t += simDt;
    if (state.t >= DURATION) { state.t = DURATION; setPlaying(false); }
    state.clock += dt * Math.min(state.speed, 2);
  }
  const S = timeline.evaluate(state.t);
  const Sn = timeline.evaluate(state.t + 0.25);
  army.update(state.t, S, Sn, state.clock, simDt, (x, y, z, k) => dust.emit(x, y, z, k));
  dust.update(state.playing ? dt * Math.min(state.speed, 2) : 0);
  director.update(state.t, S, dt);
  world.update(real, camera);
  ui.update(state.t, S, camera, W, H);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.cannae = { seek, setPlaying, state, director, army, timeline };
document.body.classList.add('ready');
