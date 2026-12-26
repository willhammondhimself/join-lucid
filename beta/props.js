// The things around Beta: phones, the wall, its holds, and what the phone screens show.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

export const STEP = .72, WALL_Z = -1.1, LANES = [-1.95, 1.95], HOLDS = 17, WALL_H = 16;

const noise = seed => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

function roundedShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

export const PHONE = { w: 1.12, h: 2.36, d: .13 };
export function phone() {
  const { w, h, d } = PHONE, g = new THREE.Group();
  const rim = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedShape(w - .05, h - .05, .165), { depth: d - .05, bevelEnabled: true, bevelThickness: .025, bevelSize: .025, bevelSegments: 5, curveSegments: 20 }).translate(0, 0, -d / 2 + .025),
    new THREE.MeshPhysicalMaterial({ color: '#59616d', metalness: 1, roughness: .27 }));
  const back = new THREE.Mesh(new THREE.ShapeGeometry(roundedShape(w - .055, h - .055, .162), 20), new THREE.MeshPhysicalMaterial({ color: '#17386b', roughness: .42, metalness: .2, clearcoat: .5, clearcoatRoughness: .35 }));
  back.rotation.y = Math.PI; back.position.z = -d / 2 - .001;
  const bezel = new THREE.Mesh(new THREE.ShapeGeometry(roundedShape(w - .05, h - .05, .165), 20), new THREE.MeshPhysicalMaterial({ color: '#05070b', roughness: .12, clearcoat: 1 }));
  bezel.position.z = d / 2 + .001;
  const sw = w - .13, sh = h - .13, sg = new THREE.ShapeGeometry(roundedShape(sw, sh, .125), 20), p = sg.attributes.position, uv = sg.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / sw + .5, p.getY(i) / sh + .5);
  const screen = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ toneMapped: false }));
  screen.position.z = d / 2 + .003;
  const glass = new THREE.Mesh(sg, new THREE.MeshPhysicalMaterial({ color: '#000', transparent: true, opacity: .1, roughness: .05, clearcoat: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
  glass.position.z = d / 2 + .005;
  g.add(rim, back, bezel, screen, glass);
  const plate = new THREE.Mesh(new RoundedBoxGeometry(.5, .52, .06, 6, .1), new THREE.MeshPhysicalMaterial({ color: '#1d4480', roughness: .3, clearcoat: .8 }));
  plate.position.set(w / 2 - .34, h / 2 - .35, -d / 2 - .02); g.add(plate);
  const ring = new THREE.MeshStandardMaterial({ color: '#8d97a6', metalness: 1, roughness: .25 }), lens = new THREE.MeshPhysicalMaterial({ color: '#04060c', roughness: .04, clearcoat: 1 });
  [[-.12, .12], [-.12, -.12], [.12, 0]].forEach(([x, y]) => {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .06, 40), ring), b = new THREE.Mesh(new THREE.CylinderGeometry(.078, .078, .065, 40), lens);
    [a, b].forEach(m => { m.rotation.x = Math.PI / 2; m.position.set(plate.position.x + x, plate.position.y + y, plate.position.z - .035); g.add(m); });
  });
  [[-1, .42, .13], [-1, .16, .22], [-1, -.12, .22], [1, .2, .34]].forEach(([k, y, l]) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(.022, l, .045, 3, .01), rim.material); b.position.set(k * (w / 2 + .004), y, 0); g.add(b);
  });
  g.traverse(m => { if (m.isMesh && m !== glass && m !== screen) { m.castShadow = true; m.receiveShadow = m !== bezel; } });
  g.screen = screen;
  return g;
}

export const holdAt = (lane, j) => {
  const side = j % 2 ? 1 : -1, wob = Math.sin(j * 12.9 + lane * 4.1);
  return new THREE.Vector3(LANES[lane] + side * (.86 + .16 * wob), 1 + STEP * j + .1 * Math.sin(j * 7.3 + lane), WALL_Z);
};

function holdGeometry(r, kind) {
  const g = new THREE.IcosahedronGeometry(1, 24), p = g.attributes.position, v = new THREE.Vector3();
  const a = r() * 9, b = r() * 9, cuts = Array.from({ length: 5 }, () => new THREE.Vector3(r() - .5, r() * .9 - .1, r() * .8 + .25).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let k = 1 + .09 * Math.sin(v.x * 3 + a) + .07 * Math.sin(v.y * 4 + b) + .012 * Math.sin(v.x * 17 + v.y * 13 + a);
    for (const c of cuts) { const d = v.dot(c); const lim = .8; if (d * k > lim) k = THREE.MathUtils.lerp(k, lim / d, .85); }
    v.multiplyScalar(k);
    if (kind === 1) v.y -= .3 * Math.max(0, v.z) * (v.y > 0 ? 1 : 0);       // incut top edge
    p.setXYZ(i, v.x * [.4, .46, .34][kind], v.y * [.31, .25, .34][kind], Math.max(v.z, -.05) * [.4, .4, .36][kind]);
  }
  g.computeVertexNormals();
  return g;
}

