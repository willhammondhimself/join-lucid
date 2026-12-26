// Beta, a long and bendy climber with short plush fur, drawn live.
// Every hair is a thin curved strip placed on one of 14 soft parts (a
// head, limbs, hands, fingers, a torso) that bend in the shader.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const BODY = V(1.14, 1.2, 1.0);
const PARTS = 14;

// Sizes are in the climber's own space, measured from the middle of the body.
// `area` shares the hairs out by part. `fur` is hair length on body, limbs, hands, fingers.
// `roots` lightens the dark roots, because short fur shows more of them.
const BODY_PLAN = {
  head: 1.13, face: .63, pear: .05, crown: 1, thick: .74, fur: [.07, .045, .045, .03], roots: .5,
  area: [4.4, 2, 2, 1.6, 1.6, .8, .8, .2, .2, .2, .2, .2, .2, 2.6],
  shoulder: [.2, .3, 0], arm: [2.25, .55, .15, .125], hip: [.17, -.68, 0], leg: [1.5, .55, .175, .15], knee: [.9, .55],
  hand: [.215, .19, .19], finger: [.085, .07, .135], lid: -.95,
};

// Part 0, 5, 6 are ellipsoids. The rest are limbs along a quadratic curve.
const PART_GLSL = `
uniform mat4 uPart[${PARTS}]; uniform float uPear;
attribute vec3 aRest; attribute float aPart;
void partAt(out vec3 p, out vec3 n){
  mat4 m = uPart[int(aPart + .5)];
  if (aPart < .5 || (aPart > 4.5 && aPart < 6.5)) {
    vec3 d = aRest;
    if (aPart < .5) d.xz *= 1. - uPear * d.y;
    vec3 s = vec3(dot(m[0].xyz,m[0].xyz), dot(m[1].xyz,m[1].xyz), dot(m[2].xyz,m[2].xyz));
    p = (m * vec4(d, 1.)).xyz;
    n = normalize(mat3(m) * (d / s));
  } else {
    float t = aRest.x, k = clamp((t - .78) / .22, 0., 1.);
    vec3 a = m[0].xyz, b = m[1].xyz, c = m[2].xyz;
    vec3 T = normalize(mix(b - a, c - b, t) + vec3(1e-4));
    vec3 ref = m[3].z > .5 ? vec3(.1,.98,.15) : vec3(.13,.2,.97);
    vec3 N = normalize(cross(T, ref)), B = cross(N, T);
    float r = mix(m[3].x, m[3].y, t) * sqrt(max(1. - k * k, 0.));
    vec3 o = N * cos(aRest.y) + B * sin(aRest.y);
    p = mix(mix(a, b, t), mix(b, c, t), t) + o * r;
    n = normalize(o + T * k * 1.6);
  }
}`;

const inject = (id, mat, vertexHead, normalCode, positionCode, fragment, uniforms) => {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + PART_GLSL + vertexHead)
      .replace('#include <beginnormal_vertex>', normalCode)
      .replace('#include <begin_vertex>', positionCode);
    if (fragment) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vH; varying float vR; varying float vTone;\nuniform vec3 uRoot, uMid, uTip;')
        .replace('#include <color_fragment>', fragment);
    }
  };
  // three.js reuses a program when this function reads the same, so name each kind.
  // Both climbers share the three programs, which halves the wait on a phone.
  mat.customProgramCacheKey = () => id;
  return mat;
};

function mouthHit(d) {
  // No hair grows inside the smile. Same curve as mouthMesh.
  const u = d.x * BODY.x / .45, y = d.y * BODY.y + .1 - .1 * u * u;
  return d.z > 0 && Math.abs(u) < .96 && y < .03 && y > .02 - .34 * Math.sqrt(1 - Math.pow(Math.abs(u), 2.3));
}

