// 3D tree, wheel and gift box (three.js). The page works without this file:
// if WebGL is missing or fails, the flat drawings in index.html stay in place.
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

const LSS = window.LSS, $ = (id) => document.getElementById(id), TAU = Math.PI * 2;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, small = innerWidth < 700;
const GOLD = 0xe0b84f, RED = 0xc8102e, IVORY = 0xf8f3e8, PINE = 0x1f5a3a;
const rand = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(2026);
const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const back = (k) => { k = Math.min(1, Math.max(0, k)); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const metal = (color, roughness = .22) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness });
const gloss = (color, roughness = .28) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 1, clearcoatRoughness: .12 });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };

/* ---------- shared stage: renderer, reflections, runs only while on screen ---------- */
const stages = [];
class Stage {
  constructor(canvas, fov, shadows) {
    this.canvas = canvas; this.on = false; this.t = 0;
    const r = this.r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    r.setPixelRatio(level ? 1 : Math.min(devicePixelRatio, small ? 1.75 : 2)); r.toneMapping = THREE.NeutralToneMapping;
    if (shadows) { r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; }
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(fov, 1, .1, 60);
    const p = new THREE.PMREMGenerator(r); this.scene.environment = p.fromScene(new RoomEnvironment(), .04).texture; p.dispose();
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(canvas.parentElement);
    this.io = new IntersectionObserver((e) => { this.on = e[e.length - 1].isIntersecting; }, { rootMargin: '80px' }); this.io.observe(canvas);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.dead = true; this.onlost?.(); });
    stages.push(this);
  }
  size() { const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  key(x, y, z, power, shadow, reach = 4) {
    const l = new THREE.DirectionalLight(0xfff1d6, power); l.position.set(x, y, z);
    if (shadow) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 30 }); l.shadow.radius = 6; l.shadow.bias = -.0008; l.shadow.normalBias = .03; }
    this.scene.add(l); return l;
  }
}
let last = performance.now(), slow = 0, seen = 0, level = 0; const force = location.search.includes('3d');
function loop(now) {
  const gap = now - last, dt = Math.min(.05, gap / 1000); last = now;
  if (!document.hidden && gap < 1000 && stages.some((s) => s.on)) { slow += gap; if (++seen >= 45 || (slow > 2500 && seen > 5)) { const avg = slow / seen; slow = seen = 0;
    if (avg > 42 && level === 0) { level = 1; for (const s of stages) { s.r.setPixelRatio(1); s.size(); } }
    else if (avg > 62 && level === 1 && !force && !LSS.wheel.spinning) { level = 2; for (const s of stages) { s.dead = true; s.onlost?.(); } return; } } }
  if (!document.hidden) for (const s of stages) if (s.on && !s.dead) { s.t += dt; s.tick(dt, s.t); s.r.render(s.scene, s.cam); }
  requestAnimationFrame(loop);
}