function grain(size, spread, seed) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), im = x.createImageData(size, size), r = noise(seed);
  for (let i = 0; i < im.data.length; i += 4) { const n = 255 - r() * spread; im.data[i] = im.data[i + 1] = im.data[i + 2] = n; im.data[i + 3] = 255; }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

export function wall() {
  const g = new THREE.Group(), W = 26, bump = grain(256, 150, 11); bump.repeat.set(1.4, 1.4);
  const mat = new THREE.MeshStandardMaterial({ color: '#4f9be6', roughness: .86, bumpMap: bump, bumpScale: .6 });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new RoundedBoxGeometry(W, WALL_H / 4 - .02, .7, 4, .05), mat);
    b.position.set(0, WALL_H / 8 + i * WALL_H / 4, WALL_Z - .35); b.receiveShadow = b.castShadow = true; g.add(b);
  }
  const nx = 44, ny = 27, nuts = new THREE.InstancedMesh(new THREE.CircleGeometry(.026, 16), new THREE.MeshBasicMaterial({ color: '#3f8ad4' }), nx * ny), m = new THREE.Matrix4();
  for (let i = 0; i < nx * ny; i++) nuts.setMatrixAt(i, m.makeTranslation((i % nx - (nx - 1) / 2) * .58, .35 + Math.floor(i / nx) * .59, WALL_Z + .004));
  g.add(nuts);
  const r = noise(77), shapes = [0, 1, 2, 0, 1].map(k => holdGeometry(r, k)), hb = grain(128, 200, 5); hb.repeat.set(5, 5);
  const col = ['#fff3dc', '#ffc93c'].map(c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .6, bumpMap: hb, bumpScale: 1.4, clearcoat: .12, clearcoatRoughness: .5 }));
  const bolt = new THREE.MeshStandardMaterial({ color: '#2b2f36', metalness: .8, roughness: .4 }), rings = [[], []];
  LANES.forEach((_, lane) => {
    for (let j = 0; j < HOLDS; j++) {
      const at = holdAt(lane, j), h = new THREE.Mesh(shapes[(j * 3 + lane * 2) % 5], col[lane]);
      h.position.copy(at); h.rotation.z = (r() - .5) * .35; h.castShadow = h.receiveShadow = true; g.add(h);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .03, 6), bolt); b.rotation.x = Math.PI / 2; b.position.set(at.x, at.y - .03, at.z + .335); g.add(b);
      const ring = new THREE.Mesh(new THREE.RingGeometry(.53, .585, 56), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
      ring.position.set(at.x, at.y, WALL_Z + .012); g.add(ring); rings[lane].push(ring);
    }
  });
  g.rings = rings;
  return g;
}

