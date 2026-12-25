// 見た目。16人の体は部品ごとにまとめて描く（描画の回数を数回におさえるため）。
import * as THREE from '../vendor/three.module.min.js';
import { opponentAt } from './sim.js';

const TEAM = 8, FRONT = 1.45, GAP = 0.78, ROPE_Y = 0.82;
const TAIL = FRONT + GAP * (TEAM - 1) + 0.25;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

// ---- まとめ描き ----
class Batch {
  constructor(scene, geo, mat, max) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.frustumCulled = false;
    this.m = this.mesh.instanceMatrix.array; this.c = this.mesh.instanceColor.array;
    this.n = 0; scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  // 中心、y軸の向き(uy,uz は x=0 の面内)、各軸の大きさ、色
  put(x, y, z, sx, sy, sz, col, ang = 0) {
    const a = this.m, i = this.n * 16, c = Math.cos(ang), s = Math.sin(ang);
    a[i] = sx; a[i + 1] = 0; a[i + 2] = 0; a[i + 3] = 0;
    a[i + 4] = 0; a[i + 5] = c * sy; a[i + 6] = s * sy; a[i + 7] = 0;
    a[i + 8] = 0; a[i + 9] = -s * sz; a[i + 10] = c * sz; a[i + 11] = 0;
    a[i + 12] = x; a[i + 13] = y; a[i + 14] = z; a[i + 15] = 1;
    this.tint(col);
  }
  limb(p, q, r, col) {
    let dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
    const len = Math.hypot(dx, dy, dz) || 1e-4; dx /= len; dy /= len; dz /= len;
    // x軸：世界のz方向から直交させる
    let ax = dy, ay = -dx, az = 0, l = Math.hypot(ax, ay);
    if (l < 1e-3) { ax = 1; ay = 0; l = 1; } ax /= l; ay /= l;
    const bx = ay * dz - az * dy, by = az * dx - ax * dz, bz = ax * dy - ay * dx;
    const a = this.m, i = this.n * 16, h = len + r;
    a[i] = ax * r; a[i + 1] = ay * r; a[i + 2] = az * r; a[i + 3] = 0;
    a[i + 4] = dx * h; a[i + 5] = dy * h; a[i + 6] = dz * h; a[i + 7] = 0;
    a[i + 8] = bx * r; a[i + 9] = by * r; a[i + 10] = bz * r; a[i + 11] = 0;
    a[i + 12] = (p[0] + q[0]) / 2; a[i + 13] = (p[1] + q[1]) / 2; a[i + 14] = (p[2] + q[2]) / 2; a[i + 15] = 1;
    this.tint(col);
  }
  tint(col) { const j = this.n * 3; this.c[j] = col.r; this.c[j + 1] = col.g; this.c[j + 2] = col.b; this.n++; }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
}

const C = Object.fromEntries(Object.entries({
  white: 0xffffff, red: 0xe0312b, navy: 0x28324f, happi: 0x1f56b5, happiDark: 0x163f88, cream: 0xf3e6c8,
  black: 0x26201e, grey: 0x9b9893, brown: 0x5a3a28, mouth: 0x6d1220, shoe: 0xf7f7f7, tabi: 0x33302e,
  skinA: 0xf2c29b, skinB: 0xe0a678, skinC: 0xc98a5e, blush: 0xe8896f,
}).map(([k, v]) => [k, new THREE.Color(v)]));
const SKINS = [C.skinA, C.skinB, C.skinA, C.skinC, C.skinB, C.skinA, C.skinB, C.skinA];
const HAIRS = [C.black, C.brown, C.black, C.grey, C.black, C.black, C.brown, C.black];
const SIZES = [1, 0.95, 1.05, 0.98, 1.04, 0.96, 1.02, 1.26];

// 2本の骨のひじ・ひざの位置
function bend(p, q, len, px, py, pz, out) {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], d = Math.hypot(dx, dy, dz) || 1e-4;
  const h = Math.sqrt(Math.max(0, len * len - d * d / 4));
  const k = (px * dx + py * dy + pz * dz) / (d * d);
  let ex = px - dx * k, ey = py - dy * k, ez = pz - dz * k; const e = Math.hypot(ex, ey, ez) || 1;
  out[0] = p[0] + dx / 2 + ex / e * h; out[1] = p[1] + dy / 2 + ey / e * h; out[2] = p[2] + dz / 2 + ez / e * h;
}