/* ---------- textures ---------- */
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const loader = new THREE.TextureLoader();
function faceTex(name, color, mat) {
  mat.map = canvasTex(256, 256, (x) => { x.fillStyle = color; x.fillRect(0, 0, 256, 256); x.fillStyle = '#fff'; x.font = '600 112px Jost, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name.slice(0, 2), 128, 136); });
  const url = LSS.photo(name);
  if (url) loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; mat.map.dispose(); mat.map = t; mat.needsUpdate = true; }, undefined, () => {});
}
const glowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.22, 'rgba(255,255,255,.85)'); g.addColorStop(.5, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const CHEV = [[123, 0], [152, 0], [275, 198], [225, 198], [137.5, 61], [50, 198], [0, 198]];
const paper = (bg, fg) => { const t = canvasTex(256, 256, (x) => { x.fillStyle = bg; x.fillRect(0, 0, 256, 256); x.fillStyle = fg; for (const [ox, oy] of [[34, 40], [162, 168]]) { x.beginPath(); CHEV.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](ox + a * .22, oy + b * .22)); x.fill(); } for (const [a, b] of [[192, 62], [64, 190]]) { x.beginPath(); x.arc(a, b, 7, 0, TAU); x.fill(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
function chevron(s, depth) { const h = new THREE.Shape(CHEV.map(([x, y]) => new THREE.Vector2((x - 137.5) * s, (99 - y) * s))); return new THREE.ExtrudeGeometry(h, { depth, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2 }); }

/* ribbon strip that follows a curve; `across` is its width direction */
function strip(pts, width, across, n = 40) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), P = [], I = [], a = new THREE.Vector3(...across).multiplyScalar(width / 2);
  for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n); P.push(p.x - a.x, p.y - a.y, p.z - a.z, p.x + a.x, p.y + a.y, p.z + a.z); if (i < n) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function bow(s, mat) {
  const g = new THREE.Group();
  const loopG = strip([[0, 0, 0], [.35, .32, 0], [.8, .5, 0], [1.02, .3, 0], [.8, .06, 0], [.36, .02, 0], [0, 0, 0]], .36, [0, 0, 1], 48);
  for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(loopG, mat); l.rotation.y = i * Math.PI / 2 + .4; l.scale.setScalar(i % 2 ? .8 : 1); l.castShadow = true; g.add(l); }
  for (const a of [.95, 3.9]) { const t = mesh(strip([[0, .02, 0], [.5, .1, .05], [.95, .02, -.05], [1.2, -.0, .1]], .3, [0, 0, 1], 24), mat); t.rotation.y = a; t.castShadow = true; g.add(t); }
  const k = mesh(new THREE.SphereGeometry(.17, 24, 16), mat, 0, .1, 0); k.scale.y = .8; g.add(k); g.scale.setScalar(s); return g;
}
const ribbonMat = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .38, metalness: .35, sheen: 1, side: THREE.DoubleSide });
function present(w, h, d, tex, ribbon) {
  const g = new THREE.Group(), t = tex.clone(); t.repeat.set(w * 1.6, h * 1.6); t.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: .55 }), r = ribbonMat(ribbon);
  g.add(mesh(new RoundedBoxGeometry(w, h, d, 3, .03), m, 0, h / 2, 0), mesh(new RoundedBoxGeometry(w * .16, h + .015, d + .015, 1, .01), r, 0, h / 2, 0), mesh(new RoundedBoxGeometry(w + .015, h + .015, d * .16, 1, .01), r, 0, h / 2, 0));
  const b = bow(w * .42, r); b.position.y = h; g.add(b); return g;
}

