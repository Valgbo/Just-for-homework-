// Dust kicked up by fighting, marching and galloping, carried north-west by the
// south-easterly wind (the Volturnus) into the Romans' faces.
import * as THREE from 'three';

const MAX = 5000;
const WIND = new THREE.Vector3(-0.55, 0, -1.1);

export class Dust {
  constructor(scene) {
    this.pos = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.age = new Float32Array(MAX).fill(1e9);
    this.life = new Float32Array(MAX).fill(1);
    this.size0 = new Float32Array(MAX);
    this.alpha = new Float32Array(MAX);
    this.size = new Float32Array(MAX);
    this.next = 0;

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uColor: { value: new THREE.Color('#c9b089') },
        uScale: { value: 600 },
      }]),
      vertexShader: /* glsl */`
        attribute float aAlpha;
        attribute float aSize;
        uniform float uScale;
        varying float vA;
        #include <common>
        #include <fog_pars_vertex>
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float dist = -mvPosition.z;
          gl_PointSize = min(aSize * uScale / max(dist, 1.0), 380.0);
          vA = aAlpha * smoothstep(3.0, 18.0, dist);
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor;
        varying float vA;
        #include <common>
        #include <fog_pars_fragment>
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float r = dot(q, q);
          if (r > 1.0) discard;
          float a = vA * pow(1.0 - r, 1.6);
          gl_FragColor = vec4(uColor * (0.92 + 0.12 * (1.0 - gl_PointCoord.y)), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  setScale(heightPx, fovDeg) {
    this.material.uniforms.uScale.value = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  emit(x, y, z, kind) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    const j = i * 3;
    const big = kind === 3 ? 1.25 : 1;
    this.pos[j] = x + (Math.random() - 0.5) * 1.5;
    this.pos[j + 1] = y + 0.4 + Math.random() * 0.6;
    this.pos[j + 2] = z + (Math.random() - 0.5) * 1.5;
    this.vel[j] = (Math.random() - 0.5) * 1.4;
    this.vel[j + 1] = 0.5 + Math.random() * 0.7;
    this.vel[j + 2] = (Math.random() - 0.5) * 1.4;
    this.age[i] = 0;
    this.life[i] = 5 + Math.random() * 5;
    this.size0[i] = (2.2 + Math.random() * 2.2) * big;
  }

  clear() {
    this.age.fill(1e9);
  }

  update(dt) {
    const { pos, vel, age, life, size0, alpha, size } = this;
    for (let i = 0; i < MAX; i++) {
      if (age[i] > life[i]) { alpha[i] = 0; continue; }
      age[i] += dt;
      const j = i * 3;
      const damp = Math.exp(-dt * 0.8);
      vel[j] = vel[j] * damp + WIND.x * (1 - damp);
      vel[j + 1] = vel[j + 1] * damp + 0.15 * (1 - damp);
      vel[j + 2] = vel[j + 2] * damp + WIND.z * (1 - damp);
      pos[j] += vel[j] * dt;
      pos[j + 1] += vel[j + 1] * dt;
      pos[j + 2] += vel[j + 2] * dt;
      const u = age[i] / life[i];
      alpha[i] = 0.24 * Math.min(1, u * 6) * (1 - u) * (1 - u);
      size[i] = size0[i] * (1 + age[i] * 0.7);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
  }
}
