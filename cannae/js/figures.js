// Low-poly soldiers and horsemen, animated entirely on the GPU.
// Every vertex carries the body part it belongs to and that part's joint, and
// the vertex shader swings legs, arms and spears according to each figure's
// state: 0 idle, 1 march/walk, 2 fight, 3 run/gallop, 4 dead.
import * as THREE from 'three';

const col = (hex) => new THREE.Color(hex);

const SKIN = col('#c99878');
const BRONZE = col('#b98f45');
const IRON = col('#9a9ca2');
const WOOD = col('#6e4b2a');
const LEATHER = col('#4c3524');
const WHITE = col('#ffffff');

function builder() {
  const pos = [], nor = [], clr = [], tint = [], part = [], piv = [];
  function add(g, color, t, p, pivot) {
    const ng = g.index ? g.toNonIndexed() : g;
    const P = ng.attributes.position.array, N = ng.attributes.normal.array;
    for (let i = 0; i < P.length; i += 3) {
      pos.push(P[i], P[i + 1], P[i + 2]);
      nor.push(N[i], N[i + 1], N[i + 2]);
      clr.push(color.r, color.g, color.b);
      tint.push(t);
      part.push(p);
      piv.push(pivot[0], pivot[1], pivot[2]);
    }
  }
  return {
    // tint: 0 fixed colour, 1 multiplied by the soldier's team colour, 2 skin/horse shade
    box(w, h, d, x, y, z, color, t = 0, p = 0, pivot = [0, 0, 0], rx = 0, rz = 0) {
      const g = new THREE.BoxGeometry(w, h, d);
      if (rx) g.rotateX(rx);
      if (rz) g.rotateZ(rz);
      g.translate(x, y, z);
      add(g, color, t, p, pivot);
    },
    geo(g, color, t = 0, p = 0, pivot = [0, 0, 0]) { add(g, color, t, p, pivot); },
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(clr, 3));
      g.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 1));
      g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
      g.setAttribute('aPivot', new THREE.Float32BufferAttribute(piv, 3));
      g.computeBoundingSphere();
      return g;
    },
  };
}

// Infantry, facing +z. Parts: 1/2 legs, 3 weapon arm, 4 shield arm, 5 weapon (held in the hand of arm 3).
function infantryBase(b, legColor) {
  const hipL = [0.1, 0.84, 0], hipR = [-0.1, 0.84, 0];
  b.box(0.15, 0.8, 0.17, 0.1, 0.44, 0, legColor, 0, 1, hipL);
  b.box(0.15, 0.8, 0.17, -0.1, 0.44, 0, legColor, 0, 2, hipR);
  b.box(0.16, 0.08, 0.26, 0.1, 0.04, 0.04, LEATHER, 0, 1, hipL);
  b.box(0.16, 0.08, 0.26, -0.1, 0.04, 0.04, LEATHER, 0, 2, hipR);
  b.box(0.46, 0.3, 0.3, 0, 0.86, 0, col('#d4d4d4'), 1);           // tunic skirt
  b.box(0.42, 0.56, 0.26, 0, 1.16, 0, WHITE, 1);                   // torso
  b.box(0.2, 0.22, 0.21, 0, 1.56, 0, SKIN, 2);                     // head
  const sho = [-0.28, 1.42, 0];
  b.box(0.12, 0.5, 0.13, -0.28, 1.18, 0, col('#e8e8e8'), 1, 3, sho); // weapon arm (sleeve)
  b.box(0.1, 0.12, 0.11, -0.28, 0.9, 0.0, SKIN, 2, 3, sho);         // hand
  const shoL = [0.28, 1.42, 0];
  b.box(0.12, 0.5, 0.13, 0.28, 1.18, 0, col('#e8e8e8'), 1, 4, shoL);
}

export function romanInfantryGeometry() {
  const b = builder();
  infantryBase(b, SKIN);
  b.box(0.22, 0.22, 0.03, 0, 1.25, 0.145, BRONZE);                 // pectoral plate
  b.box(0.25, 0.14, 0.26, 0, 1.7, 0, BRONZE);                      // helmet
  b.box(0.05, 0.2, 0.22, 0, 1.84, -0.01, col('#1c1612'));          // black plume
  const shoL = [0.28, 1.42, 0];
  b.box(0.58, 0.98, 0.07, 0.2, 1.08, 0.24, col('#e6e6e6'), 1, 4, shoL); // tall scutum
  b.box(0.13, 0.13, 0.05, 0.2, 1.08, 0.285, BRONZE, 0, 4, shoL);        // boss
  const hand = [-0.28, 0.9, 0.03];
  b.box(0.05, 0.62, 0.05, -0.28, 1.2, 0.03, IRON, 0, 5, hand);      // short sword, held upright
  b.box(0.14, 0.04, 0.06, -0.28, 0.92, 0.03, BRONZE, 0, 5, hand);
  return b.build();
}