export function createScene(canvas, light) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const maxRatio = Math.min(devicePixelRatio || 1, light ? 1.5 : 2);
  let ratio = maxRatio;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fd0f2);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9a873, 2.1));
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.0); sun.position.set(5, 9, 6); scene.add(sun);

  buildField(scene);

  const mat = new THREE.MeshLambertMaterial();
  const balls = new Batch(scene, new THREE.SphereGeometry(1, light ? 12 : 18, light ? 9 : 14), mat, 420);
  const limbs = new Batch(scene, new THREE.CapsuleGeometry(1, 1, 3, 9).scale(1, 1 / 3, 1), mat, 200);
  const bars = new Batch(scene, new THREE.CylinderGeometry(1, 1, 1, 14), mat, 60);
  const blobs = new Batch(scene, new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x8a5a2c, transparent: true, opacity: 0.34, depthWrite: false }), 20);
  const puffs = new Batch(scene, new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }), 40);

  // ---- 綱 ----
  const SEG = 84, RAD = 6, L = TAIL + 1.5, RR = 0.043;
  const rGeo = new THREE.BufferGeometry(), rp = new Float32Array((SEG + 1) * RAD * 3), rn = rp.slice(), rc = rp.slice(), ri = [];
  for (let i = 0; i <= SEG; i++) for (let j = 0; j < RAD; j++) {
    const k = (i * RAD + j) * 3, a = j / RAD * 6.2832; rn[k] = Math.cos(a); rn[k + 1] = Math.sin(a);
    const dark = (i + j) % 3 === 0 ? 0.62 : 1; rc[k] = 0.93 * dark; rc[k + 1] = 0.78 * dark; rc[k + 2] = 0.48 * dark;
    if (i < SEG) { const a0 = i * RAD + j, a1 = i * RAD + (j + 1) % RAD; ri.push(a0, a1, a0 + RAD, a1, a1 + RAD, a0 + RAD); }
  }
  rGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3).setUsage(THREE.DynamicDrawUsage));
  rGeo.setAttribute('normal', new THREE.BufferAttribute(rn, 3));
  rGeo.setAttribute('color', new THREE.BufferAttribute(rc, 3)); rGeo.setIndex(ri);
  const rope = new THREE.Mesh(rGeo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  rope.frustumCulled = false; scene.add(rope);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.5, 0.05).translate(0, -0.23, 0), new THREE.MeshLambertMaterial({ color: 0xe0312b }));
  const knot = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 10).rotateX(Math.PI / 2), flag.material);
  scene.add(flag, knot);

  // ---- 見た目だけの状態 ----
  const v = { slack: 0, slackV: 0, own: 0, hit: 0, start: 0, fall: 0, down: 0, over: 0, shake: 0, camZ: 0, time: 0 };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function ropeY(r) {
    const g = Math.abs(r);
    let y = ROPE_Y;
    if (g < 1.6) { const c = Math.cos(g / 1.6 * Math.PI / 2); y -= v.slack * 0.5 * c * c; }
    else if (r < 0) y -= v.slack * 0.1 * Math.abs(Math.sin((g - FRONT) / GAP * Math.PI));
    y += Math.sin(v.time * 95 + r * 4) * 0.007 * clamp(1 - v.slack * 1.4) * clamp(2.2 - g);
    y = lerp(y, 1.36, smooth((g - TAIL + 0.75) / 0.6));                    // 最後尾の肩へ
    y = lerp(y, 0.05, smooth((g - TAIL - 0.3) / 0.75));                    // その後ろは地面へ
    return lerp(y, 0.05, v.down);
  }

  const hip = [0, 0, 0], ch = [0, 0, 0], sh = [0, 0, 0], hand = [0, 0, 0], mid = [0, 0, 0], foot = [0, 0, 0], hp = [0, 0, 0];
  // f: 前の向き（−1 が自分の組、＋1 が相手の組）
  function person(i, f, pos, P) {
    const s = SIZES[i], tail = i === TEAM - 1, side = i % 2 ? 1 : -1, own = f < 0;
    const px = side * (tail ? 0.24 * s : 0.23), r0 = -f * (FRONT + GAP * i + (tail ? 0.25 : 0)), pz = r0 + pos;
    const W = (out, x, y, z) => { out[0] = px + x * s; out[1] = y * s; out[2] = pz + f * z * s; };
    const skin = SKINS[(i + (own ? 0 : 3)) % 8], hair = HAIRS[(i * 3 + (own ? 0 : 1)) % 8];
    const shirt = own ? C.white : C.happi, sleeve = own ? C.white : C.white, pants = own ? C.navy : C.cream;
    const tr = P.tremble ? Math.sin(v.time * 70 + i * 2) * 0.016 * P.tremble : 0;
    const beat = Math.sin(v.time * 6 + i * 0.4) * 0.012 * P.effort;
    const lean = P.lean + beat, hop = P.cheer ? Math.abs(Math.sin(v.time * 8 + i)) * 0.16 * P.cheer : 0;

    let hy = lerp(0.6 - 0.13 * P.crouch, 0.2, P.fall) + hop, hz = lerp(-0.08 - 0.24 * lean, -0.35, P.fall);
    const a = lerp(0.08 + 0.6 * lean, 0.5, P.fall);                      // 胴の後ろへの傾き
    W(hip, 0, hy, hz);
    const cy = hy + 0.4 * Math.cos(a), cz = hz - 0.4 * Math.sin(a) + tr;
    W(ch, 0, cy, cz);
    const ang = -f * a, puff = 1 + 0.2 * Math.max(0, P.raise);
    // 胴、帯、えり
    balls.put(px, (hy + 0.2 * Math.cos(a)) * s, pz + f * (hz - 0.2 * Math.sin(a)) * s, 0.2 * s * puff, 0.31 * s, 0.155 * s * puff, shirt, ang);
    bars.put(px, (hy + 0.06) * s, hip[2], 0.175 * s, 0.08 * s, 0.15 * s, own ? C.navy : C.white, ang);
    if (!own) balls.put(px, (cy - 0.1) * s, pz + f * (cz + 0.115 * puff) * s, 0.055 * s, 0.17 * s, 0.05 * s, C.white, ang);

    // 頭
    const headA = lerp(a * 0.45, -0.15, P.stumble) + 0.22 * Math.max(0, P.raise) - 0.18 * P.droop, hc = Math.cos(headA), hs = Math.sin(headA);
    const hY = cy + 0.29 * hc + 0.03 * P.raise, hZ = cz - 0.29 * hs;
    const H = (x, y, z) => { hp[0] = px + x * s; hp[1] = (hY + y * hc + z * hs) * s; hp[2] = pz + f * (hZ - y * hs + z * hc) * s; return hp; };
    const HA = -f * headA;
    H(0, 0, 0); balls.put(hp[0], hp[1], hp[2], 0.2 * s, 0.205 * s, 0.195 * s, skin, HA);
    H(0, 0.045, -0.035); balls.put(hp[0], hp[1], hp[2], 0.212 * s, 0.19 * s, 0.195 * s, own ? C.red : hair, HA);
    if (own) { H(0, 0.075, 0.13); balls.put(hp[0], hp[1], hp[2], 0.15 * s, 0.02 * s, 0.13 * s, C.red, HA);
      H(0, -0.07, -0.05); balls.put(hp[0], hp[1], hp[2], 0.2 * s, 0.13 * s, 0.165 * s, hair, HA); }
    else { H(0, 0.075, -0.01); bars.put(hp[0], hp[1], hp[2], 0.212 * s, 0.05 * s, 0.212 * s, C.white, HA); }
    for (const e of [-1, 1]) { H(e * 0.075, 0.0, 0.182); balls.put(hp[0], hp[1], hp[2], 0.022 * s, (P.raise > 0.3 ? 0.034 : 0.02) * s, 0.018 * s, C.black, HA); }
    const mo = P.mouth; H(0, -0.09 - 0.02 * mo, 0.165);
    balls.put(hp[0], hp[1], hp[2], lerp(0.055, 0.062, mo) * s, lerp(0.012, 0.075, mo) * s, 0.04 * s, C.mouth, HA);
    if (P.puff) P.puff(hp[0], hp[1], hp[2], f, i);

    for (const e of [-1, 1]) {
      // 肩から手
      W(sh, e * (0.2 + 0.02 * P.raise), cy + 0.03 + 0.17 * P.raise, cz);
      if (P.cheer > 0.5) W(hand, e * 0.3, cy + 0.55 + hop, cz + 0.05);
      else if (P.droop > 0.5) W(hand, e * 0.24, 0.35, hz + 0.25);
      else { const hr = r0 + f * (0.33 + (e === side ? 0.0 : 0.17)) * s; hand[0] = e * 0.025; hand[1] = ropeY(hr) + (tail ? -0.0 : 0); hand[2] = hr + pos; }
      bend(sh, hand, 0.31 * s, e * 0.8, -0.6, 0, mid);
      balls.put(sh[0], sh[1], sh[2], 0.105 * s, 0.1 * s, 0.105 * s, sleeve);
      limbs.limb(sh, mid, 0.064 * s, sleeve); limbs.limb(mid, hand, 0.047 * s, skin);
      balls.put(hand[0], hand[1], hand[2], 0.06 * s, 0.06 * s, 0.06 * s, skin);
      // 足。踏んだ足は地面に残り、動いた分だけ踏みかえる
      const u = (((pos * f + (e > 0 ? 0.21 : 0) + i * 0.13) / 0.42) % 1 + 1) % 1;
      const plant = u < 0.75 ? 0.5 - u / 0.75 : -0.5 + (u - 0.75) / 0.25, lift = u < 0.75 ? 0 : Math.sin((u - 0.75) / 0.25 * Math.PI);
      W(foot, e * 0.13, 0.05 + lift * 0.09 + hop, lerp(0.12 + 0.3 * lean + plant * 0.24 + e * side * 0.06, 0.42, P.fall));
      const top = [hip[0] + e * 0.09 * s, hip[1], hip[2]];
      bend(top, foot, 0.31 * s, e * 0.25, 0.7, f, mid);
      limbs.limb(top, mid, 0.085 * s, pants); limbs.limb(mid, foot, 0.058 * s, own ? skin : C.cream);
      balls.put(foot[0], foot[1], foot[2] + f * 0.04 * s, 0.062 * s, 0.05 * s, 0.115 * s, own ? C.shoe : C.tabi, f * -P.fall * 0.7);
    }
    blobs.put(px, 0.012, pz + f * 0.05, 0.3 * s, 1, 0.5 * s, C.white);
  }

  const own = { lean: 0, crouch: 0, raise: 0, tremble: 0, stumble: 0, fall: 0, mouth: 0, cheer: 0, droop: 0, effort: 0, puff: null };
  const foe = { ...own };
  let inh = null;
  // 口の息。力を入れている間は小さく吐き、吸う時は大きく口へ吸い込まれる
  foe.puff = (x, y, z, f, i) => {
    if (i > 5 || v.over) return;
    if (inh.inhaling && inh.since < 0.5) {
      for (let k = 0; k < 3; k++) {
        const q = clamp(inh.since / 0.34 - k * 0.22); if (q >= 1) continue;
        const d = (1 - q * q) * 0.5 + 0.05, r = 0.075 * (1 - q * 0.6);
        puffs.put(x + (k - 1) * d * 0.7, y + (k === 1 ? 0.12 : -0.08) * d, z + f * d, r, r, r, C.white);
      }
    } else if (!inh.inhaling && v.time) {
      const q = (inh.since * 1.0 + i * 0.07) % 1; if (q > 0.45) return;
      const r = 0.025 + q * 0.06; puffs.put(x, y - 0.02 + q * 0.1, z + f * (0.05 + q * 0.4), r, r, r, C.white);
    }
  };

  function frame(m, dt, idleT) {
    dt = Math.min(dt, 0.1); v.time += dt;
    const ease = (k, to, sp) => { v[k] += (to - v[k]) * (1 - Math.exp(-dt * sp)); };
    const live = !m.over, o = inh = opponentAt(m, idleT ?? m.t), going = (idleT ?? m.t) >= 0;
    const yank = v.hit;                                              // 引いた直後の勢い
    // 吸う：0.13秒で肩が上がりきり、終わりの0.2秒で下がる。力を入れている間は、少しずつ下がっていく
    const back = m.opp.inhale - 0.2;
    const up = !o.inhaling || !live ? 0 : o.since < 0.13 ? Math.sin(o.since / 0.13 * Math.PI / 2) : 1 - smooth((o.since - back) / 0.2);
    const sink = o.inhaling || !live || !going ? 0 : smooth(o.firmProgress);

    ease('own', m.held ? 1 : 0, 16); ease('hit', 0, 4.5); ease('fall', m.slip > 0.35 ? 1 : 0, m.slip > 0.35 ? 13 : 7);
    ease('over', m.over ? 1 : 0, 5); ease('down', m.over ? 1 : 0, 6); ease('shake', 0, 9);
    const want = !going ? 0.12 : up * (1 - clamp(yank * 2));         // たるみ。引いたら張る
    v.slackV += ((want - v.slack) * 900 - v.slackV * 36) * Math.min(dt, 0.02); v.slack += v.slackV * Math.min(dt, 0.02);
    if (dt > 0.03) { v.slack = lerp(v.slack, want, 0.6); v.slackV = 0; }

    const win = m.over && m.result === 'win' ? v.over : 0, lose = m.over && m.result === 'lose' ? v.over : 0;
    const tired = clamp((m.cfg.tiredBelow - m.breath) / m.cfg.tiredBelow);
    own.lean = lerp((0.42 + 0.42 * v.own + 0.4 * yank) * (1 - v.over), 0, 0); own.crouch = 1 - 0.25 * v.own - v.over * 0.8;
    own.effort = v.own; own.tremble = live ? tired * 1.3 + v.own * 0.25 : 0; own.fall = v.fall;
    own.raise = live && !m.held && going ? 0.28 * (0.5 + 0.5 * Math.sin(v.time * 7)) * clamp(1.3 - m.breath) : 0;
    own.cheer = win; own.droop = lose; own.mouth = win * 0.8;
    foe.lean = (going ? lerp(0.86 - 0.06 * sink, 0.22, up) : 0.4) * (1 - v.over) - 0.55 * yank;
    foe.crouch = lerp(0.95, 0.2, up) * (1 - v.over * 0.8); foe.raise = up - 0.4 * sink; foe.mouth = Math.max(up, lose);
    foe.effort = going && live ? 1 - up : 0; foe.stumble = clamp(yank * 1.5); foe.tremble = live && going ? 0.25 + sink * 0.5 : 0;
    foe.cheer = lose; foe.droop = win;

    for (const b of [balls, limbs, bars, blobs, puffs]) b.begin();
    for (let i = 0; i < TEAM; i++) person(i, 1, m.pos, foe);
    for (let i = 0; i < TEAM; i++) person(i, -1, m.pos, own);
    for (const b of [balls, limbs, bars, blobs, puffs]) b.end();

    for (let i = 0; i <= SEG; i++) {
      const r = (i / SEG * 2 - 1) * L, y = ropeY(r);
      for (let j = 0; j < RAD; j++) { const k = (i * RAD + j) * 3; rp[k] = rn[k] * RR; rp[k + 1] = y + rn[k + 1] * RR; rp[k + 2] = r + m.pos; }
    }
    rGeo.attributes.position.needsUpdate = true;
    flag.position.set(0, ropeY(0), m.pos); knot.position.copy(flag.position);
    flag.rotation.x = Math.sin(v.time * 3) * 0.08 + yank * 0.5;

    ease('camZ', m.pos * 0.5, 5);
    const sk = calm ? 0 : v.shake * 0.05;
    // 勝ったら、喜ぶ自分の組の正面へ回る
    const w = smooth(win), up2 = idleT === undefined ? 0 : 0.42;       // 題名の画面では、題名の分だけ下げる
    camera.position.set(lerp(cam.x, 2.6, w) + Math.sin(v.time * 60) * sk, lerp(cam.y, 2.5, w) + Math.cos(v.time * 53) * sk, lerp(cam.z + v.camZ, m.pos - 2.9, w));
    camera.lookAt(lerp(cam.lx, 0.1, w), lerp(cam.ly + up2, -0.55, w), lerp(cam.lz + v.camZ, m.pos + 2.2, w));
    renderer.render(scene, camera);
  }

  const cam = { x: 2.3, y: 3.1, z: 5.2, lx: -0.5, ly: 0.55, lz: -0.9 };
  function resize() {
    const w = innerWidth, h = innerHeight; if (!w || !h) return;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w / h < 0.75 ? 48 : 38; camera.updateProjectionMatrix();
  }
  resize();

  // もたつく端末では、画素数を段階的に下げる
  let slow = 0, seen = 0;
  function pace(ms) {
    if (ms > 200) return;
    seen++; if (ms > 21) slow++;
    if (seen >= 60) { if (slow > 24 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.8); resize(); } seen = slow = 0; }
  }

  return {
    frame, resize, pace, renderer, cam,
    kick(e) { if (e.gain > 0) { v.hit = e.type === 'perfect' ? 1 : e.type === 'start' ? 0.7 : 0.55; v.shake = v.hit; } if (e.type === 'slip') v.shake = 0.8; },
    reset() { v.hit = v.fall = v.over = v.down = v.shake = v.slack = v.slackV = v.own = 0; v.camZ = 0; },
  };
}

