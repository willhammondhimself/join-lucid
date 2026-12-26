// One continuous 3D scene. Each section of the page is a pose; scrolling plays
// inside a pose while its words are pinned, then blends to the next one.
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { Creature } from './creature.js';
import { phone, wall, holdAt, Screens, WALL_Z, WALL_H, STEP, PHONE } from './props.js';

const $ = s => document.querySelector(s), V = (x, y, z) => new THREE.Vector3(x, y, z);
const { clamp, lerp } = THREE.MathUtils, ease = t => t * t * (3 - 2 * t), part = (t, a, b) => ease(clamp((t - a) / (b - a), 0, 1));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.min(innerWidth, innerHeight) < 600, MOVES = 9;
// FIRST is the hold Beta starts on, LEGS how many holds the feet trail the hands, STAND the standing body height.
const FIRST = 5, LEGS = 6, STAND = 1.98;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#stage'), alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch (e) {
  document.body.classList.add('flat'); throw e;                     // no 3D here: keep the still picture
}
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.02;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, .5, 90);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .42;

const hemi = new THREE.HemisphereLight('#e6f3ff', '#c98a5a', .9), key = new THREE.DirectionalLight('#fff1dc', 2.7), rim = new THREE.DirectionalLight('#fff', 1.5);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
Object.assign(key.shadow.camera, { left: -5.5, right: 5.5, top: 5.5, bottom: -5.5, near: 1, far: 26 });
scene.add(hemi, key, key.target, rim, rim.target);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), new THREE.ShadowMaterial({ color: '#0b2a55', opacity: .26 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const blob = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(8,30,66,.75)'); g.addColorStop(.45, 'rgba(8,30,66,.3)'); g.addColorStop(1, 'rgba(8,30,66,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = .006; scene.add(m); return m;
})();
const moon = new THREE.Mesh(new THREE.CircleGeometry(3.4, 96), new THREE.MeshBasicMaterial({ color: '#ffe7a3', transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
moon.renderOrder = -1; scene.add(moon);

const board = wall(); scene.add(board);
const beta = new Creature(scene, { hairs: small ? 42000 : 80000 });
const pal = new Creature(scene, { hairs: small ? 26000 : 50000, root: '#0a2b6b', mid: '#2368d8', tip: '#8fc4ff', hat: '#ffc93c', seed: 21 });
const phones = [phone(), phone(), phone()]; phones.forEach(p => scene.add(p));

// ---- Poses. Hands are {p, y, z}: place, the way fingers leave it, the way they curl.
const hand = (p, y, z) => ({ p, y, z });
const open = (x, y, z, k) => hand(V(x, y, z), V(k * .35, 1, .1), V(-k * .3, .1, 1));
const gripEdge = (ph, k, up) => {                    // hold a phone by its outer edge
  const e = new THREE.Euler(ph[3], ph[4], ph[5]), s = ph[6], o = V(k * (PHONE.w / 2 + .1) * s, up * s, -.16).applyEuler(e);
  return hand(V(ph[0], ph[1], ph[2]).add(o), V(k * .12, 0, 1).applyEuler(e), V(-k, 0, 0).applyEuler(e));
};
const off = i => [0, -9, 0, 0, 0, 0, 1];
const base = () => ({ cam: [0, 2.05, 10.8, 0, 2.05, 0], half: 2.75, shift: 0, drop: 0, body: [0, 1.62, 0, 0, 0, 0], feet: [[-.4, .19, .12, 0], [.4, .19, .12, 0]],
  wallAt: [0, -WALL_H - 3, 0], phones: [off(), off(), off()], pal: null, night: 0, sun: 0, ground: 1, wide: 0, calm: .15, look: [0, 0, 9], rings: [0, 0] });

function climber(lane, c, dy = 0) {
  // c moves have been made. Hands and feet take turns, each two holds up.
  c = clamp(c, 0, MOVES); const n = Math.min(Math.floor(c), MOVES - 1), f = part(c - n, .12, .86), s = FIRST + n, arc = Math.sin(f * Math.PI);
  const H = [], F = [], mover = (s + 1) % 2;
  for (const k of [0, 1]) {
    const moving = k === mover, hi = moving ? s + 1 : s + 2, go = moving ? f : 0, side = k ? 1 : -1;
    const a = holdAt(lane, hi), b = holdAt(lane, hi + 2), p = a.lerp(b, go); p.z += .6 + (moving ? arc * .55 : 0); p.x += moving ? side * arc * .35 : 0; p.y += .02 + dy;
    H[k] = hand(p, V(0, 1, -.05 + (moving ? arc * .6 : 0)), V(0, 0, -1));
    const g = part(c - n, .3, 1), u = holdAt(lane, hi - LEGS).lerp(holdAt(lane, hi - LEGS + 2), moving ? g : 0);
    F[k] = [u.x, u.y + .42 + dy, u.z + .52 + (moving ? Math.sin(g * Math.PI) * .4 : 0), .1];
  }
  const mid = H[0].p.clone().add(H[1].p).multiplyScalar(.5), lean = (H[1].p.y - H[0].p.y) * .13;
  const x = lerp(holdAt(lane, 0).x + .86, mid.x, .55);
  return { body: [x, mid.y - 1.85 - arc * .06, WALL_Z + .95, -.05, (mover ? 1 : -1) * arc * .22, lean], hands: H, feet: F, reach: H[mover].p };
}

const spin = t => -.42 + part(t, .05, .95) * (Math.PI * 2 + .1);
const SCENES = [
  t => {                                                             // Beta holds two phones
    const s = base(), up = Math.sin(t * Math.PI) * .12;
    s.cam = [lerp(0, .5, t), 1.98, 13.2 - t * .8, 0, 1.66, 0]; s.drop = -.02;
    const px = 1.5; s.half = 2.7; s.phones[0] = [-px, 1.62 + up, .72, 0, .2, .12, 1.14]; s.phones[1] = [px, 1.62 + up, .72, 0, -.2, -.12, 1.14];
    s.hands = [gripEdge(s.phones[0], -1, -.32), gripEdge(s.phones[1], 1, -.32)];
    s.body[1] = STAND + up * .4; s.calm = 0; return s;
  },
  t => {                                                             // one phone turns once, its screen changes behind its back
    const s = base(); s.cam = [.3, 2.0, 12, .3, 2.0, 0]; s.half = 2.95; s.shift = .17; s.drop = .15;
    s.phones[0] = [-.95, 2.12 + Math.sin(t * 6.28) * .06, 1.25, .04, spin(t), .06, 1.42];
    s.body = [.95, STAND, -.35, 0, -.3, .07 + Math.sin(t * 9) * .025]; s.feet = [[.55, .19, -.2, 0], [1.4, .19, -.25, 0]];
    s.hands = [hand(V(.16, 1.12 + Math.sin(t * 9) * .08, .75), V(-.75, .3, .45), V(.1, -.3, 1)), open(2.3, 3.1 + Math.sin(t * 12) * .16, .35, 1)];
    s.look = [-1, 2.2, 2.6]; s.sun = 1; return s;
  },
  t => {                                                             // the scroll climbs the wall
    const s = base(), c = t * MOVES, k = climber(1, c), y = k.body[1]; Object.assign(s, k);
    s.wallAt = [0, 0, 0]; s.cam = [1.95 - 1.5 + t * 2.6, y + .1, 10.4, 1.95, y + .55, -.4]; s.half = 2.1; s.shift = -.2; s.drop = .13;
    s.look = [k.reach.x, k.reach.y + .4, 3.2]; s.calm = .5; s.rings = [0, c]; return s;
  },
  t => {                                                             // two tries, one falls
    const s = base(), cut = .5, c = t < cut ? t / cut * 3.55 : 3.55 + (t - cut) / (1 - cut) * 4.45;
    const k = climber(1, c), a = climber(0, Math.min(c, 3.5)), f = clamp((t - cut) / .2, 0, 1), d = f * f * 7.5, y = lerp(k.body[1], climber(1, 3.5).body[1], .15);
    Object.assign(s, k); s.calm = .5; s.look = [k.reach.x, k.reach.y, 3.2];
    a.body[1] -= d; a.body[2] += f * 1.0; a.body[3] -= f * .35; a.body[5] += f * .4; const slip = part(t, cut - .04, cut + .05);
    a.hands.forEach((h, i) => { const w = V(a.body[0] + (i ? 1 : -1) * 1.35, a.body[1] + 1.35 + Math.sin(t * 60 + i * 2) * .15, a.body[2] + .3); h.p.lerp(w, slip); h.y.lerp(V(0, 1, .2), slip); h.z.lerp(V(0, 0, 1), slip); });
    a.feet.forEach((q, i) => { [a.body[0] + (i ? .7 : -.7), a.body[1] - 1.45, a.body[2] + .3].forEach((v, j) => { q[j] = lerp(q[j], v, slip); }); });
    a.wide = slip; a.look = [a.reach.x, a.reach.y + slip * 3, 4];
    s.pal = a; s.wallAt = [0, 0, 0]; s.cam = [-.9 + t * 1.6, y + .1, 14.8, 0, y + .5, -.4]; s.half = 3.5; s.shift = .16; s.drop = .15; s.rings = [Math.min(c, 3.2), c]; return s;
  },
  t => {                                                             // three phones, Beta behind
    const s = base(), sway = Math.sin(t * 6.28) * .05, q = 1 - Math.pow(1 - clamp(t * 1.6, 0, 1), 3);
    s.cam = [0, 3.0, 14.6, 0, 3.15, 0]; s.half = 2.9; s.drop = .1; s.sun = 1;
    s.phones[2] = [0, 1.36, 1.6, -.03, sway, 0, 1.12]; s.phones[0] = [-1.42 * q, 1.22, 1.3, -.03, .16 + sway, .13 * q, 1.02]; s.phones[1] = [1.42 * q, 1.22, 1.3, -.03, -.16 + sway, -.13 * q, 1.02];
    s.body = [0, 1.86, -.35, .06, sway * 2, 0]; s.feet = [[-.4, .19, -.2, 0], [.4, .19, -.2, 0]];
    s.hands = [-1, 1].map(k => hand(V(k * 1.42 * lerp(.4, 1, q), 2.42, 1.12), V(0, 1, .1), V(0, -.1, 1))); s.calm = .1; s.look = [0, 1.5, 7]; return s;
  },
  t => {                                                             // on top, at night
    const s = base(), hop = Math.abs(Math.sin(t * 9.4)) * .22 * (1 - t);
    s.wallAt = [0, -WALL_H, 1.45]; s.cam = [0, 3.2, 17.4, 0, 3.98, 0]; s.half = 3.15; s.drop = .06; s.night = 1; s.ground = 0;
    s.body = [0, STAND + hop, .05, -.1, .12, .03]; s.feet = [[-.68, .19 + hop, .12, 0], [.68, .19 + hop, .12, 0]];
    s.hands = [open(-1.62, 3.6 + hop, .3, -1), open(1.62, 3.6 + hop, .3, 1)]; s.calm = 0; s.look = [.5, 4, 8]; return s;
  },
];

const mixN = (a, b, t) => a.map((v, i) => Array.isArray(v) ? mixN(v, b[i], t) : lerp(v, b[i], t));
const mixH = (a, b, t) => a.map((h, i) => hand(h.p.clone().lerp(b[i].p, t), h.y.clone().lerp(b[i].y, t), h.z.clone().lerp(b[i].z, t)));
function blend(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b;
  const o = { pal: null }, e = ease(t);
  for (const k in a) if (k !== 'pal' && k !== 'hands' && k !== 'reach') o[k] = typeof a[k] === 'number' ? lerp(a[k], b[k], e) : mixN(a[k], b[k], e);
  o.hands = mixH(a.hands, b.hands, e); o.body[1] += Math.sin(t * Math.PI) * .35;
  if (a.pal || b.pal) {                                              // the second climber comes up from below
    const p = a.pal || b.pal, dy = -(a.pal ? e : 1 - e) * 11, q = { ...p, body: [...p.body], hands: p.hands.map(h => hand(h.p.clone().add(V(0, dy, 0)), h.y, h.z)), feet: p.feet.map(f => [f[0], f[1] + dy, ...f.slice(2)]) };
    q.body[1] += dy; o.pal = q;
  }
  return o;
}

// ---- Scroll to scene. u = scene + progress; the gap between scenes is one screen tall.
const secs = [...document.querySelectorAll('[data-scene]')];
function where(y) {
  const vh = innerHeight;
  for (let i = secs.length - 1; i >= 0; i--) {
    const top = secs[i].offsetTop, run = secs[i].offsetHeight - vh, d = y - top;
    if (d >= 0) return { i, t: clamp(d / run, 0, 1), mix: clamp((d - run) / vh, 0, 1) };
  }
  return { i: 0, t: 0, mix: 0 };
}

let mouse = [0, 0], screens, W = 0, H = 0;
addEventListener('pointermove', e => { mouse = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; }, { passive: true });
let cap = small ? 2 : 1.75;
function size() {
  W = innerWidth; H = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, cap)); renderer.setSize(W, H, false);
}

const day = new THREE.Color('#93c7f8'), sunny = new THREE.Color('#ffc93c'), dark = new THREE.Color('#0b1d42'), sky = new THREE.Color();
function apply(s, time, dt) {
  // On a wide window the words sit beside Beta; on a narrow one they sit above.
  const a = W / H, tall = a < .95, tan = Math.tan(14 * Math.PI / 180), c = s.cam, dir = V(c[0] - c[3], c[1] - c[4], c[2] - c[5]);
  dir.setLength(Math.max(dir.length(), s.half * (tall ? 1.02 : 1) / (tan * a) + 1));
  camera.aspect = a; camera.position.set(c[3], c[4], c[5]).add(dir); camera.position.x += mouse[0] * .28; camera.position.y += mouse[1] * .14;
  camera.setViewOffset(W, H, tall ? 0 : -s.shift * W, tall ? -s.drop * H : 0, W, H); camera.lookAt(c[3], c[4], c[5]);

  const breathe = still ? 0 : Math.sin(time * 2) * .018;
  const look = V(...s.look).add(V(mouse[0] * 5, mouse[1] * 3, 0));
  beta.pose({ ...s, body: [s.body[0], s.body[1] + breathe, ...s.body.slice(2)], look }, time, dt);
  pal.show(!!s.pal); if (s.pal) pal.pose({ calm: .5, ...s.pal, look: V(...s.pal.look) }, time + 1.3, dt);
  board.position.set(...s.wallAt); board.visible = s.wallAt[1] > -WALL_H - 2.5;
  board.rings.forEach((r, lane) => r.forEach((m, j) => { const k = clamp(s.rings[lane] + FIRST + 2.2 - j, 0, 1) * (j > FIRST ? 1 : 0) * (s.rings[lane] > 0 ? 1 : 0); m.material.opacity = k * .95; m.scale.setScalar(1.35 - .35 * ease(k)); }));
  phones.forEach((p, i) => { const q = s.phones[i]; p.visible = q[1] > -4; p.position.set(q[0], q[1], q[2]); p.rotation.set(q[3], q[4], q[5]); p.scale.setScalar(q[6]); });

  sky.copy(day).lerp(sunny, s.sun).lerp(dark, s.night); $('#sky').style.background = '#' + sky.getHexString(); $('#stars').style.opacity = Math.max(0, s.night * 1.6 - .6);
  document.body.classList.toggle('dark', s.night > .5);
  key.color.set('#fff1dc').lerp(new THREE.Color('#bcd2ff'), s.night); key.intensity = lerp(2.7, 1.7, s.night); hemi.intensity = lerp(.9, .4, s.night);
  hemi.groundColor.set('#c98a5a').lerp(sunny, s.sun * .6).lerp(dark, s.night); rim.color.set('#ffffff').lerp(new THREE.Color('#ffd37a'), s.night); rim.intensity = lerp(1.5, 4.2, s.night);
  key.target.position.set(c[3], s.body[1], 0); key.position.set(c[3] - 4.2, s.body[1] + 7.5, 8.5); rim.target.position.copy(key.target.position); rim.position.set(c[3] + 5, s.body[1] + 4.5, -6);
  floor.material.opacity = .26 * s.ground * clamp(3.4 - s.body[1], 0, 1); blob.material.opacity = s.ground * clamp(2.6 - s.body[1], 0, 1); blob.position.set(s.body[0], .006, s.body[2] + .1); blob.scale.set(3.4, 2.1, 1);
  moon.material.opacity = s.night; moon.position.set(0, .5 - (1 - s.night) * 5, -7);
}

function frame(y, time, dt) {
  const w = where(y), a = SCENES[w.i](w.t), s = w.mix > 0 && SCENES[w.i + 1] ? blend(a, SCENES[w.i + 1](0), w.mix) : a;
  if (screens) {
    const back = w.i === 0 && w.mix < .5 || (w.i === 1 && Math.cos(spin(w.t)) > 0 && w.t < .5);
    const swap = w.i === 1 && w.t > .3 || w.i > 1 || (w.i === 1 && !back);
    phones[0].screen.material.map = w.i === 0 || w.i === 1 && !swap ? screens.replay : w.i === 1 ? screens.pair : screens.list;
    phones[1].screen.material.map = screens.pair; phones[2].screen.material.map = screens.replay;
    screens.drawReplay(Math.floor((still ? 4 : time * 1.6) % MOVES));
  }
  if (w.i === 2) $('#move').textContent = clamp(Math.floor(w.t * MOVES) + 1, 1, MOVES);
  apply(s, time, dt); renderer.render(scene, camera);
}

// Beta's film: renders of the climb, used as pictures inside the phone screens.
// `film` made film.webp. The page loads that file, because rendering it here kept phones waiting.
async function film() {
  const w = 540, h = 1170, stills = [], path = []; renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  for (let i = 0; i < MOVES; i++) {
    const s = base(), k = climber(1, i + .5); Object.assign(s, k); s.calm = .5; s.wallAt = [0, 0, 0]; s.look = [k.reach.x, k.reach.y + .3, 3]; s.rings = [0, i + .5];
    [W, H] = [w, h]; s.half = 1.75; s.cam = [2.3, k.body[1] + .3, 10, 1.95, k.body[1] + .1, -.4]; s.drop = 0;
    apply(s, i, 0); renderer.render(scene, camera);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#93c7f8'; x.fillRect(0, 0, w, h); x.drawImage(renderer.domElement, 0, 0, w, h); stills.push(c);
    if (!small || i % 2) await new Promise(r => setTimeout(r));
  }
  return { stills, path };
}

$('#moves-total').textContent = MOVES;
await Promise.race([document.fonts.load('900 40px Figtree').then(() => document.fonts.load('700 24px Figtree')), new Promise(r => setTimeout(r, 2500))]);
const strip = new Image(); strip.src = 'film.webp'; await strip.decode();
screens = new Screens({ stills: Array.from({ length: MOVES }, (_, i) => {
  const c = document.createElement('canvas'), w = strip.width / MOVES; c.width = 540; c.height = 1170; c.getContext('2d').drawImage(strip, i * w, 0, w, strip.height, 0, 0, 540, 1170); return c;
}) });
size(); addEventListener('resize', size);
pal.show(true); await renderer.compileAsync(scene, camera); frame(scrollY, 0, 0);   // off the main thread where the phone can
let y = scrollY, last = performance.now(), run = true, slow = 0, seen = 0, cuts = 0;
const tick = now => {
  if (!run) return;
  const gap = now - last, dt = Math.min(.05, gap / 1000); last = now;
  // Under about 40 frames a second: draw fewer pixels first, then less fur.
  if (gap < 400 && ++seen > 20) { slow += gap > 25 ? 1 : -1; slow = Math.max(0, slow); }
  if (slow > 45 && cuts < 2) { slow = 0; seen = 0; cuts++ ? [beta, pal].forEach(p => p.thin()) : (cap = 1, size()); }
  y = still ? scrollY : lerp(y, scrollY, 1 - Math.exp(-dt * 9));
  if (!document.hidden && scrollY < $('footer').offsetTop) frame(y, still ? 0 : now / 1000, dt);
  requestAnimationFrame(tick);
};
document.body.classList.add('ready');
// For checks and filming: stop the clock, then draw any scroll place at any time.
window.beta = { stop() { run = false; }, draw(at, time = 1, dt = 0) { frame(at, time, dt); }, secs, info: renderer.info, film };
requestAnimationFrame(tick);
