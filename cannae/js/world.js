// The setting: a dry golden plain in Apulia, the river Aufidus along the west,
// low hills and far mountains, a low morning sun from the east-north-east.
import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(0.89, 0.3, -0.33).normalize();
const HORIZON = new THREE.Color('#e9d2ad');
const ZENITH = new THREE.Color('#6f9fd0');
const SUN_COL = new THREE.Color('#ffd9a8');

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function hash(i, j) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < 4; i++) { s += amp * vnoise(x * f, z * f); f *= 2.03; amp *= 0.5; }
  return s / 0.9375;
}

export function riverX(z) {
  return -186 + 14 * Math.sin(z * 0.009) + 6 * Math.sin(z * 0.023 + 1);
}

// Ground height. Flat (exactly 0) across the battlefield, except the river channel.
export function heightAt(x, z) {
  const r = Math.hypot(x * 0.85, z);
  const d = Math.abs(x - riverX(z));
  const valley = smooth(25, 140, d);
  let h = 0;
  if (r > 270) {
    h = smooth(300, 760, r) * (14 + 70 * fbm(x * 0.0035 + 7, z * 0.0035 - 3)) * valley;
    h += smooth(270, 520, r) * (fbm(x * 0.03, z * 0.03) - 0.5) * 5 * valley;
    // distant mountains
    const ridge = 1 - Math.abs(fbm(x * 0.0022 - 11, z * 0.0022 + 5) * 2 - 1);
    h += smooth(950, 1400, r) * (60 + 260 * ridge * ridge) * smooth(60, 300, d);
  }
  h -= 2.6 * (1 - smooth(5, 17, d));
  return h;
}

function groundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  let s = 1234567;
  const rnd = () => ((s = Math.imul(s, 16807) % 2147483647) & 0x7fffffff) / 2147483647;
  for (let i = 0; i < 256 * 256; i++) {
    const v = 200 + rnd() * 55;
    img.data[i * 4] = v; img.data[i * 4 + 1] = v * 0.97; img.data[i * 4 + 2] = v * 0.9; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // straw streaks and dry tufts
  for (let i = 0; i < 900; i++) {
    const x = rnd() * 256, y = rnd() * 256, l = 2 + rnd() * 6, a = rnd() * Math.PI;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(255,245,210,0.35)' : 'rgba(120,95,55,0.25)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function terrain(renderer) {
  const SIZE = 3000, SEG = 400;
  const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  g.rotateX(-Math.PI / 2);
  const P = g.attributes.position.array;
  const colors = new Float32Array(P.length);
  const gold = new THREE.Color('#bca364'), straw = new THREE.Color('#d3c290'), earth = new THREE.Color('#968051');
  const green = new THREE.Color('#78864a'), olive = new THREE.Color('#8e8a57'), stone = new THREE.Color('#a59b85');
  const c = new THREE.Color(), tmp = new THREE.Color();
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], z = P[i + 2];
    const h = heightAt(x, z);
    P[i + 1] = h;
    const n1 = fbm(x * 0.012, z * 0.012), n2 = fbm(x * 0.05 + 3, z * 0.05 - 9);
    c.copy(gold).lerp(straw, smooth(0.45, 0.75, n1)).lerp(earth, smooth(0.55, 0.85, n2) * 0.6);
    const d = Math.abs(x - riverX(z));
    c.lerp(green, (1 - smooth(10, 55, d)) * 0.85);
    if (h > 4) c.lerp(tmp.copy(olive).lerp(stone, smooth(40, 80, h)), smooth(4, 30, h));
    if (d < 8) c.lerp(stone, 0.5);
    colors[i] = c.r; colors[i + 1] = c.g; colors[i + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const tex = groundTexture();
  tex.repeat.set(SIZE / 6, SIZE / 6);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}

function sky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uHorizon: { value: HORIZON }, uZenith: { value: ZENITH }, uSun: { value: SUN_DIR }, uSunCol: { value: SUN_COL } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uHorizon, uZenith, uSun, uSunCol;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 0.75, h), 0.65));
        float sd = max(dot(d, uSun), 0.0);
        col += uSunCol * (pow(sd, 900.0) * 6.0 + pow(sd, 14.0) * 0.35 + pow(sd, 3.0) * 0.12);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(3500, 32, 16), m);
  mesh.renderOrder = -1;
  return mesh;
}

