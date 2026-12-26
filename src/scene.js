// 見た目。人物（people.js）を16人並べ、試合の状態から姿勢を決める。
import * as THREE from '../vendor/three.module.min.js';
import { Body, loadPeople, makeMaterial } from './people.js';
import { surgingNow } from './sim.js';

const TEAM = 8, FRONT = 1.2, GAP = 0.95, ROPE_Y = 0.92, TAIL = FRONT + GAP * (TEAM - 1) + 0.35;
const OWN = [1, 2, 3, 1, 2, 3, 1, 4], OWN_PAINT = ['#f3f2ee', '#1c2746', '#c41d18'];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

export async function createScene(canvas, light, onProgress) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const maxRatio = Math.min(devicePixelRatio || 1, light ? 1.6 : 2); let ratio = maxRatio, shadowEvery = light ? 2 : 1, tick = 0;
  const scene = new THREE.Scene(), HAZE = 0xc9b7a4; scene.background = new THREE.Color(0xa9c4de); scene.fog = new THREE.Fog(HAZE, 14, 44);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
  scene.add(new THREE.HemisphereLight(0xdbe6ff, 0xc09a74, 1.9));
  const sun = new THREE.DirectionalLight(0xffeed2, 3.4); sun.castShadow = true; sun.shadow.mapSize.setScalar(light ? 1024 : 2048); sun.shadow.normalBias = 0.025; sun.shadow.bias = -0.0006;
  Object.assign(sun.shadow.camera, { left: -5.5, right: 5.5, top: 10, bottom: -10, near: 1, far: 34 }); scene.add(sun, sun.target);

  const pics = new THREE.TextureLoader(), names = [1, 2, 3, 4].flatMap(i => ['own' + i, 'foe' + i]);
  let a = 0, b = 0; const prog = () => onProgress?.(a * 0.8 + b * 0.2);
  const [models, ...tex] = await Promise.all([loadPeople('assets/', names, v => { a = v; prog(); }),
    ...['field.jpg', 'sand.jpg', 'sand_n.jpg', 'rope.jpg', 'rope_n.jpg'].map(f => pics.loadAsync('assets/' + f).then(t => { b += 0.2; prog(); return t; }))]);
  const [field, sand, sandN, ropeT, ropeN] = tex; for (const t of [field, sand, ropeT]) t.colorSpace = THREE.SRGBColorSpace;
  for (const t of [sand, sandN, ropeT, ropeN]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = light ? 4 : 8; }

  // ---- 背景と地面 ----
  const R = 48, sky = new THREE.Mesh(new THREE.CylinderGeometry(R, R, R * (Math.tan(0.56) + Math.tan(0.14)), 72, 1, true), new THREE.MeshBasicMaterial({ map: field, side: THREE.BackSide, fog: false, toneMapped: false }));
  field.wrapS = THREE.RepeatWrapping; field.repeat.x = -1; field.offset.x = 0; sky.rotation.y = 0; sky.position.y = 2.6 + R * (Math.tan(0.56) - Math.tan(0.14)) / 2; scene.add(sky);
  sand.repeat.set(26, 26); sandN.repeat.set(26, 26);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(100, 100).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: sand, normalMap: sandN, normalScale: new THREE.Vector2(0.8, 0.8), color: 0xf2ebe2 })); ground.receiveShadow = true; scene.add(ground);
  const decal = (w, d, x, z, draw, res = 128) => {
    const cv = document.createElement('canvas'); cv.width = Math.min(1024, w * res); cv.height = Math.min(1024, d * res); draw(cv.getContext('2d'), cv.width, cv.height);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); o.position.set(x, 0.004, z); o.receiveShadow = true; scene.add(o);
  };
  const chalk = (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, e = Math.min(1, Math.min(y, h - y) / (h * 0.3)) * Math.min(1, Math.min(x, w - x) / 6); im.data[i] = im.data[i + 1] = im.data[i + 2] = 246; im.data[i + 3] = 255 * clamp(e * (0.62 + Math.random() * 0.5) - (Math.random() < 0.10 ? 0.45 : 0)); } g.putImageData(im, 0, 0); };
  for (const z of [0, 4, -4]) decal(4.2, 0.11, 0, z, chalk, 220);
  for (let i = -3; i <= 3; i++) if (i) decal(0.5, 0.06, 1.85, i, chalk, 220);
  // 踏み荒らされた土
  decal(3, 24, 0, 0, (g, w, h) => { for (let i = 0; i < 2600; i++) { const x = w / 2 + (Math.random() + Math.random() + Math.random() - 1.5) * w * 0.42, y = Math.random() * h, l = 4 + Math.random() * 16; g.fillStyle = Math.random() < 0.6 ? `rgba(70,42,20,${0.04 + Math.random() * 0.10})` : `rgba(255,226,180,${0.03 + Math.random() * 0.07})`; g.beginPath(); g.ellipse(x, y, 2 + Math.random() * 4, l, (Math.random() - 0.5) * 0.5, 0, 7); g.fill(); } }, 90);

  // ---- 綱 ----
  const SEG = 170, RAD = 8, L = TAIL + 1.9, RR = 0.031, rg = new THREE.BufferGeometry(), rp = new Float32Array((SEG + 1) * (RAD + 1) * 3), rn = rp.slice(), ru = new Float32Array((SEG + 1) * (RAD + 1) * 2), ri = [], px = new Float32Array(SEG + 1), py = new Float32Array(SEG + 1), pz = new Float32Array(SEG + 1);
  for (let i = 0; i <= SEG; i++) for (let j = 0; j <= RAD; j++) { const k = i * (RAD + 1) + j; ru[k * 2] = j / RAD; ru[k * 2 + 1] = i / SEG * L * 2 * 3.2; if (i < SEG && j < RAD) ri.push(k, k + RAD + 1, k + 1, k + 1, k + RAD + 1, k + RAD + 2); }
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3).setUsage(THREE.DynamicDrawUsage)); rg.setAttribute('normal', new THREE.BufferAttribute(rn, 3).setUsage(THREE.DynamicDrawUsage)); rg.setAttribute('uv', new THREE.BufferAttribute(ru, 2)); rg.setIndex(ri);
  const rope = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ map: ropeT, normalMap: ropeN, side: THREE.DoubleSide })); rope.frustumCulled = false; rope.castShadow = true; rope.receiveShadow = true; scene.add(rope);
  const red = new THREE.MeshLambertMaterial({ color: 0xc8160f, side: THREE.DoubleSide }), knot = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.16, 12).rotateX(Math.PI / 2), red);
  const cloth = new THREE.PlaneGeometry(0.15, 0.42, 3, 8).rotateY(Math.PI / 2).translate(0, -0.21, 0), c0 = cloth.attributes.position.array.slice(), flag = new THREE.Mesh(cloth, red); knot.castShadow = flag.castShadow = true; scene.add(knot, flag);

  // ---- 人 ----
  const mats = {}; for (const n of names) mats[n] = makeMaterial(models[n], n[0] === 'o' ? OWN_PAINT : ['#1d3f8f', '#efece2', '#f4f1ea'], light);
  const make = (side, list) => list.map((k, i) => { const n = side + k, p = new Body(models[n], mats[n]); p.i = i; p.k = k; scene.add(p.mesh); return p; });
  const own = make('own', OWN); let foe = [], teamKey = '';
  function setTeam(opp) {
    if (teamKey === opp.id) return; teamKey = opp.id;
    for (const p of foe) { scene.remove(p.mesh); p.sk.dispose(); }
    for (let i = 1; i <= 4; i++) mats['foe' + i].userData.paint(opp.paint);
    foe = make('foe', opp.team); for (const p of foe) p.same = opp.id === 'twins';
  }

  // ---- 土ぼこりと、口の息 ----
  const PN = 150, dust = { p: new Float32Array(PN * 3), a: new Float32Array(PN * 2), v: new Float32Array(PN * 3), life: new Float32Array(PN), max: new Float32Array(PN), col: new Float32Array(PN), i: 0 };
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dust.p, 3).setUsage(THREE.DynamicDrawUsage)); dg.setAttribute('a', new THREE.BufferAttribute(dust.a, 2).setUsage(THREE.DynamicDrawUsage)); dg.setAttribute('w', new THREE.BufferAttribute(dust.col, 1).setUsage(THREE.DynamicDrawUsage));
  const dm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } },
    vertexShader: 'attribute vec2 a;attribute float w;uniform float h;varying vec2 q;void main(){q=vec2(a.y,w);vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(180.,a.x*h/-m.z);}',
    fragmentShader: 'varying vec2 q;void main(){float d=length(gl_PointCoord-.5)*2.;float s=smoothstep(1.,.0,d);gl_FragColor=vec4(mix(vec3(.80,.64,.46),vec3(1.),q.y),s*s*q.x);}' });
  const pts = new THREE.Points(dg, dm); pts.frustumCulled = false; scene.add(pts);
  function puff(x, y, z, vx, vy, vz, size, alpha, life, white = 0) { const d = dust, i = d.i = (d.i + 1) % PN; d.p.set([x, y, z], i * 3); d.v.set([vx, vy, vz], i * 3); d.a[i * 2] = size; d.a[i * 2 + 1] = alpha; d.life[i] = d.max[i] = life; d.col[i] = white; }
  const rnd = k => (Math.random() - 0.5) * k;
  function kickDust(team, f, n, pow) { for (let k = 0; k < n; k++) { const p = team[Math.floor(Math.random() * TEAM)]; puff(p.root.x + rnd(0.3), 0.08, p.root.z + f * (0.35 + rnd(0.3)), rnd(0.5) * pow, 0.35 * pow * Math.random(), f * (0.3 + Math.random() * 0.9) * pow, 0.18 + Math.random() * 0.25, 0.30, 0.6 + Math.random() * 0.7); } }

  // ---- 見た目だけの状態 ----
  const v = { slack: 0, slackV: 0, own: 0, hit: 0, fall: 0, over: 0, shake: 0, camZ: 0, near: 0, time: 0, surge: 0, brk: 0, down: 0, low: 0, heave: 0, sagF: 0, sagO: 0, ay: { own: 1.2, foe: 1.2 } };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function ropeY(r, ph = 0) {
    const g = Math.abs(r); let y = ROPE_Y;
    if (g < FRONT - 0.28) y -= v.slack * 0.46 * (1 - (g / (FRONT - 0.28)) ** 2);   // 両手の間で、綱が自重で垂れる
    else if (g > FRONT) y -= (r < 0 ? v.sagF : v.sagO) * 0.13 * Math.abs(Math.sin((g - FRONT) / GAP * Math.PI));
    y += (r < 0 ? v.sagF : v.sagO) * 0.11 * smooth((g - 0.35) / 0.55);      // 相手が立ち上がると、握った綱も持ち上がる
    y += Math.sin(v.time * 95 + r * 4 + ph) * 0.006 * clamp(1 - v.slack * 1.4) * clamp(2.4 - g);
    y = lerp(y, r < 0 ? v.ay.foe : v.ay.own, smooth((g - TAIL + 0.35) / 0.55));
    y = lerp(y, RR, smooth((g - TAIL - 0.42) / 0.8));
    return lerp(y, RR, v.down);
  }

  const P = { hip: [0, 0, 0], hands: [[0, 0, 0], [0, 0, 0]], feet: [[0, 0, 0], [0, 0, 0]], toe: [0, 0] };
  // 一人ずつの体の癖と、いまの姿勢。双子の8人だけは全員同じ
  const hash = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const wob = (t, k) => (Math.sin(t * 0.83 + k * 6.3) + Math.sin(t * 1.37 + k * 11.1) + Math.sin(t * 2.21 + k * 17.7)) / 3;   // ゆっくりした揺れ
  const LAG = ['lean', 'crouch', 'effort', 'stumble', 'fall', 'cheer', 'droop'];
  function body(p, f) {
    const k = p.same ? 5 : (f > 0 ? 40 : 3) + p.i, h = n => hash(k * 7 + n);
    return p.b = { k, h, fresh: true, q: {}, rate: 13 + h(1) * 13, amp: p.same ? 1 : 0.90 + h(2) * 0.2, feet: [0, 1].map(() => ({ w: 0, x: 0, a: 0, b: 0, t: 1, T: 0.2 })), next: h(3) * 2, turn: 0, look: 0, lookAt: h(4) * 2, wait: 0, st: 1, tw: 0, n: 0, hz: [0, 0], hand: [[0, 0, 0], [0, 0, 0]], cheer: p.same ? 0 : Math.floor(h(5) * 4), sad: p.same ? 1 : Math.floor(h(6) * 4), knee: 0.5 + h(7) * 0.7 };
  }
  // 引かれた衝撃は、前の人から後ろへ順に伝わり、よろけ方は人によって違う
  function jolt(team, pow) { for (const p of team) { const b = p.b; if (!b) continue; b.n++; const r = n => p.same ? 0.5 : hash(b.k * 3 + b.n * 5 + n); b.wait = p.same ? 0 : p.i * 0.022; b.st = 0.45 + r(1) * 1.15; b.tw = (r(2) - 0.5) * 0.7 * pow; } }

  function person(p, f, pos, Q0) {
    const { i } = p, tail = i === TEAM - 1, side = i % 2 ? 1 : -1, J = p.r.J, H = J.hips[1], same = p.same, b = p.b || body(p, f), t = v.time, dt = dtNow, k1 = b.k * 0.37;
    p.root.s = tail || same ? 1 : 1 + ((i * 37) % 7 - 3) * 0.008; const s = p.root.s;
    const r0 = -f * (FRONT + GAP * i + (tail ? 0.35 : 0)); p.root.f = f; p.root.x = side * (tail ? 0.27 : 0.25); p.root.z = r0 + pos;
    // 体の大きな動きは少しずつ遅れてついていく。肩と口（吸う合図）は、全員すぐに動く
    b.wait = Math.max(0, b.wait - dt); const q = b.q, kf = 1 - Math.exp(-dt * (b.wait > 0 ? 2 : b.rate));
    for (const n of LAG) { const to = Q0[n] * (n === 'stumble' ? b.st : n === 'lean' || n === 'crouch' ? b.amp : 1); q[n] = b.fresh ? to : q[n] + (to - q[n]) * (n === 'cheer' || n === 'droop' ? 1 - Math.exp(-dt * (3 + b.knee * 6)) : kf); }
    const Q = { ...Q0, ...q }; Q.fall *= same ? 1 : 0.62 + 0.38 * smooth(b.h(8) * 2);                     // 尻もちをつく人と、片ひざで残る人
    const quiet = 1 - Math.max(Q.cheer, Q.droop), w = same ? 0 : b.h(9), tr = Q.tremble ? Math.sin(t * (54 + b.h(10) * 16) + i * 2) * 0.006 * Q.tremble : 0;
    // 掛け声に合わせた引きの波。少しずつずれる
    const beat = Math.max(0, Math.sin(t * (f > 0 ? 5.6 : 6.8) - (same ? 0 : i * 0.16 + b.h(11) * 0.9))) ** 2 * Q.effort * quiet, ropeSide = -side * f;
    const heave = beat * (f > 0 ? 0.05 : 0.10), sway = wob(t, k1) * 0.035 * quiet; b.tw *= Math.exp(-dt * 3.2);
    const style = b.cheer, hop = Q.cheer && style !== 2 ? Math.max(0, Math.sin(t * (6.3 + b.h(12) * 1.8) + b.k)) * (0.07 + 0.10 * b.knee) * Q.cheer : 0, squat = Q.droop * (b.sad === 3 ? 1 : 0);
    const lean = Q.lean + heave + sway * 0.6, crouch = Math.max(0, Q.crouch + beat * 0.14 + wob(t * 1.3, k1 + 3) * 0.07 * quiet + squat * 1.7 + (hop < 0.02 ? 0.22 * Q.cheer * (style === 2 ? 0.3 : 1) : 0));

    // ---- 足：踏んだら動かさず、体から離れすぎたら1歩ずつ踏みかえる ----
    const want = e => 0.03 + 0.34 * lean + (e === (b.k & 1) ? -0.11 : 0.11) * (0.6 + Q.lean) + (e ? -0.02 : 0.02), toW = z => p.root.z + f * s * z, toL = z => (z - p.root.z) * f / s;
    const err = [0, 1].map(e => { const F = b.feet[e]; if (b.fresh || Math.abs(toL(F.w) - want(e)) > 1.2) { F.w = toW(want(e)); F.t = 1; } return toL(F.w) - want(e); });
    const go = (e, extra = 0) => { const F = b.feet[e]; b.n++; F.a = F.w; F.b = toW(want(e) + (same ? 0 : (hash(b.k + b.n * 3.1) - 0.5) * 0.07)) + extra; F.x0 = F.x; F.x1 = same ? 0 : (hash(b.k + b.n * 5.3) - 0.5) * 0.07; F.t = 0; F.T = clamp(0.26 - Math.abs(err[e]) * 0.18, 0.13, 0.26); };
    const vel = b.fresh ? 0 : (p.root.z - b.z) / Math.max(dt, 1e-3); b.z = p.root.z; b.next -= dt;
    if (Q.fall < 0.3 && hop < 0.02 && b.feet[0].t >= 1 && b.feet[1].t >= 1) {
      const e = Math.abs(err[0]) > Math.abs(err[1]) ? 0 : 1;
      if (Math.abs(err[e]) > 0.15) go(e, vel * 0.16); else if (b.next < 0) { b.next = 1.1 + hash(b.k + b.n) * 2.4; if (quiet > 0.5) go(b.n & 1); }        // 時々、足場を固めなおす
    }
    let lifted = 0, carry = 0; const lift = [0, 0];
    for (let e = 0; e < 2; e++) {
      const F = b.feet[e]; if (F.t < 1) { F.t = Math.min(1, F.t + dt / F.T); const u = smooth(F.t); F.w = lerp(F.a, F.b, u); F.x = lerp(F.x0, F.x1, u); lift[e] = Math.sin(F.t * Math.PI); lifted += (e ? -1 : 1) * lift[e]; if (F.t >= 1 && Math.abs(F.b - F.a) > 0.16 && Math.random() < 0.6) puff(p.root.x + (e ? -0.13 : 0.13) * f, 0.05, F.w, rnd(0.3), 0.18, f * 0.25, 0.16, 0.22, 0.6); }
      let l = toL(F.w); const c = clamp(l, want(e) - 0.40, want(e) + 0.40); if (c !== l) { F.w = toW(c); if (F.t < 1) { F.a = F.b = F.w; } if (Math.random() < dt * 14) puff(p.root.x + rnd(0.3), 0.05, F.w, rnd(0.4), 0.25, f * 0.5, 0.2, 0.28, 0.7); l = c; }   // 引きずられて、足がすべる
      if (hop > 0.02) { F.w += (toW(want(e)) - F.w) * (1 - Math.exp(-dt * 12)); l = toL(F.w); }
      const Fp = P.feet[e], sg = e ? -1 : 1; Fp[0] = sg * (0.13 + 0.05 * Q.crouch + 0.04 * squat) + F.x; Fp[1] = J.footL[1] + lift[e] * (0.05 + 0.05 * b.knee) + hop * (e === (b.k & 1) ? 1 : 0.86) + 0.03 * Q.lean * (e ? 0 : 1); Fp[2] = lerp(l, 0.42 + (e ? 0 : 0.12) - 0.25 * (1 - Q.fall), Q.fall);
      P.toe[e] = 0.10 + 0.42 * Q.lean * (e ? 0.6 : 1) * (1 - lift[e]) - 0.25 * lift[e] * clamp(1 - Q.lean) + 0.7 * Q.fall - (hop > 0.02 ? 0.5 * Q.cheer : 0); carry += (l - want(e)) / 2;
    }
    // ---- 腰と上体：残った足のほうへ体重が移り、足に少し遅れてついていく ----
    P.hip[0] = clamp(-lifted, -1, 1) * 0.035 + wob(t * 0.9, k1 + 7) * 0.022 * quiet; P.hip[1] = lerp(H * (1 - 0.30 * crouch), 0.14 + 0.10 * (1 - Q.fall), Q.fall) + hop + tr - Math.abs(lifted) * 0.012; P.hip[2] = lerp(-0.08 - 0.52 * lean + sway + clamp(carry, -0.25, 0.25) * 0.42, -0.42, Q.fall) - squat * 0.12;
    P.lean = lerp(0.95 * lean + sway * 1.2 - clamp(carry, -0.3, 0.3) * 0.30, 0.75, Q.fall) + (w - 0.5) * 0.09; P.curl = lerp(0.30 * Q.effort + 0.05 + beat * 0.10, 0.45, Q.fall) - 0.22 * Math.max(0, Q.raise) + Q.droop * [0.75, 1.0, 0.1, 0.85][b.sad];
    P.twist = ropeSide * -0.10 * (1 - Q.cheer) * Q.grip + b.tw * quiet + wob(t * 1.1, k1 + 5) * 0.07 * quiet + (Q.cheer ? Math.sin(t * 3 + b.k) * 0.14 * Q.cheer : 0); P.raise = 0.085 * Q.raise + tr * 1.5; P.puff = 0.20 * Math.max(0, Q.raise); P.reach = 0.05 * Q.effort - 0.03 * beat + 0.06 * Q.stumble;
    // 顔：相手を見たり、足もとや横の仲間を見たりする
    b.lookAt -= dt; if (b.lookAt < 0) { b.n++; b.lookAt = 0.9 + hash(b.k + b.n * 2.3) * 2.8; b.look = same ? 0 : (hash(b.k + b.n * 1.7) - 0.5) * (Q.cheer || Q.droop ? 1.1 : f > 0 ? 0.34 : 0.6); } b.turn += (b.look - b.turn) * (1 - Math.exp(-dt * 5));
    P.head = lerp(P.lean * 0.45, 0.30, Math.max(0, Q.raise)) + Q.effort * (0.10 + 0.22 * v.surge * (f > 0 ? 1 : 0)) + beat * 0.12 - [0.55, 0.25, -0.30, 0.65][b.sad] * Q.droop - 0.25 * Q.stumble + tr * 3 + wob(t * 1.6, k1 + 9) * 0.06 * quiet; P.turn = b.turn;
    P.mouth = clamp(Q.mouth + tr * 4); P.elbow = null;
    P.grip = Q.grip > 0.5;
    for (let e = 0; e < 2; e++) {
      const sg = e ? -1 : 1, h = P.hands[e], c = b.hand[e];
      if (P.grip) {
        // 手は綱をつかんだまま。体が動いてもすぐには滑らず、腕が伸び縮みする
        const zl = (P.hip[2] - Math.sin(P.lean - P.curl * 0.5) * 0.5) * s + (e === (ropeSide > 0 ? 0 : 1) ? 0.27 : 0.45) - 0.24 * clamp(1 - Q.lean * 1.6) + 0.05 * Q.stumble; b.hz[e] = b.fresh ? zl : clamp(b.hz[e] + (zl - b.hz[e]) * (1 - Math.exp(-dt * 5)), zl - 0.10, zl + 0.10);
        h[0] = -p.root.x * f / s; h[1] = ropeY(r0 + f * b.hz[e]) / s; h[2] = b.hz[e] / s; c[0] = h[0]; c[1] = h[1]; c[2] = h[2]; continue;
      }
      let to; const beatC = Math.sin(t * (7 + b.h(13) * 3) + b.k + e * 0.4);
      if (Q.cheer > 0.3) {
        if (style === 0 || style === 2) { to = [sg * (0.30 + 0.07 * b.knee + 0.05 * beatC), J.neck[1] + 0.44 + hop + 0.03 * beatC, 0.08]; P.elbow = [sg, -0.1, 0.2]; }                        // 両手を上げる
        else if (style === 1) { to = e === (b.k & 1) ? [sg * 0.26, J.neck[1] + 0.30 + 0.14 * beatC + hop, 0.16] : [sg * 0.30, H * 1.12 + hop, 0.16]; P.elbow = [sg, -0.4, -0.1]; }              // こぶしを突き上げる
        else { to = [sg * (0.05 + 0.09 * Math.max(0, beatC)), J.neck[1] + 0.02 + hop, 0.36]; P.elbow = [sg, -0.6, 0]; }                                                                    // 手をたたく
      } else if (Q.droop > 0.3 && b.sad === 1) { to = [sg * 0.17, H * 0.62, 0.30]; P.elbow = [sg, 0.1, -0.2]; }                      // ひざに手をつく
      else if (Q.droop > 0.3 && b.sad === 2) { to = [sg * 0.13, J.neck[1] + 0.24, 0.02]; P.elbow = [sg, 0.2, 0.3]; }                  // 頭をかかえる
      else { to = [sg * 0.24, H * 0.80 + sway, 0.18]; P.elbow = [sg, 0, -0.6]; }
      const kh = 1 - Math.exp(-dt * 11); for (let n = 0; n < 3; n++) h[n] = c[n] = c[n] + (to[n] - c[n]) * kh;
    }
    b.fresh = false;
    p.pose(P);
    if (tail) { const m = p.sk.boneMatrices, k = 7 * 16, q = J.uarmL; v.ay[f > 0 ? 'foe' : 'own'] = lerp(v.ay[f > 0 ? 'foe' : 'own'], clamp((m[k + 1] * q[0] + m[k + 5] * q[1] + m[k + 9] * q[2]) / 2 + m[k + 13] + 0.02, 0.9, 1.5), 0.3); }
    // 口もと（世界の座標）
    if (Q0.breath) { const m = p.sk.boneMatrices, k = 4 * 16, q = [J.jaw[0], J.jaw[1] - 0.02, J.jaw[2] + 0.11]; Q0.breath((m[k] * q[0] + m[k + 4] * q[1] + m[k + 8] * q[2]) / 2 + m[k + 12], (m[k + 1] * q[0] + m[k + 5] * q[1] + m[k + 9] * q[2]) / 2 + m[k + 13], (m[k + 2] * q[0] + m[k + 6] * q[1] + m[k + 10] * q[2]) / 2 + m[k + 14], i); }
  }

  const base = { lean: 0, crouch: 0, raise: 0, tremble: 0, stumble: 0, fall: 0, mouth: 0, cheer: 0, droop: 0, effort: 0, grip: 1, breath: null };
  const Qo = { ...base }, Qf = { ...base };
  let mode = 'title', wasInh = false, exhale = 0, dtNow = 0;

  function frame(m, dt, view) {
    dt = Math.min(dt, 0.1); dtNow = dt; v.time += dt; mode = view;
    const ease = (k, to, sp) => { v[k] += (to - v[k]) * (1 - Math.exp(-dt * sp)); };
    const demo = view === 'title' || view === 'how', f = m.foe, live = !m.over, going = demo || m.t >= 0, yank = v.hit;
    const pull = live && going && !f.broken;
    // 吸う：0.13秒で肩が上がりきり、終わりの0.2秒で下がる。力を入れている間は少しずつ下がる
    let up = 0;
    if (pull && f.inhaling) up = (f.since < 0.13 ? Math.sin(f.since / 0.13 * Math.PI / 2) : 1 - smooth((f.since - f.inhale + 0.18) / 0.18)) * (f.deep ? 1.35 : 1);
    const real = up, trick = pull && f.feint >= 0 ? Math.sin(clamp(f.feint / 0.4) * Math.PI) : 0;       // ふり：肩と口だけ動き、綱はたるまない
    const shout = pull && m.opp.shout && !f.inhaling && !f.surging ? Math.max(0, Math.sin((f.since / m.opp.shout) * Math.PI * 2 - 0.6)) ** 2 : 0;
    const surge = !demo && live && surgingNow(m); up = Math.max(up, trick * 0.72);
    const sink = !f.inhaling && pull ? smooth(f.since / f.firm) : 0;

    ease('own', m.held ? 1 : 0, 14); ease('hit', 0, 4.2); ease('fall', m.slip > 0.4 ? 1 : 0, m.slip > 0.4 ? 11 : 6); ease('low', m.low ? 1 : 0, 12); ease('heave', 0, 5); ease('surge', surge ? 1 : 0, 9); ease('brk', f.broken > 0 && live ? 1 : 0, f.broken > 0 ? 14 : 5);
    ease('over', m.over ? 1 : 0, 4); ease('shake', surge ? 0.35 : 0, 8); v.down = m.over ? smooth(v.over * 1.1) : 0; ease('near', !demo && live && (m.brink || m.last) ? 1 : 0, 2);
    const want = !going ? 0.10 : clamp(real) * (1 - clamp(yank * 2));                            // たるみ。引いたら張る
    for (let k = 0, h = dt / 4; k < 4; k++) { v.slackV += ((want - v.slack) * 700 - v.slackV * 34) * h; v.slack += v.slackV * h; }
    v.sagF = v.slack; v.sagO = 0;

    const win = m.over && m.result === 'win' ? v.over : 0, lose = m.over && m.result === 'lose' ? v.over : 0, tired = clamp((m.cfg.tiredBelow - m.breath) / m.cfg.tiredBelow), on = 1 - v.over;
    Qo.lean = (0.48 + 0.40 * v.own + 0.32 * yank + 0.10 * v.surge + 0.30 * v.heave - 0.10 * v.low) * on; Qo.crouch = (0.92 - 0.12 * v.own + 0.62 * v.low - 0.45 * v.heave) * on; Qo.effort = v.own * on; Qo.fall = v.fall; Qo.tremble = live ? tired * 1.8 + v.own * 0.5 : 0; Qo.stumble = v.surge * (1 - v.own) * 0.8;
    Qo.raise = live && !m.held && going ? 0.45 * (0.5 + 0.5 * Math.sin(v.time * 6)) * clamp(1.35 - m.breath) : 0; Qo.mouth = Math.max(win * 0.6, tired * 0.6, v.fall * 0.6); Qo.cheer = win; Qo.droop = lose; Qo.grip = m.over && v.over > 0.15 ? 0 : 1;
    Qf.lean = Math.max(-0.25, (going ? lerp(0.86 + 0.24 * v.surge - 0.05 * sink, 0.10, clamp(up)) : 0.35) * on - 0.62 * yank - 0.5 * v.brk);
    Qf.crouch = lerp(0.86, 0.22, clamp(up)) * on + 0.15 * v.brk; Qf.raise = pull ? up - 0.45 * sink : 0; Qf.effort = pull ? 1 - clamp(up) : 0; Qf.mouth = Math.max(clamp(up), shout, v.surge, v.brk * 0.7, lose * 0.6);
    Qf.stumble = clamp(yank * 1.4 + v.brk); Qf.tremble = pull ? 0.35 + sink * 0.8 + v.surge : 0; Qf.cheer = lose; Qf.droop = win; Qf.grip = m.over && v.over > 0.15 ? 0 : 1;

    // 息：力を入れている間は少しずつ吐き、吸う時は口へ吸い込まれる
    const start = f.inhaling && pull && !wasInh; wasInh = f.inhaling && pull; exhale += dt; const ex = pull && !f.inhaling && exhale > 0.16; if (ex) exhale = 0;
    Qf.breath = start || ex ? (x, y, z, i) => {
      if (i > 4) return;
      if (start) for (let k = 0; k < 5; k++) { const dx = rnd(0.5), dy = rnd(0.3), dz = 0.28 + Math.random() * 0.2; puff(x + dx, y + dy, z + dz, -dx * 3.6, -dy * 3.6 + 0.05, -dz * 3.6, 0.10, 0.5, 0.27, 1); }
      else if (Math.random() < 0.5) puff(x, y, z + 0.04, rnd(0.1), 0.05, 0.4, 0.07, 0.16 + shout * 0.3, 0.4, 1);
    } : null;

    for (let i = 1; i <= 4; i++) { mats['own' + i].userData.strain(Math.max(Qo.effort, v.surge * 0.8, tired * 0.7) * on); mats['foe' + i].userData.strain(clamp(Qf.effort * (0.65 + 0.5 * sink) + v.surge * 0.5)); }
    for (const p of foe) person(p, 1, m.pos, Qf);
    for (const p of own) person(p, -1, m.pos, Qo);
    if (surge && Math.random() < dt * 30) kickDust(foe, 1, 1, 1);
    if (m.held && live && Math.random() < dt * 9) kickDust(own, -1, 1, 0.7);

    drawRest(m, dt, yank);
    // ---- カメラ ----
    ease('camZ', m.pos * 0.72, 5);
    const sk = calm ? 0 : v.shake * 0.035, w = smooth(win * 1.05), n = calm ? 0 : v.near * 0.35, X = Math.sin(v.time * 47) * sk, Y = Math.cos(v.time * 41) * sk, c = wide ? cam.wide : cam.tall, up2 = demo ? c.title : 0;
    camera.position.set(lerp(c.x - n * 0.5, 2.5, w) + X, lerp(c.y - n * 0.5, 1.75, w) + Y, lerp(c.z - n + v.camZ, m.pos - 1.9, w));
    camera.lookAt(lerp(c.lx, 0.1, w), lerp(c.ly + up2, wide ? 0.8 : 0.35, w), lerp(c.lz + v.camZ, m.pos + 3.0, w));
    const cz = lerp(-1.5 + v.camZ, m.pos + 4, w); camera.up.set(0, 1, 0); sun.target.position.set(0, 0, cz); sun.position.set(9, 13, 4.5 + cz);
    if (tick++ % shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }

  function drawRest(m, dt, yank) {
    // 綱の形
    for (let i = 0; i <= SEG; i++) { const r = (i / SEG * 2 - 1) * L; px[i] = Math.sin(v.time * 80 + r * 3) * 0.003 * (1 - v.slack) * (1 - v.down); py[i] = ropeY(r, 1); pz[i] = r + m.pos; }
    for (let i = 0; i <= SEG; i++) {
      const q = Math.max(0, i - 1), n = Math.min(SEG, i + 1), dy = py[n] - py[q], dz = pz[n] - pz[q], l = Math.hypot(dy, dz), ny = dz / l, nz = -dy / l;
      for (let j = 0; j <= RAD; j++) { const e = j / RAD * 6.28319, c = Math.cos(e), s = Math.sin(e), k = (i * (RAD + 1) + j) * 3; rn[k] = c; rn[k + 1] = s * ny; rn[k + 2] = s * nz; rp[k] = px[i] + c * RR; rp[k + 1] = py[i] + s * ny * RR; rp[k + 2] = pz[i] + s * nz * RR; }
    }
    rg.attributes.position.needsUpdate = rg.attributes.normal.needsUpdate = true;
    const fy = ropeY(0); knot.position.set(0, fy, m.pos); flag.position.set(0, fy - 0.03, m.pos); flag.visible = v.down < 0.6;
    const ca = cloth.attributes.position.array; for (let k = 0; k < ca.length; k += 3) { const d = -c0[k + 1] / 0.42; ca[k] = c0[k] + Math.sin(v.time * 4.2 - d * 3.4) * 0.035 * d; ca[k + 2] = c0[k + 2] + Math.sin(v.time * 3 - d * 2) * 0.03 * d - yank * 0.22 * d; } cloth.attributes.position.needsUpdate = true;

    for (let i = 0; i < PN; i++) { if (dust.life[i] <= 0) { dust.a[i * 2] = 0; continue; } const q = dust.life[i] -= dt, wht = dust.col[i], k = i * 3, drag = wht ? 1 : Math.exp(-dt * 2.6); for (let c = 0; c < 3; c++) { dust.v[k + c] *= drag; dust.p[k + c] += dust.v[k + c] * dt; } dust.a[i * 2] *= 1 + dt * (wht ? 0.6 : 1.5); dust.a[i * 2 + 1] *= Math.exp(-dt * (wht ? 2.2 : 2.6)); if (q <= 0) dust.a[i * 2] = 0; }
    dg.attributes.position.needsUpdate = dg.attributes.a.needsUpdate = dg.attributes.w.needsUpdate = true;

  }


  // ---- ふたりで対戦：どちらの組も人が動かす。画面を2つに分け、それぞれの側から描く ----
  const D = [0, 1].map(() => ({ own: 0, low: 0, heave: 0, fall: 0, hit: 0, up: 0, was: false, ex: 0 }));
  function duelPose(q, s, d, m, dt, f, won, lost, rope) {
    const e = (k, to, sp) => { s[k] += (to - s[k]) * (1 - Math.exp(-dt * sp)); }, live = !m.over && m.t >= 0, on = 1 - v.over;
    e('own', q.held ? 1 : 0, 14); e('low', q.low ? 1 : 0, 12); e('heave', 0, 5); e('hit', 0, 4.2); e('fall', q.slip > 0.4 ? 1 : 0, q.slip > 0.4 ? 11 : 6);
    // 離した瞬間に肩が上がって口が開き、ねらい目が過ぎると低く構えなおす
    const inh = live && !q.held && !q.slip, up = inh ? (q.since < 0.13 ? Math.sin(q.since / 0.13 * Math.PI / 2) : 1 - 0.68 * smooth((q.since - 0.55) / 0.3)) : 0; s.up += (up - s.up) * (1 - Math.exp(-dt * (up > s.up ? 40 : 16)));
    const u = clamp(s.up), tired = clamp((m.cfg.tiredBelow - q.breath) / m.cfg.tiredBelow);
    d.lean = Math.max(-0.25, (live ? lerp(0.86 + 0.32 * s.heave - 0.10 * s.low, 0.10, u) : 0.40) * on - 0.62 * s.hit); d.crouch = Math.max(0, lerp(0.84, 0.22, u) + 0.62 * s.low - 0.45 * s.heave) * on; d.raise = live ? u - (q.held ? 0.3 : 0) : 0; d.effort = live ? s.own * on : 0.2 * on;
    d.mouth = Math.max(u, tired * 0.6, s.fall * 0.6, won * 0.6); d.fall = s.fall; d.stumble = clamp(s.hit * 1.4); d.tremble = live ? tired * 1.8 + s.own * 0.5 : 0; d.cheer = won; d.droop = lost; d.grip = m.over && v.over > 0.15 ? 0 : 1;
    const start = inh && !s.was; s.was = inh; s.ex += dt; const ex = live && q.held && s.ex > 0.16; if (ex) s.ex = 0;
    d.breath = start || ex ? (x, y, z, i) => { if (i > 4) return;
      if (start) for (let k = 0; k < 5; k++) { const dx = rnd(0.5), dy = rnd(0.3), dz = f * (0.28 + Math.random() * 0.2); puff(x + dx, y + dy, z + dz, -dx * 3.6, -dy * 3.6 + 0.05, -dz * 3.6, 0.10, 0.5, 0.27, 1); }
      else if (Math.random() < 0.5) puff(x, y, z + 0.04 * f, rnd(0.1), 0.05, 0.4 * f, 0.07, 0.16, 0.4, 1); } : null;
    return clamp(s.up) * (1 - clamp(s.hit * 2));
  }
  function frameDuel(m, dt) {
    dt = Math.min(dt, 0.1); dtNow = dt; v.time += dt;
    const ease = (k, to, sp) => { v[k] += (to - v[k]) * (1 - Math.exp(-dt * sp)); }, result = m.over && m.result;
    ease('over', m.over ? 1 : 0, 4); ease('shake', 0, 8); v.down = m.over ? smooth(v.over * 1.1) : 0; v.surge = 0;
    const w = [result === 'win' ? v.over : 0, result === 'lose' ? v.over : 0];
    const so = duelPose(m.p[0], D[0], Qo, m, dt, -1, w[0], w[1]), sf = duelPose(m.p[1], D[1], Qf, m, dt, 1, w[1], w[0]), sag = m.t < 0 ? 0.10 : Math.max(so, sf);
    for (let k = 0, h = dt / 4; k < 4; k++) { v.slackV += ((sag - v.slack) * 700 - v.slackV * 34) * h; v.slack += v.slackV * h; }
    v.sagO = so; v.sagF = sf;
    for (let i = 1; i <= 4; i++) { mats['own' + i].userData.strain(D[0].own * (1 - v.over)); mats['foe' + i].userData.strain(D[1].own * (1 - v.over)); }
    for (const p of foe) person(p, 1, m.pos, Qf);
    for (const p of own) person(p, -1, m.pos, Qo);
    if (!m.over) { if (m.p[0].held && Math.random() < dt * 9) kickDust(own, -1, 1, 0.7); if (m.p[1].held && Math.random() < dt * 9) kickDust(foe, 1, 1, 0.7); }
    drawRest(m, dt, D[1].hit - D[0].hit);
    ease('camZ', m.pos * 0.72, 5);
    sun.target.position.set(0, 0, v.camZ); sun.position.set(9, 13, v.camZ);            // 光は真横から。どちらの側も同じ明るさ
    if (tick++ % shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    const W = innerWidth, H = innerHeight, tall = H >= W, vw = tall ? W : W / 2, vh = tall ? H / 2 : H, c = vw / vh > 0.9 ? cam.wide : cam.tall, sk = calm ? 0 : v.shake * 0.035, X = Math.sin(v.time * 47) * sk, Y = Math.cos(v.time * 41) * sk;
    camera.aspect = vw / vh; camera.fov = c.fov; camera.updateProjectionMatrix(); renderer.setScissorTest(true); dm.uniforms.h.value = vh * ratio * 1.2;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1; camera.up.set(0, i && tall ? -1 : 1, 0); camera.position.set(s * (c.x + X), c.y + Y, s * c.z + v.camZ); camera.lookAt(s * c.lx, c.ly, s * c.lz + v.camZ);
      const x = !tall && i ? vw : 0, y = tall && !i ? 0 : tall ? vh : 0; renderer.setViewport(x, y, vw, vh); renderer.setScissor(x, y, vw, vh); renderer.render(scene, camera);
    }
  }
  function endDuel() { renderer.setScissorTest(false); camera.up.set(0, 1, 0); resize(); }

  const cam = { tall: { x: 1.35, y: 2.7, z: 4.55, lx: -0.27, ly: 0.64, lz: -0.9, title: 0.28, fov: 45 }, wide: { x: 2.3, y: 2.0, z: 3.7, lx: -0.1, ly: 0.8, lz: -0.9, title: 0.15, fov: 38 } }; let wide = false;
  function resize() {
    const w = innerWidth, h = innerHeight; if (!w || !h) return; wide = w / h > 0.9;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); dm.uniforms.h.value = h * ratio * 1.2;
    camera.aspect = w / h; camera.fov = (wide ? cam.wide : cam.tall).fov; camera.updateProjectionMatrix();
  }
  resize();

  // もたつく端末では、画素数、影の回数の順に下げる
  let slow = 0, seen = 0;
  function pace(ms) {
    if (ms > 200) return; seen++; if (ms > 21) slow++; if (seen < 45) return;
    if (slow > 18) { if (ratio > 1) { ratio = Math.max(1, ratio * 0.8); resize(); } else if (shadowEvery < 3) shadowEvery++; else if (ratio > 0.7) { ratio = 0.7; resize(); } else if (sun.castShadow) sun.castShadow = false; }
    seen = slow = 0;
  }

  return {
    people: () => ({ own, foe }), frame, frameDuel, endDuel, resize, pace, renderer, cam, setTeam, v,
    kickDuel(e) {
      const side = e.p ? foe : own, other = e.p ? own : foe, f = e.p ? 1 : -1;
      if (e.gain) { const won = e.gain > 0; jolt(won ? other : side, 1); jolt(won ? side : other, 0.4); }
      if (e.gain > 0) { D[1 - e.p].hit = { perfect: 1, start: 0.6 }[e.type] ?? 0.55; v.shake = D[1 - e.p].hit * 1.2; D[e.p].heave = e.type === 'start' ? 0.4 : 0.8; kickDust(side, f, 12, 1.5); kickDust(other, -f, 8, 1.3); }
      if (e.type === 'firm' || e.type === 'fooled') D[e.p].heave = 0.7;
      if (e.type === 'slip') { v.shake = 0.9; kickDust(side, f, 22, 1.6); }
    },
    kick(e) {
      if (e.gain) { jolt(e.gain > 0 ? foe : own, 1); jolt(e.gain > 0 ? own : foe, 0.4); }
      if (e.type === 'heave') v.heave = 1;
      if (e.gain > 0) { v.hit = { perfect: 1, start: 0.7, break: 1.25 }[e.type] ?? 0.55; v.shake = v.hit * 1.2; kickDust(own, -1, e.type === 'break' ? 26 : 12, 1.5); kickDust(foe, 1, e.type === 'break' ? 26 : 8, 1.3); }
      if (e.type === 'slip') { v.shake = 0.9; kickDust(own, -1, 22, 1.6); } if (e.type === 'surge') { v.shake = 0.8; kickDust(foe, 1, 18, 1.6); }
    },
    reset() { for (const d of D) for (const k in d) d[k] = 0; v.sagF = v.sagO = 0; for (const k of ['hit', 'fall', 'over', 'shake', 'slack', 'slackV', 'own', 'camZ', 'near', 'surge', 'brk', 'down', 'low', 'heave']) v[k] = 0; for (const p of [...own, ...foe]) p.b = null; },
  };
}