/* ---------- tree ---------- */
function makeTree() {
  const box = $('tree').parentElement.querySelector('#tree3'), S = new Stage(box, 27), root = new THREE.Group(); S.scene.add(root);
  S.scene.environmentIntensity = .55; S.key(4, 7, 7, 2.6); const rim = new THREE.DirectionalLight(0x8fe0c0, 1.4); rim.position.set(-6, 4, -5); S.scene.add(rim);
  const R = (s) => 1.62 * s ** .9 + .12, tip = (s, out = 0) => { const r = R(s); return [r + out, .62 + (1 - s) * 3.55 - .28 * r]; };

  // branches: thousands of small needles, drawn in one call
  const M = [], C = [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), v = new THREE.Vector3(), dark = new THREE.Color(0x0b3b26), lite = new THREE.Color(0x35a566), snow = new THREE.Color(0xf3faf5), L = 17;
  for (let l = 0; l < L; l++) {
    const s = 1 - l / L, r = R(s), y = .62 + (1 - s) * 3.55, nb = Math.round(8 + r * (small ? 17 : 21)), K = Math.max(2, Math.ceil(r / .17));
    for (let b = 0; b < nb; b++) {
      const a = b / nb * TAU + l * .71 + rand() * .18, len = r * (.88 + rand() * .2);
      for (let k = 1; k <= K; k++) for (const side of [-.75, 0, .75]) {
        const d = len * k / K * .92, a2 = a + side * (.55 + rand() * .3), f = k / K;
        v.set(Math.cos(a2), -.18 - .22 * f + rand() * .3, Math.sin(a2)).normalize(); q.setFromUnitVectors(up, v);
        const z = .85 + rand() * .5, p = new THREE.Vector3(Math.cos(a) * d, y - .28 * d + rand() * .05, Math.sin(a) * d).addScaledVector(v, .13);
        M.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, z, 1)));
        const c = dark.clone().lerp(lite, f * f * (.55 + rand() * .45)); if (f > .7 && rand() < .2) c.lerp(snow, .55 + rand() * .45); C.push(c);
      }
    }
  }
  const needles = new THREE.InstancedMesh(new THREE.ConeGeometry(.034, .33, 5, 1), new THREE.MeshStandardMaterial({ roughness: .75 }), M.length);
  M.forEach((m, i) => { needles.setMatrixAt(i, m); needles.setColorAt(i, C[i]); }); root.add(needles);
  root.add(mesh(new THREE.ConeGeometry(1.15, 3.7, 24), new THREE.MeshStandardMaterial({ color: 0x07281a, roughness: 1 }), 0, 2.2, 0));
  root.add(mesh(new THREE.CylinderGeometry(.17, .24, 1.3, 16), new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: .9 }), 0, .0, 0));
  const mound = mesh(new THREE.SphereGeometry(2.05, 48, 24), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }), 0, -.62, 0); mound.scale.y = .13; root.add(mound);

  // star
  const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .17 : .38, a = i / 10 * TAU + Math.PI / 2; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const starG = new THREE.ExtrudeGeometry(sh, { depth: .05, bevelEnabled: true, bevelSize: .035, bevelThickness: .07, bevelSegments: 1 }); starG.center();
  const star = mesh(starG, new THREE.MeshStandardMaterial({ color: 0xffd25e, metalness: .85, roughness: .25, emissive: 0xffa51f, emissiveIntensity: .45, flatShading: true }), 0, 4.45, 0); S.scene.add(star);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc65a, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .55 })); halo.scale.setScalar(1.25); halo.position.y = 4.45; root.add(halo);

  // fairy lights in three blinking sets, on a golden cord
  const cord = [], sets = [[], [], []], cols = [[], [], []], pal = [0xffd98a, 0xff5b6e, 0x9dffc0, 0xfff3d6].map((c) => new THREE.Color(c));
  for (let i = 0; i < 190; i++) { const s = .06 + .94 * i / 189, a = Math.sqrt(s) * TAU * 6.2, [r, y] = tip(s, .15), p = [Math.cos(a) * r, y + .13, Math.sin(a) * r], c = pal[i % 4]; cord.push(new THREE.Vector3(...p)); sets[i % 3].push(...p); cols[i % 3].push(c.r, c.g, c.b); }
  root.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cord), 420, .012, 5), metal(GOLD, .35)));
  const blink = sets.map((p, i) => { const m = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), n = p.length / 3, g = new THREE.InstancedMesh(new THREE.PlaneGeometry(.36, .36), m, n), o = new THREE.Object3D(); for (let k = 0; k < n; k++) { const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2], h = Math.hypot(x, z) || 1; o.position.set(x + x / h * .05, y, z + z / h * .05); o.rotation.y = Math.atan2(x, z); o.updateMatrix(); g.setMatrixAt(k, o.matrix); g.setColorAt(k, new THREE.Color(cols[i][k * 3], cols[i][k * 3 + 1], cols[i][k * 3 + 2])); } root.add(g); return m; });
  { const all = sets.flat(), n = all.length / 3, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(.026, 8, 6), new THREE.MeshBasicMaterial(), n), m = new THREE.Matrix4(), cc = cols.flat(); for (let i = 0; i < n; i++) { dots.setMatrixAt(i, m.makeTranslation(all[i * 3], all[i * 3 + 1], all[i * 3 + 2])); dots.setColorAt(i, new THREE.Color(cc[i * 3], cc[i * 3 + 1], cc[i * 3 + 2]).lerp(new THREE.Color(0xffffff), .35)); } root.add(dots); }

  // presents
  const gifts = [[-1.05, .95, .62, .5, paper('#c8102e', '#e0b84f'), GOLD, .4], [.95, 1.15, .7, .38, paper('#f8f3e8', '#c8102e'), RED, -.3], [-.1, 1.5, .46, .46, paper('#e0b84f', '#8f0b20'), RED, .2], [1.35, -.55, .6, .55, paper('#1f5a3a', '#e0b84f'), GOLD, .8], [-1.35, -.45, .7, .42, paper('#f8f3e8', '#1f5a3a'), PINE, -.6], [.1, -1.45, .62, .5, paper('#c8102e', '#f8f3e8'), IVORY, .1]].map(([x, z, w, h, t, r, a]) => { const g = present(w, h, w * .9, t, r); g.position.set(x, -.4, z); g.rotation.y = a; g.userData = { y: -.4, gift: 1 }; root.add(g); return g; });

  // one bauble per person
  const BR = .2, open = .95, cap = new THREE.SphereGeometry(BR + .004, 32, 12, 0, TAU, 0, open); cap.rotateX(Math.PI / 2);
  { const p = cap.attributes.position, u = cap.attributes.uv, w = (BR + .004) * Math.sin(open); for (let i = 0; i < p.count; i++) u.setXY(i, .5 + p.getX(i) / w / 2, .5 + p.getY(i) / w / 2); }
  const ballG = new THREE.SphereGeometry(BR, 32, 20), ringG = new THREE.TorusGeometry(BR * Math.sin(open), .017, 10, 40), hookG = new THREE.CylinderGeometry(.045, .05, .06, 14), hitG = new THREE.SphereGeometry(.27, 8, 6), hitM = new THREE.MeshBasicMaterial({ visible: false });
  const look = { '': gloss(0x17603f, .15), w: gloss(0xfffaf0, .12), s: new THREE.MeshPhysicalMaterial({ color: 0xffc94a, metalness: .9, roughness: .16, emissive: 0xff9d00, emissiveIntensity: .28, clearcoat: 1 }) };
  const rings = { '': metal(0xb9cfc2, .3), w: metal(0xffffff, .2), s: metal(0xffd76a, .15), me: new THREE.MeshStandardMaterial({ color: 0xff2140, emissive: 0xff0a2a, emissiveIntensity: .8, roughness: .3 }) };
  let people = [], key = '', yaw = .3, vel = 0, goal = null, idle = 0, lean = 0;
  function build(list) {
    people.forEach((p) => root.remove(p.pivot));
    people = list.map((m, i) => {
      const s = Math.sqrt((i + .8) / list.length), a = i * 2.39996, [r, y] = tip(s, .1), pivot = new THREE.Group(), g = new THREE.Group();
      pivot.position.set(Math.cos(a) * r, y + .08, Math.sin(a) * r); pivot.rotation.y = Math.PI / 2 - a; g.position.y = 0; pivot.add(g);
      const face = new THREE.MeshBasicMaterial({ toneMapped: false }); faceTex(m.name, LSS.color(m.name), face);
      const ball = mesh(ballG, look[''], 0, -.24, 0), ring = mesh(ringG, rings[''], 0, -.24, BR * Math.cos(open) + .004), glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffbe45, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      glow.scale.setScalar(.95); glow.position.set(0, -.24, -.04); const hit = mesh(hitG, hitM, 0, -.24, 0); hit.userData.i = i;
      g.add(glow, ball, mesh(cap, face, 0, -.24, 0), ring, mesh(hookG, rings.s, 0, -.03, 0), hit); root.add(pivot);
      return { pivot, g, ball, ring, glow, hit, a, swing: 0, pop: 0 };
    });
  }
  const turnTo = (i) => { const p = people[i]; if (p) { goal = p.a - Math.PI / 2; goal += Math.round((yaw - goal) / TAU) * TAU; vel = 0; } };
  const api = {
    paint(list, me) { const k = list.map((m) => m.name).join('|'); if (k !== key) { key = k; build(list); } list.forEach((m, i) => { const p = people[i], s = LSS.kind(m); if (p.kind !== undefined && p.kind !== s) { p.swing = p.pop = 1; turnTo(i); } p.kind = s; p.ball.material = look[s]; p.ring.material = m.name === me ? rings.me : rings[s]; p.glow.material.opacity = s === 's' ? .75 : 0; }); if (me && me !== api.me) turnTo(list.findIndex((m) => m.name === me)); api.me = me; },
    count: () => people.length, turnTo,
    at(i) { const p = people[i].hit.getWorldPosition(new THREE.Vector3()).project(S.cam), r = box.getBoundingClientRect(); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height, people[i].hit.getWorldPosition(new THREE.Vector3()).z]; },
  };

  // drag to turn, tap to pick
  const ray = new THREE.Raycaster(), pt = new THREE.Vector2(); let down = null;
  const cast = (e) => { const r = box.getBoundingClientRect(); pt.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(pt, S.cam); const H = ray.intersectObjects([...people.map((p) => p.hit), star, ...gifts], true).filter((h) => h.object !== undefined)[0]; if (!H) return null; let o = H.object; if (o.userData.i !== undefined) return H.point.z > -.5 ? { i: o.userData.i } : null; if (o === star) return { star: 1 }; while (o && !o.userData.gift) o = o.parent; return o ? { gift: o } : null; };
  box.onpointerdown = (e) => { down = { x: e.clientX, y: e.clientY, l: e.clientX, m: 0 }; vel = 0; goal = null; box.setPointerCapture(e.pointerId); };
  box.onpointermove = (e) => { if (!down) { if (e.pointerType === 'mouse') box.style.cursor = cast(e) ? 'pointer' : 'grab'; lean = ((e.clientY - box.getBoundingClientRect().top) / box.clientHeight - .5) * .12; return; } const d = e.clientX - down.l; down.l = e.clientX; down.m = Math.max(down.m, Math.hypot(e.clientX - down.x, e.clientY - down.y)); yaw += d * .009; vel = d * .009 * 60; idle = 0; };
  box.onpointerup = (e) => {
    const tap = down && down.m < 9; down = null; if (!tap) return; const h = cast(e); idle = 0; if (!h) return;
    if (h.star) { star.userData.spin = 1; LSS.tapStar(e.clientX, e.clientY); } else if (h.gift) { h.gift.userData.hop = 1; LSS.tapGift(e.clientX, e.clientY); } else { people[h.i].swing = people[h.i].pop = 1; turnTo(h.i); LSS.tapPerson(h.i, e.clientX, e.clientY); }
  };
  box.onpointercancel = () => { down = null; };

  S.cam.position.set(0, 2.9, 12.9); S.cam.lookAt(0, 1.93, 0);
  S.tick = (dt, t) => {
    idle += dt;
    if (goal !== null) { yaw += (goal - yaw) * (still ? 1 : Math.min(1, dt * 5)); if (Math.abs(goal - yaw) < .002) { goal = null; idle = -5; } }
    else if (!down) { vel *= .95; yaw += vel * dt; if (idle > 1.5 && !still) yaw += dt * .16 * Math.min(1, (idle - 1.5) / 2); }
    root.rotation.y = yaw; root.rotation.x += (lean - root.rotation.x) * .05;
    const wind = Math.min(.5, Math.abs(vel) * .1) * Math.sign(vel);
    people.forEach((p, i) => { p.swing *= 1 - dt * 1.3; p.pop *= 1 - dt * 1.8; p.g.rotation.z = Math.sin(t * 9) * p.swing * .55 + Math.sin(t * 1.4 + i) * (still ? 0 : .035) - wind; p.g.scale.setScalar(1 + p.pop * .7); p.pivot.position.y += 0; });
    star.userData.spin = (star.userData.spin || 0) * (1 - dt * 1.1); star.userData.a = (star.userData.a || 0) + dt * star.userData.spin * 18; star.rotation.y = star.userData.a + (still ? .25 : Math.sin(t * .9) * .55); star.scale.setScalar(1 + star.userData.spin * .4); halo.material.opacity = .45 + Math.sin(t * 2.2) * .1 + star.userData.spin * .5;
    blink.forEach((m, i) => { m.opacity = still ? .9 : .55 + .45 * Math.sin(t * 2.4 + i * 2.1); });
    gifts.forEach((g) => { const u = g.userData; u.hop = Math.max(0, (u.hop || 0) - dt * 1.5); const k = 1 - u.hop; g.position.y = u.y + (u.hop ? Math.sin(k * Math.PI) * .75 : 0); g.rotation.x = u.hop ? Math.sin(k * TAU) * .25 : 0; });
  };
  S.onlost = () => { document.body.classList.remove('t3'); };
  S.size(); return api;
}

