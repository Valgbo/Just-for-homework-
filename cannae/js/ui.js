// Captions, strength counters, timeline bar and the floating unit banners.
import * as THREE from 'three';
import { DURATION, PHASES } from './battle.js';
import { centroid } from './timeline.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export class UI {
  constructor({ units, onSeek, onToggle, onSpeed, onCamera, onBanners }) {
    this.units = units;
    this.phase = -1;
    this.scrub = $('scrub');
    this.scrub.max = DURATION;
    this.scrubbing = false;

    const marks = $('marks');
    marks.innerHTML = PHASES.map((p, i) =>
      `<button class="mark" data-i="${i}" style="left:${(p.t / DURATION) * 100}%" title="${p.title}" aria-label="Jump to phase ${i + 1}: ${p.title}">${i + 1}</button>`).join('');
    marks.addEventListener('click', (e) => {
      const b = e.target.closest('.mark');
      if (b) onSeek(PHASES[+b.dataset.i].t + 0.01, true);
    });

    this.scrub.addEventListener('input', () => { this.scrubbing = true; onSeek(+this.scrub.value, false); });
    this.scrub.addEventListener('change', () => { this.scrubbing = false; });
    $('play').addEventListener('click', onToggle);
    $('speeds').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      for (const x of $('speeds').children) x.setAttribute('aria-pressed', x === b);
      onSpeed(+b.dataset.s);
    });
    $('cam').addEventListener('click', onCamera);
    $('banners').addEventListener('click', onBanners);

    // banners
    const layer = $('labels');
    for (const u of units) {
      const el = document.createElement('div');
      el.className = `lbl ${u.side}`;
      el.innerHTML = '<b></b><span></span>';
      el.querySelector('b').textContent = u.name;
      el.querySelector('span').textContent = u.sub;
      layer.appendChild(el);
      u.label = el;
    }
    this.v = new THREE.Vector3();
  }

  setPlaying(p) {
    $('play').classList.toggle('playing', p);
    $('play').setAttribute('aria-label', p ? 'Pause' : 'Play');
  }

  setCameraMode(mode) {
    $('cam').setAttribute('aria-pressed', mode === 'cine');
  }

  setBanners(on) {
    $('banners').setAttribute('aria-pressed', on);
    $('labels').hidden = !on;
  }

  update(t, S, camera, w, h) {
    let p = 0;
    while (p < PHASES.length - 1 && t >= PHASES[p + 1].t) p++;
    if (p !== this.phase) {
      this.phase = p;
      $('ph-n').textContent = p + 1;
      $('ph-title').textContent = PHASES[p].title;
      $('ph-text').textContent = PHASES[p].text;
      const card = $('caption');
      card.classList.remove('fresh');
      void card.offsetWidth;
      card.classList.add('fresh');
      for (const m of document.querySelectorAll('.mark')) m.classList.toggle('on', +m.dataset.i <= p);
    }

    if (!this.scrubbing) this.scrub.value = t;
    this.scrub.style.setProperty('--p', `${(t / DURATION) * 100}%`);
    $('clock').textContent = `${mmss(t)} / ${mmss(DURATION)}`;

    const tot = { rome: [0, 0], carthage: [0, 0] };
    for (const u of this.units) {
      const s = S[u.id];
      tot[u.side][0] += u.men;
      tot[u.side][1] += s.men;
    }
    for (const side of ['rome', 'carthage']) {
      const [all, alive] = tot[side];
      const dead = Math.round((all - alive) / 100) * 100;
      $(`${side}-alive`).textContent = fmt(all - dead);
      $(`${side}-dead`).textContent = fmt(dead);
      $(`${side}-bar`).style.width = `${((all - dead) / all) * 100}%`;
    }

    if ($('labels').hidden) return;
    for (const u of this.units) {
      const s = S[u.id];
      const el = u.label;
      if (s.hidden || s.aliveCount < 1) { el.style.opacity = 0; continue; }
      const [x, z] = centroid(s);
      this.v.set(x, u.cav ? 9 : 7, z).project(camera);
      if (this.v.z > 1 || Math.abs(this.v.x) > 1.1 || Math.abs(this.v.y) > 1.1) { el.style.opacity = 0; continue; }
      const dist = camera.position.distanceTo(this.v.set(x, 0, z));
      el.style.opacity = dist > 900 ? 0 : 1;
      this.v.set(x, u.cav ? 9 : 7, z).project(camera);
      el.style.transform = `translate(${((this.v.x + 1) / 2) * w}px, ${((1 - this.v.y) / 2) * h}px) translate(-50%, -100%)`;
    }
  }
}