function restPoints(count, rand, area) {
  const sum = area.reduce((a, b) => a + b);
  const rest = [], part = [];
  for (let i = 0; i < PARTS; i++) {
    const n = Math.round(count * area[i] / sum);
    for (let j = 0; j < n; j++) {
      if (i === 0 || i === 5 || i === 6) {
        const y = 1 - 2 * (j + .5) / n, a = j * 2.399963 + rand() * .5, r = Math.sqrt(1 - y * y);
        const d = V(Math.cos(a) * r, y, Math.sin(a) * r);
        if (i === 0 && mouthHit(d)) continue;
        rest.push(d.x, d.y, d.z);
      } else rest.push(Math.pow((j + rand()) / n, .95), rand() * 6.2832, 0);
      part.push(i);
    }
  }
  // Shuffle, so a slow device can draw only the first half and stay evenly furry.
  for (let i = part.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [part[i], part[j]] = [part[j], part[i]];
    for (let k = 0; k < 3; k++) [rest[i * 3 + k], rest[j * 3 + k]] = [rest[j * 3 + k], rest[i * 3 + k]];
  }
  return { rest: new Float32Array(rest), part: new Float32Array(part) };
}

function skinGeometry(area) {
  const rest = [], part = [], idx = [];
  for (let i = 0; i < PARTS; i++) {
    if (!area[i]) continue;
    const round = i === 0 || i === 5 || i === 6, U = i === 0 ? 48 : 20, W = i === 0 ? 32 : 16, base = part.length;
    for (let v = 0; v <= W; v++) for (let u = 0; u <= U; u++) {
      const a = u / U * 6.283185, t = v / W;
      if (round) { const p = t * Math.PI; rest.push(Math.cos(a) * Math.sin(p), Math.cos(p), Math.sin(a) * Math.sin(p)); }
      else rest.push(t, a, 0);
      part.push(i);
      if (u < U && v < W) { const q = base + v * (U + 1) + u; idx.push(q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(rest, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(rest, 3));
  g.setAttribute('aRest', new THREE.Float32BufferAttribute(rest, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  return g;
}

function strandGeometry(count, rand, area) {
  const { rest, part } = restPoints(count, rand, area), n = part.length, S = 4;
  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
  for (let i = 0; i <= S; i++) pos.push(-1, i / S, 0, 1, i / S, 0);
  for (let i = 0; i < S; i++) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const r = new Float32Array(n * 4);
  for (let i = 0; i < r.length; i++) r[i] = rand();
  g.setAttribute('aRest', new THREE.InstancedBufferAttribute(rest, 3));
  g.setAttribute('aPart', new THREE.InstancedBufferAttribute(part, 1));
  g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(r, 4));
  g.instanceCount = n;
  return g;
}

function eyeTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#fffdf8'; x.fillRect(0, 0, 1024, 512);
  const X = 256, Y = 256;                       // faces +z on a three.js sphere turned a quarter
  let g = x.createRadialGradient(X, Y, 20, X, Y, 98);
  g.addColorStop(0, '#3a1a08'); g.addColorStop(.45, '#7a3c12'); g.addColorStop(.85, '#c47a2c'); g.addColorStop(1, '#4a230c');
  x.fillStyle = g; x.beginPath(); x.ellipse(X, Y, 92, 92, 0, 0, 7); x.fill();
  x.globalAlpha = .28;
  for (let i = 0; i < 120; i++) {
    const a = i / 120 * 6.283; x.strokeStyle = i % 3 ? '#ffd28a' : '#2a1205'; x.lineWidth = 1.6;
    x.beginPath(); x.moveTo(X + Math.cos(a) * 56, Y + Math.sin(a) * 56); x.lineTo(X + Math.cos(a) * 88, Y + Math.sin(a) * 88); x.stroke();
  }
  x.globalAlpha = 1; x.fillStyle = '#0a0503'; x.beginPath(); x.arc(X, Y, 58, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function mouthMesh() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 384;
  const x = c.getContext('2d');
  let g = x.createLinearGradient(0, 0, 0, 384);
  g.addColorStop(0, '#2a0508'); g.addColorStop(.5, '#5c0f16'); g.addColorStop(1, '#7c1a20');
  x.fillStyle = g; x.fillRect(0, 0, 512, 384);
  g = x.createRadialGradient(256, 330, 20, 256, 350, 170);
  g.addColorStop(0, '#ff9a96'); g.addColorStop(.7, '#e8636a'); g.addColorStop(1, '#b53a46');
  x.fillStyle = g; x.beginPath(); x.ellipse(256, 372, 158, 128, 0, 0, 7); x.fill();
  x.strokeStyle = 'rgba(140,30,45,.5)'; x.lineWidth = 6; x.beginPath(); x.moveTo(256, 262); x.lineTo(256, 350); x.stroke();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  // A grid shaped into a smile and laid on the body's curve.
  const g3 = new THREE.PlaneGeometry(1, 1, 40, 16), p = g3.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) + .5;              // u -1..1, v 0..1
    const top = .02 + .1 * u * u, low = -.34 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 2.3))) + .1 * u * u;
    const X = u * .45, Y = -.1 + low + (top - low) * v;
    const dy = Y / BODY.y, dx = X / BODY.x, z = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)) * BODY.z;
    p.setXYZ(i, X, Y, z * (1 - .1 * dy) + .1 - .05 * (1 - Math.abs(2 * v - 1)));
  }
  g3.computeVertexNormals();
  return new THREE.Mesh(g3, new THREE.MeshPhysicalMaterial({ map, roughness: .4, clearcoat: .6, clearcoatRoughness: .25, side: THREE.DoubleSide }));
}