/* ---------- wheel ---------- */
function makeWheel() {
  const S = new Stage($('wheel3'), 26, true), root = new THREE.Group(), disc = new THREE.Group(), W = 2; S.scene.add(root); root.add(disc);
  S.scene.environmentIntensity = .75; S.key(-3, 6, 9, 1.7, true, 4.5);
  const cast = (o, r = 1) => { o.castShadow = true; if (r) o.receiveShadow = true; return o; };
  // stand: the LIVERA chevron
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a4c28, roughness: .55 });
  for (const s of [-1, 1]) { const a = new THREE.Vector3(0, .25, -.42), b = new THREE.Vector3(s * 1.5, -3.05, -.3), leg = cast(mesh(new RoundedBoxGeometry(.3, a.distanceTo(b), .22, 3, .05), wood)); leg.position.copy(a).lerp(b, .5); leg.rotation.z = Math.atan2(b.x - a.x, a.y - b.y); root.add(leg); }
  const ground = mesh(new THREE.SphereGeometry(2.1, 48, 20), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 }), 0, -3.12, -.2); ground.scale.set(1, .09, .55); ground.receiveShadow = true; root.add(ground);
  // drum, painted face, pegs
  const drum = cast(mesh(new THREE.CylinderGeometry(W, W, .26, 96), gloss(0x14251c))); drum.rotation.x = Math.PI / 2; disc.add(drum);
  const faceM = new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .7 }), faceG = new THREE.CircleGeometry(W, 128), uv = faceG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, .5 + (uv.getX(i) - .5) * .904, .5 + (uv.getY(i) - .5) * .904);
  const face = mesh(faceG, faceM, 0, 0, .135); face.receiveShadow = true; disc.add(face);
  let pegs = null; const pegG = new THREE.CylinderGeometry(.026, .034, .16, 12), pegM = metal(GOLD, .2); pegG.rotateX(Math.PI / 2);
  // rim and bulbs
  root.add(cast(mesh(new THREE.TorusGeometry(W + .12, .135, 24, 120), gloss(RED, .22))), mesh(new THREE.TorusGeometry(W + .005, .03, 12, 120), metal(GOLD, .2), 0, 0, .13));
  const bulbG = new THREE.SphereGeometry(.052, 16, 12), bm = [0, 1].map(() => new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffc24a, roughness: .3 })), halos = [0, 1].map(() => new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffd98a, transparent: true, depthWrite: false })), haloG = new THREE.PlaneGeometry(.42, .42);
  for (let k = 0; k < 28; k++) { const a = k / 28 * TAU, x = Math.cos(a) * (W + .12), y = Math.sin(a) * (W + .12); root.add(mesh(bulbG, bm[k % 2], x, y, .13), mesh(haloG, halos[k % 2], x, y, .19)); }
  // hub
  const dome = cast(mesh(new THREE.SphereGeometry(.42, 48, 24), gloss(RED, .2), 0, 0, .13)); dome.scale.z = .5; const chev = cast(mesh(chevron(.0017, .05), metal(0xf5d583, .2), 0, 0, .315)); root.add(dome, mesh(new THREE.TorusGeometry(.42, .04, 16, 64), metal(GOLD, .18), 0, 0, .15), chev);
  // pointer
  const flap = new THREE.Group(); flap.position.set(0, W + .3, .27); const ps = new THREE.Shape(); ps.moveTo(0, -.62); ps.quadraticCurveTo(-.2, -.18, -.19, 0); ps.absarc(0, 0, .19, Math.PI, 0, true); ps.quadraticCurveTo(.2, -.18, 0, -.62);
  const arrow = cast(mesh(new THREE.ExtrudeGeometry(ps, { depth: .06, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 3 }), gloss(0x14251c, .2)), 0); const pin = mesh(new THREE.SphereGeometry(.085, 24, 16), metal(GOLD, .15), 0, 0, .09); flap.add(arrow, pin); root.add(flap);
  let tex = null, px = 0, py = 0;
  addEventListener('pointermove', (e) => { px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5; }, { passive: true });
  const fit = () => { const box = $('wheel').clientWidth || 1, half = 2.28 * S.canvas.clientHeight / box; S.cam.position.set(0, 0, half / Math.tan(13 * Math.PI / 180)); S.cam.lookAt(0, 0, 0); };
  const sz = S.size; S.size = function () { sz.call(this); fit(); };
  S.tick = (dt, t) => {
    const s = LSS.wheel; disc.rotation.z = -s.rot; flap.rotation.z = -s.kick * Math.PI / 180 * 1.3; LSS.tickWheel?.();
    const on = Math.floor(t / (s.spinning ? .1 : .5)) % 2; bm.forEach((m, i) => { const lit = still || i === on; m.emissiveIntensity = lit ? 1.5 : .12; halos[i].opacity = lit ? .55 : 0; });
    const ty = px * .3 + (still ? 0 : Math.sin(t * .7) * .07), tx = py * .16; root.rotation.y += ((s.spinning ? 0 : ty) - root.rotation.y) * .06; root.rotation.x += (tx - root.rotation.x) * .06;
  };
  S.onlost = () => document.body.classList.remove('w3');
  S.size();
  return { face(canvas, n) {
    tex?.dispose(); tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; faceM.map = tex; faceM.needsUpdate = true;
    if (pegs) disc.remove(pegs); pegs = new THREE.InstancedMesh(pegG, pegM, n); const m = new THREE.Matrix4(); for (let i = 0; i < n; i++) { const a = Math.PI / 2 - i / n * TAU; pegs.setMatrixAt(i, m.makeTranslation(Math.cos(a) * (W - .07), Math.sin(a) * (W - .07), .2)); } pegs.castShadow = true; disc.add(pegs);
  } };
}