function buildField(scene) {
  const add = (geo, color, x, y, z, M = THREE.MeshLambertMaterial) => { const o = new THREE.Mesh(geo, new M({ color })); o.position.set(x, y, z); o.matrixAutoUpdate = false; o.updateMatrix(); scene.add(o); return o; };
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#e3b577'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) { g.fillStyle = i % 2 ? 'rgba(150,95,45,.16)' : 'rgba(255,235,195,.28)'; const r = Math.random() * 2.2; g.fillRect(Math.random() * 256, Math.random() * 256, r + 0.5, r); }
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(16, 16); tex.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 70).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex })); scene.add(ground);
  const flat = (w, d, x, z, c = 0xffffff) => add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), c, x, 0.006, z, THREE.MeshBasicMaterial);
  flat(3.4, 0.09, 0, 0); flat(3.4, 0.09, 0, 4); flat(3.4, 0.09, 0, -4);        // 中央と、4m の線
  for (let i = -3; i <= 3; i++) if (i) flat(0.4, 0.04, 1.5, i);                 // 1m ごとの目盛り
  for (const r of [15, 16.2, 17.4]) { const o = add(new THREE.RingGeometry(r, r + 0.09, 48).rotateX(-Math.PI / 2), 0xffffff, 0, 0.006, 3, THREE.MeshBasicMaterial); o.scale.set(0.62, 1, 1); o.updateMatrix(); }

  // 校舎
  const w = document.createElement('canvas'); w.width = 512; w.height = 128; const q = w.getContext('2d');
  q.fillStyle = '#f4ead6'; q.fillRect(0, 0, 512, 128);
  for (let y = 0; y < 3; y++) { q.fillStyle = '#d8c7a6'; q.fillRect(0, y * 42 + 36, 512, 4); for (let x = 0; x < 16; x++) if (x !== 8) { q.fillStyle = '#6fa3bf'; q.fillRect(x * 32 + 5, y * 42 + 9, 22, 20); q.fillStyle = '#b9dbe8'; q.fillRect(x * 32 + 5, y * 42 + 9, 22, 6); } }
  const wt = new THREE.CanvasTexture(w); wt.colorSpace = THREE.SRGBColorSpace;
  const school = new THREE.Mesh(new THREE.BoxGeometry(26, 5.6, 3), new THREE.MeshBasicMaterial({ map: wt })); school.position.set(-9, 2.8, -23); scene.add(school);
  add(new THREE.BoxGeometry(26.4, 0.35, 3.4), 0xb9694a, -9, 5.7, -23);
  add(new THREE.BoxGeometry(2.6, 2, 2.6), 0xf4ead6, -9, 6.7, -23);

  // 木とテント
  const tree = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 7), new THREE.MeshLambertMaterial({ color: 0x5d9e4a }), 26), M = new THREE.Matrix4();
  for (let i = 0; i < 26; i++) { const a = i / 25, s = 1.3 + (i * 7 % 5) * 0.2; M.makeScale(s, s * 1.15, s).setPosition(-26 + a * 46, 1.25 + (i % 3) * 0.3, -20 - (i % 2)); tree.setMatrixAt(i, M); }
  scene.add(tree);
  [[-9.5, 0xffffff], [-6.4, 0xf2c230], [-3.3, 0xffffff]].forEach(([x, c]) => {
    add(new THREE.ConeGeometry(2.05, 0.8, 4, 1).rotateY(Math.PI / 4), c, x, 2.3, -15.5);
    for (const [a, b] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) add(new THREE.CylinderGeometry(0.04, 0.04, 1.95, 5), 0xd8d8d8, x + a, 0.97, -15.5 + b);
  });
}