function beanie(color) {
  const g = new THREE.Group(), knit = document.createElement('canvas'); knit.width = 256; knit.height = 64;
  const x = knit.getContext('2d'), im = x.createImageData(256, 64);
  for (let j = 0; j < 64; j++) for (let i = 0; i < 256; i++) {
    const u = (i % 16) / 16, w = Math.abs(u - .5) * 2, v = ((j + w * 9) % 12) / 12;
    const h = 255 * Math.sin(u * Math.PI) ** .6 * (.55 + .45 * Math.sin(v * Math.PI));
    im.data.set([h, h, h, 255], (j * 256 + i) * 4);
  }
  x.putImageData(im, 0, 0);
  const tex = (a, b) => { const t = new THREE.CanvasTexture(knit); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(a, b); t.anisotropy = 8; return t; };
  const wool = (a, b, c) => new THREE.MeshStandardMaterial({ color: c, roughness: .95, bumpMap: tex(a, b), bumpScale: 2.2 });
  const dome = [];
  for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI / 2; dome.push(new THREE.Vector2(Math.cos(a) * .76 + .0001, Math.sin(a) * .62)); }
  const top = new THREE.Mesh(new THREE.LatheGeometry(dome, 72), wool(4, 4, color));
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(.755, .125, 20, 96), wool(6, 1, color));
  cuff.rotation.x = Math.PI / 2; cuff.scale.z = 1.45; cuff.position.y = .03;
  g.add(top, cuff);
  g.traverse(m => { m.castShadow = m.receiveShadow = true; });
  g.scale.setScalar(1.16); g.position.set(.05, .9, -.02); g.rotation.set(-.12, 0, -.1);
  return g;
}

function headband(color) {
  const g = beanie(color); g.remove(g.children[0]);
  g.scale.set(1.2, 1.05, 1.13); g.position.set(0, .76, -.04); g.rotation.set(-.2, 0, -.05);
  return g;
}

function chalkBag() {
  const g = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ color: '#ffc93c', roughness: .85 }), web = new THREE.MeshStandardMaterial({ color: '#0b1a33', roughness: .8 });
  const belt = new THREE.Mesh(new THREE.TorusGeometry(.405, .035, 10, 60), web); belt.rotation.x = Math.PI / 2; belt.scale.z = 1.7;
  const bag = new THREE.Mesh(new THREE.CylinderGeometry(.185, .15, .36, 36), cloth), lip = new THREE.Mesh(new THREE.TorusGeometry(.17, .045, 12, 40), new THREE.MeshStandardMaterial({ color: '#fff3dc', roughness: 1 }));
  const chalk = new THREE.Mesh(new THREE.SphereGeometry(.155, 24, 12, 0, 6.2832, 0, 1.4), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1 }));
  bag.position.set(.5, -.17, .16); lip.position.set(.5, .02, .16); lip.rotation.x = Math.PI / 2; chalk.position.set(.5, -.03, .16); chalk.scale.y = .5;
  g.add(belt, bag, lip, chalk); g.position.y = -.42; g.rotation.z = -.05;
  g.traverse(m => { m.castShadow = m.receiveShadow = true; });
  return g;
}