function river() {
  const L = 2600, segs = 260, half = 17;
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const z = -L / 2 + (i / segs) * L;
    const x = riverX(z);
    pos.push(x - half, -0.7, z, x + half, -0.7, z);
    if (i < segs) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 },
      uSun: { value: SUN_DIR },
      uSunCol: { value: SUN_COL },
      uDeep: { value: new THREE.Color('#3f5b5a') },
      uSky: { value: new THREE.Color('#a9c4d8') },
    }]),
    vertexShader: /* glsl */`
      varying vec3 vW;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uSun, uSunCol, uDeep, uSky;
      varying vec3 vW;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        vec2 p = vW.xz;
        vec2 g = vec2(0.0);
        vec2 k1 = vec2(0.31, 0.12), k2 = vec2(-0.18, 0.43), k3 = vec2(0.27, 0.93);
        g += 0.05 * k1 * cos(dot(k1, p) * 1.0 + uTime * 0.9);
        g += 0.04 * k2 * cos(dot(k2, p) * 1.0 - uTime * 1.3);
        g += 0.02 * k3 * cos(dot(k3, p) * 1.0 - uTime * 2.1);
        g *= 2.5;
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
        vec3 col = mix(uDeep, uSky, 0.2 + 0.75 * fres);
        vec3 R = reflect(-V, n);
        float sd = max(dot(R, uSun), 0.0);
        col += uSunCol * (pow(sd, 220.0) * 3.0 + pow(sd, 24.0) * 0.15);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  return new THREE.Mesh(g, m);
}

function rnd(seed) {
  let s = seed;
  return () => ((s = Math.imul(s, 16807) % 2147483647) & 0x7fffffff) / 2147483647;
}

// Umbrella pines, cypresses and scrub, kept off the battlefield.
function vegetation(scene) {
  const r = rnd(4242);
  const dummy = new THREE.Object3D();
  const inField = (x, z) => Math.abs(x) < 240 && z > -215 && z < 140;
  const onPath = (x, z) => (Math.abs(x + 135) < 35 && z < -150) || (x > 100 && x < 470 && z < -30 && z > -150);

  const pines = [], cypresses = [], shrubs = [];
  for (let i = 0; i < 6000 && pines.length + cypresses.length < 520; i++) {
    const x = (r() - 0.5) * 2600, z = (r() - 0.5) * 2600;
    if (inField(x, z) || onPath(x, z)) continue;
    const d = Math.abs(x - riverX(z));
    if (d < 18) continue;
    const bank = d < 60;
    const dens = fbm(x * 0.006 + 40, z * 0.006);
    if (!bank && (Math.hypot(x, z) < 330 || dens < 0.55)) continue;
    (r() < 0.65 ? pines : cypresses).push([x, heightAt(x, z), z, 0.75 + r() * 0.6, r() * 6.28]);
  }
  for (let i = 0; i < 9000 && shrubs.length < 1400; i++) {
    const x = (r() - 0.5) * 1800, z = (r() - 0.5) * 1800;
    if (inField(x, z) || onPath(x, z) || Math.abs(x - riverX(z)) < 16) continue;
    shrubs.push([x, heightAt(x, z), z, 0.6 + r() * 1.2, r() * 6.28]);
  }

  const trunkMat = new THREE.MeshLambertMaterial({ color: '#5b4330' });
  const leafMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
  const make = (geo, mat, list, place, colorOf) => {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    const c = new THREE.Color();
    list.forEach((it, i) => {
      place(it);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (colorOf) mesh.setColorAt(i, colorOf(c, i));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  const leafColor = (base) => (c, i) => c.set(base).offsetHSL(((i * 37) % 11) / 300, 0, ((i * 53) % 13) / 140 - 0.04);

  const trunk = new THREE.CylinderGeometry(0.35, 0.55, 5.2, 6).translate(0, 2.6, 0);
  make(trunk, trunkMat, pines, ([x, y, z, s, a]) => { dummy.position.set(x, y, z); dummy.scale.setScalar(s); dummy.rotation.set(0, a, 0); });
  const crown = new THREE.SphereGeometry(1, 8, 5).scale(4.2, 1.5, 4.2).translate(0, 5.8, 0);
  make(crown, leafMat, pines, ([x, y, z, s, a]) => { dummy.position.set(x, y, z); dummy.scale.setScalar(s); dummy.rotation.set(0, a, 0); }, leafColor('#4f5a2c'));
  const cyp = new THREE.CylinderGeometry(0.05, 1.3, 9, 7).translate(0, 5, 0);
  make(cyp, leafMat, cypresses, ([x, y, z, s, a]) => { dummy.position.set(x, y, z); dummy.scale.set(s, s * 1.1, s); dummy.rotation.set(0, a, 0); }, leafColor('#34401f'));
  const bush = new THREE.IcosahedronGeometry(1, 0).scale(1.2, 0.7, 1.2).translate(0, 0.35, 0);
  make(bush, leafMat, shrubs, ([x, y, z, s, a]) => { dummy.position.set(x, y, z); dummy.scale.setScalar(s); dummy.rotation.set(0, a, 0); }, leafColor('#6d6d3a'));
}

export function buildWorld(scene, renderer) {
  scene.background = HORIZON.clone();
  scene.fog = new THREE.FogExp2(HORIZON.clone(), 0.0005);

  const skyMesh = sky();
  scene.add(skyMesh);

  const hemi = new THREE.HemisphereLight('#bcd3ee', '#8c6a40', 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(SUN_COL, 3.1);
  sun.position.copy(SUN_DIR).multiplyScalar(600);
  sun.castShadow = true;
  const sh = sun.shadow;
  const size = renderer.capabilities.maxTextureSize >= 8192 ? 4096 : 2048;
  sh.mapSize.set(size, size);
  Object.assign(sh.camera, { left: -260, right: 260, top: 110, bottom: -110, near: 200, far: 1100 });
  sh.camera.updateProjectionMatrix();
  sh.bias = -0.0004;
  sh.normalBias = 0.35;
  scene.add(sun, sun.target);

  scene.add(terrain(renderer));
  const water = river();
  scene.add(water);
  vegetation(scene);

  return {
    heightAt,
    fogColor: HORIZON,
    update(time, camera) {
      water.material.uniforms.uTime.value = time;
      skyMesh.position.copy(camera.position);
    },
  };
}
