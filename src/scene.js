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
  const v = { slack: 0, slackV: 0, own: 0, hit: 0, fall: 0, over: 0, shake: 0, camZ: 0, near: 0, time: 0, surge: 0, brk: 0, down: 0, low: 0, heave: 0, ay: { own: 1.2, foe: 1.2 } };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function ropeY(r, ph = 0) {
    const g = Math.abs(r); let y = ROPE_Y;
    if (g < FRONT - 0.28) y -= v.slack * 0.46 * (1 - (g / (FRONT - 0.28)) ** 2);   // 両手の間で、綱が自重で垂れる
    else if (r < 0 && g > FRONT) y -= v.slack * 0.13 * Math.abs(Math.sin((g - FRONT) / GAP * Math.PI));
    if (r < 0) y += v.slack * 0.11 * smooth((g - 0.35) / 0.55);      // 相手が立ち上がると、握った綱も持ち上がる
    y += Math.sin(v.time * 95 + r * 4 + ph) * 0.006 * clamp(1 - v.slack * 1.4) * clamp(2.4 - g);
    y = lerp(y, r < 0 ? v.ay.foe : v.ay.own, smooth((g - TAIL + 0.35) / 0.55));
    y = lerp(y, RR, smooth((g - TAIL - 0.42) / 0.8));
    return lerp(y, RR, v.down);
  }

  const P = { hip: [0, 0, 0], hands: [[0, 0, 0], [0, 0, 0]], feet: [[0, 0, 0], [0, 0, 0]], toe: [0, 0] };
  function person(p, f, pos, Q) {
    const { i } = p, tail = i === TEAM - 1, side = i % 2 ? 1 : -1, J = p.r.J, H = J.hips[1], same = p.same;
    p.root.s = tail || same ? 1 : 1 + ((i * 37) % 7 - 3) * 0.008; const s = p.root.s;
    const r0 = -f * (FRONT + GAP * i + (tail ? 0.35 : 0)); p.root.f = f; p.root.x = side * (tail ? 0.27 : 0.25); p.root.z = r0 + pos;
    const w = same ? 0 : (i * 1.7) % 1, t = v.time, tr = Q.tremble ? Math.sin(t * 62 + i * 2) * 0.007 * Q.tremble : 0, sway = Math.sin(t * 5.2 + (same ? 0 : i * 0.5)) * 0.018 * Q.effort;
    const hop = Q.cheer ? Math.abs(Math.sin(t * 7.5 + i * 0.8)) * 0.12 * Q.cheer : 0, ropeSide = -side * f;   // 自分から見て、綱がある側
    P.hip[0] = 0; P.hip[1] = lerp(H * (1 - 0.30 * Q.crouch), 0.14, Q.fall) + hop + tr; P.hip[2] = lerp(-0.08 - 0.52 * Q.lean + sway, -0.42, Q.fall);
    P.lean = lerp(0.95 * Q.lean + sway * 1.5, 0.75, Q.fall) + (w - 0.5) * 0.08; P.curl = lerp(0.30 * Q.effort + 0.05, 0.45, Q.fall) - 0.22 * Math.max(0, Q.raise) + Q.droop * 0.75;
    P.twist = ropeSide * -0.10 * (1 - Q.cheer) * Q.grip; P.raise = 0.085 * Q.raise + tr * 1.5; P.puff = 0.20 * Math.max(0, Q.raise); P.reach = 0.05 * Q.effort + 0.06 * Q.stumble;
    P.head = lerp(P.lean * 0.45, 0.30, Math.max(0, Q.raise)) + Q.effort * (0.10 + 0.22 * v.surge * (f > 0 ? 1 : 0)) - 0.55 * Q.droop - 0.25 * Q.stumble + tr * 3; P.turn = (w - 0.5) * 0.18 * (1 - Q.cheer);
    P.mouth = clamp(Q.mouth + tr * 4); P.elbow = null;
    P.grip = Q.grip > 0.5;
    for (let e = 0; e < 2; e++) {
      const sg = e ? -1 : 1, h = P.hands[e];
      if (P.grip) { const zl = (P.hip[2] - Math.sin(P.lean - P.curl * 0.5) * 0.5) * s + (e === (ropeSide > 0 ? 0 : 1) ? 0.27 : 0.45) - 0.24 * clamp(1 - Q.lean * 1.6) + 0.05 * Q.stumble; h[0] = -p.root.x * f / s; h[1] = ropeY(r0 + f * zl) / s; h[2] = zl / s; }
      else if (Q.cheer > 0.3) { h[0] = sg * (0.34 + 0.04 * Math.sin(t * 9 + i)); h[1] = J.neck[1] + 0.46 + hop; h[2] = 0.08; P.elbow = [sg, -0.1, 0.2]; }
      else { h[0] = sg * 0.24; h[1] = H * 0.80; h[2] = 0.22; P.elbow = [sg, 0, -0.6]; }
      // 踏んだ足は地面に残り、動いた分だけ踏みかえる
      const u = (((pos * f + (e ? 0.27 : 0) + i * 0.17) / 0.54) % 1 + 1) % 1, moving = 1, plant = u < 0.78 ? 0.5 - u / 0.78 : -0.5 + (u - 0.78) / 0.22, lift = u < 0.78 ? 0 : Math.sin((u - 0.78) / 0.22 * Math.PI) * moving, F = P.feet[e];
      const fz = lerp(0.03 + 0.34 * Q.lean + (e ? -0.10 : 0.10) * (0.6 + Q.lean) + plant * 0.26, 0.42 + (e ? 0 : 0.12), Q.fall);
      F[0] = sg * (0.13 + 0.05 * Q.crouch); F[1] = J.footL[1] + lift * 0.10 + hop + 0.03 * Q.lean * (e ? 0 : 1); F[2] = fz; P.toe[e] = 0.10 + 0.42 * Q.lean * (e ? 0.6 : 1) * (1 - lift) + 0.7 * Q.fall;
    }
    p.pose(P);
    if (tail) { const m = p.sk.boneMatrices, k = 7 * 16, q = J.uarmL; v.ay[f > 0 ? 'foe' : 'own'] = lerp(v.ay[f > 0 ? 'foe' : 'own'], clamp((m[k + 1] * q[0] + m[k + 5] * q[1] + m[k + 9] * q[2]) / 2 + m[k + 13] + 0.02, 0.9, 1.5), 0.3); }
    // 口もと（世界の座標）
    if (Q.breath) { const m = p.sk.boneMatrices, k = 4 * 16, q = [J.jaw[0], J.jaw[1] - 0.02, J.jaw[2] + 0.11]; Q.breath((m[k] * q[0] + m[k + 4] * q[1] + m[k + 8] * q[2]) / 2 + m[k + 12], (m[k + 1] * q[0] + m[k + 5] * q[1] + m[k + 9] * q[2]) / 2 + m[k + 13], (m[k + 2] * q[0] + m[k + 6] * q[1] + m[k + 10] * q[2]) / 2 + m[k + 14], i); }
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

    // ---- カメラ ----
    ease('camZ', m.pos * 0.55, 5);
    const sk = calm ? 0 : v.shake * 0.035, w = smooth(win * 1.05), n = calm ? 0 : v.near * 0.35, X = Math.sin(v.time * 47) * sk, Y = Math.cos(v.time * 41) * sk, c = wide ? cam.wide : cam.tall, up2 = demo ? c.title : 0;
    camera.position.set(lerp(c.x - n * 0.5, 2.5, w) + X, lerp(c.y - n * 0.5, 1.75, w) + Y, lerp(c.z - n + v.camZ, m.pos - 1.9, w));
    camera.lookAt(lerp(c.lx, 0.1, w), lerp(c.ly + up2, wide ? 0.8 : 0.35, w), lerp(c.lz + v.camZ, m.pos + 3.0, w));
    const cz = lerp(-1.5 + v.camZ, m.pos + 4, w); sun.target.position.set(0, 0, cz); sun.position.set(9, 13, 4.5 + cz);
    if (tick++ % shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }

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
    frame, resize, pace, renderer, cam, setTeam, v,
    kick(e) {
      if (e.type === 'heave') v.heave = 1;
      if (e.gain > 0) { v.hit = { perfect: 1, start: 0.7, break: 1.25 }[e.type] ?? 0.55; v.shake = v.hit * 1.2; kickDust(own, -1, e.type === 'break' ? 26 : 12, 1.5); kickDust(foe, 1, e.type === 'break' ? 26 : 8, 1.3); }
      if (e.type === 'slip') { v.shake = 0.9; kickDust(own, -1, 22, 1.6); } if (e.type === 'surge') { v.shake = 0.8; kickDust(foe, 1, 18, 1.6); }
    },
    reset() { for (const k of ['hit', 'fall', 'over', 'shake', 'slack', 'slackV', 'own', 'camZ', 'near', 'surge', 'brk', 'down', 'low', 'heave']) v[k] = 0; },
  };
}