function shoe() {
  const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const low = y < -.12; x *= .27 * (1 + .14 * z); z *= .43; y = Math.max(y, -.62) * .27;
    if (y > 0) y *= z > .05 ? .82 : 1.12;
    p.setXYZ(i, x, y, z + .13);
    col.push(...(low ? [.012, .014, .02] : [.012, .13, .22]));
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .55, clearcoat: .25, clearcoatRoughness: .4 }));
  const strap = new THREE.Mesh(new THREE.TorusGeometry(.235, .035, 10, 40, Math.PI), new THREE.MeshStandardMaterial({ color: '#ffc93c', roughness: .6 }));
  strap.position.set(0, -.01, .2); strap.scale.set(1.07, .98, 1.6);
  const o = new THREE.Group(); o.add(m, strap);
  o.traverse(q => { q.castShadow = q.receiveShadow = true; });
  return o;
}

export class Creature {
  constructor(scene, { hairs = 70000, root = '#7a1402', mid = '#f0481a', tip = '#ff9a55', hat = '#fff3dc', seed = 7 } = {}) {
    let s = seed; const rand = () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
    const B = BODY_PLAN;
    root = new THREE.Color(root).lerp(new THREE.Color(mid), B.roots);
    this.group = new THREE.Group(); scene.add(this.group);
    this.head = new THREE.Group(); this.head.position.y = B.head; this.head.scale.setScalar(B.face); this.group.add(this.head);
    const U = this.uniforms = {
      uPart: { value: Array.from({ length: PARTS }, () => new THREE.Matrix4()) },
      uRoot: { value: new THREE.Color(root) }, uMid: { value: new THREE.Color(mid) }, uTip: { value: new THREE.Color(tip) },
      uTime: { value: 0 }, uLag: { value: V() },
      uThick: { value: Math.sqrt(70000 / hairs) * B.thick }, uPear: { value: B.pear }, uCrown: { value: B.crown }, uFur: { value: new THREE.Vector4(...B.fur) },
    };
    const deform = ['', 'vec3 pP; vec3 pN; partAt(pP, pN); vec3 objectNormal = pN;', 'vec3 transformed = pP;'];
    const skin = new THREE.Mesh(skinGeometry(B.area), inject('skin', new THREE.MeshStandardMaterial({ color: new THREE.Color(root).lerp(new THREE.Color(mid), .35), roughness: 1, side: THREE.DoubleSide }), ...deform, null, U));
    skin.customDepthMaterial = inject('shadow', new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), '', '', 'vec3 pP; vec3 pN; partAt(pP, pN); vec3 transformed = pP + pN * .07;', null, U);
    skin.castShadow = true; skin.receiveShadow = true; skin.frustumCulled = false;