export function carthInfantryGeometry() {
  const b = builder();
  infantryBase(b, col('#4a3d33'));
  b.box(0.23, 0.09, 0.24, 0, 1.69, -0.01, col('#7a5a34'));         // hair / cap
  const shoL = [0.28, 1.42, 0];
  const sh = new THREE.CylinderGeometry(0.33, 0.33, 0.06, 12);
  sh.rotateX(Math.PI / 2);
  sh.scale(1, 1.45, 1);
  sh.translate(0.2, 1.1, 0.24);
  b.geo(sh, col('#f2f2f2'), 1, 4, shoL);                            // oval shield
  b.box(0.12, 0.12, 0.05, 0.2, 1.1, 0.28, BRONZE, 0, 4, shoL);
  const hand = [-0.28, 0.9, 0.03];
  b.box(0.04, 2.1, 0.04, -0.28, 1.25, 0.03, WOOD, 0, 5, hand);      // spear
  b.box(0.07, 0.2, 0.03, -0.28, 2.38, 0.03, IRON, 0, 5, hand);
  return b.build();
}

// Horse and rider, facing +z. Parts: 1-4 legs (FL, FR, BL, BR), 5 rider's weapon arm,
// 6 spear (held in that hand), 7 shield arm, 8 horse's neck and head.
export function cavalryGeometry() {
  const b = builder();
  const HORSE = col('#8a5a36');
  const DARK = col('#2a1d14');
  b.box(0.52, 0.56, 1.45, 0, 1.18, 0, HORSE, 2);                   // barrel
  b.box(0.5, 0.5, 0.3, 0, 1.22, -0.68, HORSE, 2);                  // haunches
  const legs = [[0.16, 0.55, 1], [-0.16, 0.55, 2], [0.16, -0.55, 3], [-0.16, -0.55, 4]];
  for (const [x, z, p] of legs) {
    const pv = [x, 0.92, z];
    b.box(0.14, 0.88, 0.15, x, 0.48, z, HORSE, 2, p, pv);
    b.box(0.15, 0.1, 0.17, x, 0.05, z + 0.01, DARK, 0, p, pv);
  }
  const neck = [0, 1.35, 0.6];
  b.box(0.26, 0.66, 0.32, 0, 1.6, 0.74, HORSE, 2, 8, neck, -0.55);
  b.box(0.22, 0.25, 0.55, 0, 1.86, 1.05, HORSE, 2, 8, neck, 0.35);
  b.box(0.06, 0.55, 0.1, 0, 1.72, 0.62, DARK, 0, 8, neck, -0.55);  // mane
  b.box(0.1, 0.6, 0.12, 0, 1.05, -0.86, DARK, 0, 0, [0, 0, 0], 0.35); // tail
  b.box(0.58, 0.12, 0.62, 0, 1.5, -0.05, col('#dcdcdc'), 1);         // saddle cloth
  // rider
  b.box(0.13, 0.5, 0.15, 0.3, 1.3, 0.1, LEATHER);
  b.box(0.13, 0.5, 0.15, -0.3, 1.3, 0.1, LEATHER);
  b.box(0.14, 0.14, 0.42, 0.21, 1.6, 0.06, col('#e0e0e0'), 1);
  b.box(0.14, 0.14, 0.42, -0.21, 1.6, 0.06, col('#e0e0e0'), 1);
  b.box(0.36, 0.55, 0.24, 0, 1.86, -0.05, WHITE, 1);
  b.box(0.2, 0.22, 0.2, 0, 2.26, -0.05, SKIN, 2);
  b.box(0.23, 0.12, 0.24, 0, 2.39, -0.05, BRONZE);
  const sho = [-0.24, 2.04, -0.05];
  b.box(0.11, 0.48, 0.12, -0.24, 1.82, -0.05, col('#e8e8e8'), 1, 5, sho);
  b.box(0.1, 0.11, 0.11, -0.24, 1.56, -0.03, SKIN, 2, 5, sho);
  const hand = [-0.24, 1.56, -0.03];
  b.box(0.035, 2.3, 0.035, -0.24, 1.86, -0.03, WOOD, 0, 6, hand);
  b.box(0.06, 0.2, 0.03, -0.24, 3.08, -0.03, IRON, 0, 6, hand);
  const shoL = [0.24, 2.04, -0.05];
  b.box(0.11, 0.48, 0.12, 0.24, 1.82, -0.05, col('#e8e8e8'), 1, 7, shoL);
  const sh = new THREE.CylinderGeometry(0.3, 0.3, 0.05, 12);
  sh.rotateZ(Math.PI / 2);
  sh.translate(0.33, 1.84, 0.02);
  b.geo(sh, col('#efefef'), 1, 7, shoL);
  return b.build();
}