// Phone screens, 540 x 1170. `film` holds stills of Beta on the wall, rendered at load.
const INK = '#0b1a33', FONT = 'Figtree, "Avenir Next", system-ui, sans-serif';
export class Screens {
  constructor(film) {
    this.film = film;
    [this.replay, this.pair, this.list] = [0, 1, 2].map(() => {
      const c = document.createElement('canvas'); c.width = 540; c.height = 1170;
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    });
    this.drawPair(); this.drawList(); this.drawReplay(3);
  }
  bar(x, dark) {
    x.fillStyle = dark ? '#fff' : INK; x.font = `700 25px ${FONT}`; x.textAlign = 'left'; x.fillText('9:41', 52, 58);
    x.fillStyle = '#000'; x.beginPath(); x.roundRect(195, 26, 150, 44, 22); x.fill();
    x.fillStyle = dark ? '#fff' : INK; x.beginPath(); x.roundRect(446, 40, 40, 19, 6); x.fill();
    [0, 1, 2].forEach(i => x.fillRect(404 + i * 9, 53 - i * 5, 6, 6 + i * 5));
  }
  track(x, upTo, sx, sy, k, lane = 1) {
    const pts = this.film.path.slice(0, upTo + 1);
    x.lineCap = x.lineJoin = 'round';
    [['rgba(11,26,51,.35)', 13], ['#fff', 7]].forEach(([c, w]) => {
      x.strokeStyle = c; x.lineWidth = w * k; x.beginPath();
      pts.forEach((p, i) => (i ? x.lineTo : x.moveTo).call(x, sx + p.x * k, sy + p.y * k)); x.stroke();
    });
    pts.forEach((p, i) => { x.fillStyle = i === upTo ? '#ffc93c' : '#fff'; x.strokeStyle = INK; x.lineWidth = 4 * k; x.beginPath(); x.arc(sx + p.x * k, sy + p.y * k, (i === upTo ? 17 : 9) * k, 0, 7); x.fill(); x.stroke(); });
  }
  drawReplay(i) {
    const c = this.replay.image, x = c.getContext('2d'), F = this.film.stills, n = F.length; i = Math.max(0, Math.min(n - 1, i));
    if (this.at === i) return; this.at = i;
    x.drawImage(F[i], 0, 0, 540, 1170);
    const g = x.createLinearGradient(0, 0, 0, 290); g.addColorStop(0, 'rgba(11,26,51,.95)'); g.addColorStop(.6, 'rgba(11,26,51,.72)'); g.addColorStop(1, 'rgba(11,26,51,0)'); x.fillStyle = g; x.fillRect(0, 0, 540, 290);
    this.bar(x, true);
    x.fillStyle = '#fff'; x.font = `900 40px ${FONT}`; x.fillText('Yellow arete', 36, 138);
    x.font = `700 24px ${FONT}`; x.fillText('Try 3', 36, 174);
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect(18, 872, 504, 280, 46); x.fill();
    x.fillStyle = INK; x.font = `900 38px ${FONT}`; x.fillText(`Move ${i + 1} of ${n}`, 48, 936);
    x.font = `700 23px ${FONT}`; x.fillStyle = '#4b5f80'; x.fillText(i % 2 ? 'Left hand' : 'Right hand', 48, 970);
    const w = 444 / n;
    for (let j = 0; j < n; j++) { x.save(); x.beginPath(); x.roundRect(48 + j * w, 994, w - 5, 86, 9); x.clip(); x.drawImage(F[j], 90, 330, 360, 560, 48 + j * w, 994, w - 5, 86); x.restore(); }
    x.strokeStyle = '#f0481a'; x.lineWidth = 6; x.beginPath(); x.roundRect(46 + i * w, 990, w - 1, 94, 11); x.stroke();
    x.fillStyle = '#d5e4f5'; x.beginPath(); x.roundRect(48, 1108, 444, 9, 5); x.fill();
    x.fillStyle = '#f0481a'; x.beginPath(); x.roundRect(48, 1108, 444 * (i + 1) / n, 9, 5); x.fill();
    this.replay.needsUpdate = true;
  }
  drawPair() {
    const c = this.pair.image, x = c.getContext('2d'), F = this.film.stills;
    x.fillStyle = '#0b1a33'; x.fillRect(0, 0, 540, 1170); this.bar(x, true);
    x.fillStyle = '#fff'; x.font = `900 40px ${FONT}`; x.fillText('Same move', 36, 140);
    [[2, 'Try 3', 'fell'], [5, 'Try 4', 'sent']].forEach(([i, a, b], k) => {
      const X = 18 + k * 256; x.save(); x.beginPath(); x.roundRect(X, 176, 248, 690, 34); x.clip(); x.drawImage(F[i], 85, 120, 370, 1030, X, 176, 248, 690); x.restore();
      x.fillStyle = k ? '#ffc93c' : '#fff'; x.beginPath(); x.roundRect(X + 14, 192, 150, 46, 23); x.fill();
      x.fillStyle = INK; x.font = `700 23px ${FONT}`; x.fillText(`${a}, ${b}`, X + 30, 223);
    });
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect(18, 884, 504, 268, 46); x.fill();
    x.fillStyle = INK; x.font = `900 34px ${FONT}`; x.fillText('They split at move 4', 48, 948);
    [['#9db4d2', .46], ['#f0481a', 1]].forEach(([q, l], k) => {
      x.fillStyle = '#e6eef8'; x.beginPath(); x.roundRect(48, 985 + k * 58, 444, 34, 17); x.fill();
      x.fillStyle = q; x.beginPath(); x.roundRect(48, 985 + k * 58, 444 * l, 34, 17); x.fill();
    });
    x.fillStyle = '#4b5f80'; x.font = `700 22px ${FONT}`; x.fillText('Rests are sped up', 48, 1122);
  }
  drawList() {
    const c = this.list.image, x = c.getContext('2d'), F = this.film.stills;
    x.fillStyle = '#fff'; x.fillRect(0, 0, 540, 1170); this.bar(x, false);
    x.fillStyle = INK; x.font = `900 58px ${FONT}`; x.fillText('Climbs', 36, 168);
    [['Yellow arete', '4 tries, sent', 5], ['Cream slab', '2 tries', 1], ['The long one', '9 tries', 7], ['Warm-up wall', '1 try, sent', 3]].forEach(([a, b, i], k) => {
      const Y = 214 + k * 234; x.save(); x.beginPath(); x.roundRect(36, Y, 178, 208, 30); x.clip(); x.drawImage(F[i], 60 + k * 10, 330, 420, 491, 36, Y, 178, 208); x.restore();
      x.fillStyle = INK; x.font = `900 34px ${FONT}`; x.fillText(a, 240, Y + 92); x.fillStyle = '#4b5f80'; x.font = `700 25px ${FONT}`; x.fillText(b, 240, Y + 130);
    });
  }
}