    const fur = new THREE.Mesh(strandGeometry(hairs, rand, B.area), inject('fur',
      new THREE.MeshStandardMaterial({ roughness: .62, side: THREE.DoubleSide }), `
      attribute vec4 aRnd; varying float vH; varying float vR; varying float vTone;
      uniform float uTime, uThick, uCrown; uniform vec3 uLag; uniform vec4 uFur;`, `
      vec3 pP; vec3 pN; partAt(pP, pN);
      bool small = aPart > 6.5 && aPart < 12.5; bool body = aPart < .5;
      float len = (body ? uFur.x : small ? uFur.w : aPart > 4.5 && aPart < 6.5 ? uFur.z : uFur.y) * (.55 + .75 * aRnd.x);
      if (body) len *= mix(1., .42, smoothstep(.35, 1., aRest.z) * smoothstep(-.75, -.2, aRest.y)) * mix((1. - smoothstep(.6, .76, aRest.y)) * smoothstep(1.02, .7, aRest.y), 1. + 4.2 * smoothstep(.72, .98, aRest.y), uCrown);
      vec3 clump = sin(aRest * vec3(17., 19., 23.) + aRest.yzx * 11. + aPart) * .5;
      vec3 rnd = aRnd.yzw * 2. - 1.;
      vec3 down = vec3(0., -.75, .0) + clump * .75 + rnd * .5 + uLag * 1.6 + .05 * sin(uTime * 1.7 + pP.xyz * 2.4);
      down = mix(down, vec3(.15, 0., .1) + clump * .5 + rnd * .3 + uLag, body ? uCrown * smoothstep(.7, .9, aRest.y) : 0.);
      vec3 comb = down - pN * dot(down, pN);
      float h = position.y;
      vec3 sp = pP + pN * len * h * (1. - .22 * h) + comb * len * (h * .25 + h * h * .75);
      vec3 st = normalize(pN * (1. - .44 * h) + comb * (.25 + 1.5 * h));
      vec3 sideV = normalize(cross(st, cameraPosition - sp));
      float wide = (small ? .006 : .0088) * uThick * (1. - .86 * h * h);
      vec3 objectNormal = normalize(pN + st * .35 + sideV * position.x * .45 + rnd * .12);
      vH = h; vR = aRnd.x; vTone = clump.x + clump.y;`,
      'vec3 transformed = sp + sideV * position.x * wide;', `
      vec3 furC = mix(uRoot, uMid, smoothstep(0., .55, vH));
      furC = mix(furC, uTip, smoothstep(.5, 1., vH) * (.45 + .5 * vR));
      furC *= .9 + .16 * vR + .08 * vTone;
      diffuseColor.rgb = furC * mix(.42, 1., smoothstep(0., .6, vH));`, U));
    fur.receiveShadow = true; fur.frustumCulled = false;
    this.meshes = new THREE.Group(); this.meshes.add(skin, fur); scene.add(this.meshes);
    this.fur = fur;