const GLSL = /* glsl */`
attribute float aPart;
attribute vec3 aPivot;
attribute float aTint;
attribute vec4 aAnim;   // state, phase, fall progress, variant
attribute vec3 aTeam;
uniform float uTime;
vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
vec3 rotZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }
void figureXform(inout vec3 p, inout vec3 n) {
  float st = aAnim.x;
  float tt = uTime * (0.88 + 0.24 * aAnim.w) + aAnim.y * 6.2831853;
  float fall = aAnim.z;
  float part = aPart;
  float l1 = 0., l2 = 0., l3 = 0., l4 = 0., arm = 0., sh = 0., spear = 0., head = 0., pitch = 0., bob = 0.;
#ifdef CAVALRY
  if (st < 0.5) {
    head = 0.08 * sin(tt * 0.9); arm = -0.12; spear = 0.1;
  } else if (st < 1.5) {
    float w = tt * 4.2; float s = sin(w);
    l1 = 0.35 * s; l4 = 0.35 * s; l2 = -0.35 * s; l3 = -0.35 * s;
    bob = 0.03 * abs(s); head = 0.1 * s; arm = -0.15; spear = 0.15;
  } else if (st < 2.5) {
    float w = tt * 3.1; float th = pow(max(0., sin(w)), 3.);
    l1 = 0.25 * sin(w * 1.7); l2 = -0.2 * sin(w * 1.7 + 1.); l3 = 0.08 * sin(w);
    arm = -0.5 - 1.0 * th; spear = 1.62 - arm; sh = -0.35;
    pitch = -0.05 * max(0., sin(w * 0.5)); head = -0.15 * th;
  } else if (st < 3.5) {
    float w = tt * 8.5;
    l1 = 0.8 * sin(w); l2 = 0.8 * sin(w + 0.6); l3 = 0.7 * sin(w + 2.7); l4 = 0.7 * sin(w + 3.2);
    bob = 0.16 * (0.5 + 0.5 * sin(2. * w)); pitch = 0.06 * sin(w); head = 0.14 * sin(w + 1.);
    arm = -0.35; spear = 1.3 - arm; sh = -0.2;
  }
  float limb = 0.;
  if (part > 0.5) {
    if (part < 1.5) limb = l1; else if (part < 2.5) limb = l2; else if (part < 3.5) limb = l3;
    else if (part < 4.5) limb = l4; else if (part < 6.5) limb = arm; else if (part < 7.5) limb = sh; else limb = head;
  }
  vec3 o = aPivot;
  if (part > 5.5 && part < 6.5) { p = rotX(p - o, spear) + o; n = rotX(n, spear); o = vec3(-0.24, 2.04, -0.05); }
#else
  if (st < 0.5) {
    arm = -0.12 + 0.05 * sin(tt * 1.1); sh = -0.2; pitch = 0.015 * sin(tt * 0.6); spear = 0.05 - arm;
  } else if (st < 1.5) {
    float w = tt * 5.6; float s = sin(w);
    l1 = 0.42 * s; l2 = -0.42 * s; arm = -0.12 + 0.22 * s; sh = -0.25; bob = 0.045 * abs(s); spear = 0.1 - arm;
  } else if (st < 2.5) {
    float w = tt * 3.4; float th = pow(max(0., sin(w)), 3.);
    l1 = -0.32; l2 = 0.22; arm = -0.55 - 0.85 * th; spear = 1.62 - arm;
    sh = -0.55 - 0.12 * sin(w + 1.3); pitch = 0.1 + 0.07 * th;
  } else if (st < 3.5) {
    float w = tt * 9.0; float s = sin(w);
    l1 = 0.85 * s; l2 = -0.85 * s; arm = -0.35 + 0.4 * s; spear = 1.2 - arm; sh = -0.4; pitch = 0.16; bob = 0.09 * abs(s);
  }
  float limb = 0.;
  if (part > 0.5) {
    if (part < 1.5) limb = l1; else if (part < 2.5) limb = l2; else if (part < 3.5) limb = arm;
    else if (part < 4.5) limb = sh; else limb = arm;
  }
  vec3 o = aPivot;
  if (part > 4.5) { p = rotX(p - o, spear) + o; n = rotX(n, spear); o = vec3(-0.28, 1.42, 0.0); }
#endif
  if (limb != 0.) { p = rotX(p - o, limb) + o; n = rotX(n, limb); }
  if (pitch != 0.) { p = rotX(p, pitch); n = rotX(n, pitch); }
  p.y += bob;
  if (fall > 0.) {
#ifdef CAVALRY
    float a = fall * 1.5708; p = rotZ(p, a); n = rotZ(n, a); p.y += fall * 0.26;
#else
    float a = -fall * 1.5708; p = rotX(p, a); n = rotX(n, a); p.y += fall * 0.16;
#endif
  }
}
`;

export function figureMaterials(cavalry) {
  const uniforms = { uTime: { value: 0 } };
  const header = (cavalry ? '#define CAVALRY\n' : '') + GLSL;
  const key = cavalry ? 'cav' : 'inf';

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + header)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ vec3 _p = position; figureXform(_p, objectNormal); }')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 _n = vec3(0., 1., 0.); figureXform(transformed, _n); }')
      .replace('#include <color_vertex>', `#include <color_vertex>
        if (aTint > 0.5 && aTint < 1.5) vColor.rgb *= aTeam;
        if (aTint > 1.5) vColor.rgb *= mix(0.62, 1.22, aAnim.w);`);
  };
  mat.customProgramCacheKey = () => 'fig-' + key;

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + header)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 _n = vec3(0., 1., 0.); figureXform(transformed, _n); }');
  };
  depth.customProgramCacheKey = () => 'figd-' + key;

  return { mat, depth, uniforms };
}