/* ---------- gift ---------- */
function makeGift() {
  const S = new Stage($('gift3'), 28, true), root = new THREE.Group(), lid = new THREE.Group(); S.scene.add(root); S.scene.environmentIntensity = .7; S.key(-3, 8, 6, 2.2, true, 3.5);
  const wrap = paper('#c8102e', '#dd3a50'), side = wrap.clone(); side.repeat.set(2.4, 1.9); const m = new THREE.MeshPhysicalMaterial({ map: side, roughness: .42, clearcoat: .5 }), rb = ribbonMat(GOLD), sh = (o) => { o.castShadow = o.receiveShadow = true; return o; };
  const inside = new THREE.MeshStandardMaterial({ color: 0x5c0716, roughness: .9 });
  for (const [x, z, w, d] of [[0, .96, 2, .08], [0, -.96, 2, .08], [.96, 0, .08, 1.84], [-.96, 0, .08, 1.84]]) root.add(sh(mesh(new THREE.BoxGeometry(w, 1.6, d), m, x, .8, z)));
  root.add(sh(mesh(new THREE.BoxGeometry(1.9, .06, 1.9), inside, 0, .03, 0)));
  for (const [x, z, w, d] of [[0, 1.004, .34, .012], [0, -1.004, .34, .012], [1.004, 0, .012, .34], [-1.004, 0, .012, .34]]) root.add(sh(mesh(new THREE.BoxGeometry(w, 1.6, d), rb, x, .8, z)));
  const top = wrap.clone(); top.repeat.set(2.4, 2.4); lid.add(sh(mesh(new RoundedBoxGeometry(2.2, .4, 2.2, 4, .05), new THREE.MeshPhysicalMaterial({ map: top, roughness: .38, clearcoat: .6 }), 0, 0, 0)), sh(mesh(new RoundedBoxGeometry(.36, .415, 2.215, 2, .02), rb)), sh(mesh(new RoundedBoxGeometry(2.215, .415, .36, 2, .02), rb)));
  const b = bow(.95, rb); b.position.y = .2; lid.add(b); root.add(lid);
  const floor = mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: .22 }), 0, 0, 0); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.scene.add(floor);
  // light that spills out
  const beamT = canvasTex(8, 128, (x) => { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,205,90,0)'); g.addColorStop(1, 'rgba(255,205,90,.85)'); x.fillStyle = g; x.fillRect(0, 0, 8, 128); });
  const beam = mesh(new THREE.CylinderGeometry(2.1, .85, 2.7, 40, 1, true), new THREE.MeshBasicMaterial({ map: beamT, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0 }), 0, 2.75, 0), lamp = new THREE.PointLight(0xffc04a, 0, 8); lamp.position.y = 1.2; root.add(beam, lamp);
  // confetti
  const N = 170, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(.1, .15), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .5 }), N), bits = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: 0 })), pal = [GOLD, RED, PINE, 0xffffff]; for (let i = 0; i < N; i++) conf.setColorAt(i, new THREE.Color(pal[i % 4])); conf.visible = false; conf.frustumCulled = false; S.scene.add(conf);
  // medallion with the match
  const med = new THREE.Group(), fm = new THREE.MeshBasicMaterial({ toneMapped: false }), dG = new THREE.CircleGeometry(.72, 64); med.add(mesh(new THREE.CylinderGeometry(.8, .8, .1, 64).rotateX(Math.PI / 2), metal(GOLD, .2)), mesh(dG, fm, 0, 0, .056)); const bk = mesh(dG, fm, 0, 0, -.056); bk.rotation.y = Math.PI; med.add(bk, mesh(new THREE.TorusGeometry(.77, .06, 16, 64), metal(0xf3cf70, .15))); med.visible = false; S.scene.add(med);
  let yaw = -.5, vel = 0, down = null, open = -1, done = null; const o = new THREE.Object3D(), box = S.canvas;
  box.onpointerdown = (e) => { down = { l: e.clientX, x: e.clientX }; S.moved = 0; };
  addEventListener('pointermove', (e) => { if (!down) return; const d = e.clientX - down.l; down.l = e.clientX; S.moved = Math.max(S.moved, Math.abs(e.clientX - down.x)); yaw += d * .011; vel = d * .011 * 60; });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { down = null; });
  box.addEventListener('click', (e) => { if (S.moved > 9) { e.stopPropagation(); e.preventDefault(); } });
  S.cam.position.set(0, 5.1, 11.6); S.cam.lookAt(0, 2.05, 0);
  const rest = () => { open = -1; lid.position.set(0, 1.76, 0); lid.rotation.set(0, 0, 0); lid.visible = true; beam.material.opacity = lamp.intensity = 0; conf.visible = med.visible = false; root.scale.set(1, 1, 1); fm.map?.dispose(); fm.map = null; };
  rest();
  S.tick = (dt, t) => {
    if (!down) { vel *= .95; yaw += vel * dt; } root.rotation.y = yaw + (still ? 0 : Math.sin(t * .6) * .12);
    if (open < 0) { const k = still ? 9 : t % 2.8, h = k < .5 ? Math.sin(k / .5 * Math.PI) : 0; root.position.y = h * .16; root.rotation.z = k < .5 ? Math.sin(k * 38) * .035 * h : 0; lid.position.y = 1.76 + h * .05; return; }
    root.position.y = root.rotation.z = 0; open += dt; const k = open;
    if (k < .32) { const q = Math.sin(k / .32 * Math.PI); root.scale.set(1 + q * .09, 1 - q * .16, 1 + q * .09); return; }
    root.scale.set(1, 1, 1); const a = k - .32; if (!conf.visible) conf.visible = true;
    lid.position.set(a * 1.5, 1.76 + a * 6.4 - a * a * 4.2, -a * 1.5); lid.rotation.set(-a * 2.2, a * 1.2, -a * 3.4); lid.visible = a < 1.5;
    beam.material.opacity = Math.min(.8, a * 3) * (a > 1.7 ? Math.max(0, 1 - (a - 1.7) * 2) : 1); lamp.intensity = Math.min(30, a * 90);
    bits.forEach((c, i) => { c.v.y -= 6.2 * dt; c.v.multiplyScalar(1 - dt * .9); c.p.addScaledVector(c.v, dt); c.r.x += c.w * dt; c.r.y += c.w * .7 * dt; o.position.copy(c.p); o.rotation.copy(c.r); o.updateMatrix(); conf.setMatrixAt(i, o.matrix); }); conf.instanceMatrix.needsUpdate = true;
    if (a > .25) { med.visible = true; const u = back((a - .25) / .9); med.position.set(0, 1 + u * 1.75, u * .9); med.scale.setScalar(.25 + u * .8); med.rotation.y = (1 - ease((a - .25) / 1.3)) * TAU * 1.5; }
    if (a > 2.15 && done) { const f = done; done = null; f(); }
  };
  S.onlost = () => { document.body.classList.remove('g3'); done?.(); };
  S.size();
  return { rest, open(name) {
    faceTex(name, LSS.color(name), fm); fm.needsUpdate = true;
    bits.forEach((c) => { const a = Math.random() * TAU, s = 1 + Math.random() * 2.6; c.p.set(0, 1.4, 0); c.v.set(Math.cos(a) * s, 5 + Math.random() * 5, Math.sin(a) * s); c.w = 4 + Math.random() * 9; });
    open = 0; return new Promise((r) => { done = r; setTimeout(() => { if (done) { done = null; r(); } }, 5000); });
  } };
}

/* ---------- connect to the page ---------- */
const make = (cls, fn) => { try { document.body.classList.add(cls); return fn(); } catch (e) { document.body.classList.remove(cls); console.warn('3D off:', e.message); return null; } };
await document.fonts?.load('600 40px Jost').catch(() => {});
let wheel, gift;
LSS.three = {
  tree: make('t3', makeTree),
  view(v) { if (v === 'vSpin' && wheel === undefined) { wheel = make('w3', makeWheel); LSS.sendFace(); } if (v === 'vDone' && gift === undefined) gift = make('g3', makeGift); },
  face: (c, n) => wheel?.face(c, n),
  get gift() { return document.body.classList.contains('g3') ? gift : null; },
};
requestAnimationFrame(loop);
LSS.start();