    const white = new THREE.MeshPhysicalMaterial({ map: eyeTexture(), roughness: .18, clearcoat: 1, clearcoatRoughness: .02 });
    const lidMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(root).lerp(new THREE.Color(mid), .72), roughness: .95, side: THREE.DoubleSide });
    this.eyes = [-1, 1].map(k => {
      const e = new THREE.Group(), ball = new THREE.Mesh(new THREE.SphereGeometry(.335, 48, 32), white);
      const turn = new THREE.Group(); ball.rotation.y = 0; turn.add(ball); ball.rotation.y = 0;
      const lid = new THREE.Mesh(new THREE.SphereGeometry(.352, 40, 20, 0, 6.2832, 0, Math.PI / 2), lidMat);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(.05, 20, 14), new THREE.MeshBasicMaterial({ color: '#fff', toneMapped: false }));
      glint.position.set(-.1, .11, .305); glint.scale.set(1, 1.15, .35); glint.rotation.y = -.3;
      e.add(turn, lid, glint); e.position.set(k * .36, .38, .84);
      ball.castShadow = ball.receiveShadow = lid.castShadow = true;
      this.head.add(e);
      return { turn, lid, k };
    });
    this.mouth = mouthMesh(); this.head.add(this.mouth);
    const tooth = new THREE.MeshPhysicalMaterial({ color: '#fffaf0', roughness: .25, clearcoat: .8 });
    this.head.add(headband(hat));
    this.group.add(chalkBag());
    this.shoes = [shoe(), shoe()]; this.shoes.forEach(o => scene.add(o));
    this.last = V(); this.lag = V(); this.blink = 2;
    this.show(true);
  }

  thin() { const g = this.fur.geometry; g.instanceCount = Math.floor(g.instanceCount * .55); this.uniforms.uThick.value *= 1.32; }

  show(on) { this.group.visible = this.meshes.visible = on; this.shoes.forEach(o => { o.visible = on; }); }

  // The fur parts and the face share one pose.
  // pose: body [x,y,z,pitch,yaw,roll], hands [{p,y,z}], feet [[x,y,z,pitch]], look Vector3
  pose(o, time, dt) {
    const g = this.group, M = this.uniforms.uPart.value, B = BODY_PLAN, at3 = (k, p) => V(k * p[0], p[1], p[2]).applyMatrix4(g.matrixWorld);
    g.position.set(o.body[0], o.body[1], o.body[2]); g.rotation.set(o.body[3], o.body[4], o.body[5], 'YXZ');
    g.updateMatrixWorld();
    M[0].copy(this.head.matrixWorld).scale(BODY);
    if (dt > 0) {
      const v = g.position.clone().sub(this.last).divideScalar(Math.max(dt, .008)).clampLength(0, 5).multiplyScalar(-.11);
      this.lag.lerp(v, 1 - Math.exp(-dt * 7));
    }
    this.last.copy(g.position); this.uniforms.uLag.value.copy(this.lag); this.uniforms.uTime.value = time;

    const limb = (i, a, b, c, r0, r1, sel = 0) => M[i].set(a.x, b.x, c.x, r0, a.y, b.y, c.y, r1, a.z, b.z, c.z, sel, 0, 0, 0, 0);
    [0, 1].forEach(i => {
      const k = i ? 1 : -1, H = o.hands[i];
      const y = H.y.clone().normalize(), z = H.z.clone().addScaledVector(y, -H.z.dot(y)).normalize(), x = y.clone().cross(z);
      const from = at3(k, B.shoulder), to = H.p.clone();
      const L = B.arm[0], d = Math.min(from.distanceTo(to), L * .999), bend = Math.sqrt(L * L - d * d) * B.arm[1];
      const pole = V(k * .75, -.75, .15).applyQuaternion(g.quaternion).normalize();
      limb(1 + i, from, from.clone().lerp(to, .5).addScaledVector(pole, bend), to, B.arm[2], B.arm[3]);
      M[5 + i].makeBasis(x.clone().multiplyScalar(B.hand[0]), y.clone().multiplyScalar(B.hand[1]), z.clone().multiplyScalar(B.hand[2])).setPosition(to);
      for (let f = 0; f < 3; f++) {
        const at = (a, b, c) => to.clone().addScaledVector(x, a).addScaledVector(y, b).addScaledVector(z, c), s = (f - 1) * B.finger[2];
        limb(7 + i * 3 + f, at(s * .8, .02, .02), at(s, .37, .02), at(s, .3, .33), B.finger[0], B.finger[1], Math.abs(y.z) > .6 || Math.abs(z.z) > .6 ? 1 : 0);
      }
      const F = o.feet[i], hip = at3(k, B.hip), ankle = V(F[0], F[1] + .1, F[2] - .05);
      const ll = B.leg[0], dd = Math.min(hip.distanceTo(ankle), ll), kb = Math.sqrt(ll * ll - dd * dd) * B.leg[1];
      limb(3 + i, hip, hip.clone().lerp(ankle, .5).add(V(k * kb * B.knee[0], 0, kb * B.knee[1])), ankle, B.leg[2], B.leg[3]);
      const S = this.shoes[i]; S.position.set(F[0], F[1], F[2]); S.rotation.set(F[3] || 0, k * (F[4] ?? .25), 0, 'YXZ');
    });

    if (B.area[13]) limb(13, at3(1, [0, .62, 0]), at3(1, [0, 0, .06]), at3(1, [0, -.92, 0]), .235, .345);

    // Eyes follow a point in the world. Lids blink, and lift when surprised.
    if ((this.blink -= dt) < -.16) this.blink = 2.2 + 2.6 * Math.abs(Math.sin(time * 3.7));
    const shut = this.blink < 0 ? Math.sin(Math.min(1, -this.blink / .16) * Math.PI) : 0;
    const to = this.head.worldToLocal(o.look.clone());
    this.eyes.forEach(e => {
      const dx = to.x - e.k * .36, dy = to.y - .38, dz = Math.max(to.z - .84, 1.2);
      e.turn.rotation.set(THREE.MathUtils.clamp(-Math.atan2(dy, dz), -.5, .5), THREE.MathUtils.clamp(Math.atan2(dx, dz), -.6, .6), 0, 'YXZ');
      e.lid.rotation.set(B.lid + (o.wide || 0) * -.35 + shut * 1.7, 0, e.k * -.1);
    });
    const open = 1 - .55 * (o.wide ? 0 : o.calm || 0);
    this.mouth.scale.y = open; this.mouth.position.y = -.12 * (1 - open);
  }
}
