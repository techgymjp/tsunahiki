// 人物モデルの読み込みと、骨の動かし方。骨は親子にせず、関節の位置から1本ずつ直接おく。
import * as THREE from '../vendor/three.module.min.js';

const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw',
  ...['L', 'R'].flatMap(s => ['clav', 'uarm', 'farm', 'hand', 'thigh', 'shin', 'foot'].map(b => b + s))];
const ID = Object.fromEntries(BONES.map((b, i) => [b, i]));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// 向き d と、おおよその横向き p から、直交する3本の軸を作る
const axes = (d, p) => { const y = unit(d), k = dot(p, y), z = unit([p[0] - y[0] * k, p[1] - y[1] * k, p[2] - y[2] * k]), x = cross(y, z); return [x, y, z]; };

const VER = '?v=4';   // assets/ の人物を作り直したら上げる（古い保存データと混ざらないように）
export async function loadPeople(base, names, onProgress) {
  const info = await (await fetch(base + 'people.json' + VER)).json(); let done = 0;
  const step = () => onProgress?.(++done / (names.length * 3));
  const pic = async url => {
    const t = await new THREE.TextureLoader().loadAsync(url); t.anisotropy = 4; step(); return t;
  };
  const list = await Promise.all(names.map(async n => {
    const [buf, map, nor] = await Promise.all([fetch(`${base}${n}.bin${VER}`).then(r => r.arrayBuffer()).then(b => (step(), b)), pic(`${base}${n}.jpg${VER}`), pic(`${base}${n}_n.jpg${VER}`)]);
    map.colorSpace = THREE.SRGBColorSpace;
    const q = info[n], N = q.n, g = new THREE.BufferGeometry(); let o = 0;
    const at = (name, T, size, norm) => { const a = new T(buf, o, N * size); o += a.byteLength; g.setAttribute(name, new THREE.BufferAttribute(a, size, norm)); };
    at('position', Int16Array, 3, true); at('uv', Uint16Array, 2, true); at('normal', Int8Array, 3, true); at('skinIndex', Uint8Array, 4, false); at('skinWeight', Uint8Array, 4, true); at('strain', Int8Array, 3, true);
    o += o % 2; g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, q.i), 1));
    return [n, { geo: g, map, nor, rest: restPose(q.joints), h: q.h }];
  }));
  return Object.fromEntries(list);
}

function restPose(J) {
  const r = { J, inv: [], L: {} }, up = [0, 1, 0], fw = [0, 0, 1], back = [0, 0, -1];
  const set = (b, d, p) => { r.inv[ID[b]] = { o: J[b], a: axes(d, p) }; };
  for (const b of ['hips', 'spine', 'chest', 'neck', 'head', 'jaw']) set(b, up, fw);
  for (const s of ['L', 'R']) {
    const seg = (a, b) => sub(J[b + s], J[a + s]);
    set('clav' + s, seg('clav', 'uarm'), up); set('uarm' + s, seg('uarm', 'farm'), back); set('farm' + s, seg('farm', 'hand'), back);
    const kn = seg('hand', 'knu'); set('hand' + s, kn, [s === 'L' ? -1 : 1, -0.4, 0]);
    set('thigh' + s, seg('thigh', 'shin'), fw); set('shin' + s, seg('shin', 'foot'), fw); set('foot' + s, seg('foot', 'toe'), up);
    r.L['ua' + s] = len(seg('uarm', 'farm')); r.L['fa' + s] = len(seg('farm', 'hand')); r.L['th' + s] = len(seg('thigh', 'shin')); r.L['sh' + s] = len(seg('shin', 'foot'));
  }
  return r;
}

export function makeMaterial(model, colors, light) {
  const M = light ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  const m = new M({ map: model.map, normalMap: model.nor, normalScale: new THREE.Vector2(1.3, 1.3) }); if (!light) m.roughness = 0.78;
  const U = { strain: { value: 0 }, cA: { value: new THREE.Color() }, cB: { value: new THREE.Color() }, cC: { value: new THREE.Color() }, skin: { value: new THREE.Color(1, 1, 1) } };
  m.userData.paint = c => { U.cA.value.set(c[0]); U.cB.value.set(c[1]); U.cC.value.set(c[2]); };
  m.userData.paint(colors); m.userData.strain = v => { U.strain.value = v; };   // 0-1 力んだ顔
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { cA: U.cA, cB: U.cB, cC: U.cC, uStrain: U.strain });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 strain; uniform float uStrain;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += strain * 0.01 * uStrain;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        if (uv.x > 0.373 && uv.x < 0.470 && uv.y < 0.145) { vec4 q = projectionMatrix * (mvPosition + vec4(0.0, 0.0, -0.018, 0.0)); gl_Position.z = q.z / q.w * gl_Position.w; }   // 口の中の暗がりは、歯や舌より奥に描く`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 cA, cB, cC;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (vMapUv.x > 0.5) { bool up = vMapUv.y > 0.746;
          if (!up) diffuseColor.rgb = sampledDiffuseColor.r * mix(cB, cA, sampledDiffuseColor.g);
          else if (vMapUv.x > 0.667) diffuseColor.rgb = sampledDiffuseColor.r * cC; }`);
    // 空の光が輪郭に回りこむ分と、肌の汗のてかり
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        { vec3 V = normalize(vViewPosition); float rim = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 3.0); bool flesh = vMapUv.x < 0.5, eye = vMapUv.x > 0.166 && vMapUv.x < 0.2245 && vMapUv.y > 0.7446 && vMapUv.y < 0.8016;
          if (eye) { outgoingLight = outgoingLight * 0.75 + diffuseColor.rgb * 0.30; }
          outgoingLight += diffuseColor.rgb * vec3(0.75, 0.88, 1.0) * rim * (0.35 + 0.35 * clamp(normal.y + 0.4, 0.0, 1.0));
          #if NUM_DIR_LIGHTS > 0
          vec3 Ld = directionalLights[0].direction; float nl = dot(normal, Ld), sp = pow(clamp(dot(normal, normalize(Ld + V)), 0.0, 1.0), flesh ? 26.0 : 9.0) * clamp(nl * 3.0, 0.0, 1.0);
          outgoingLight += directionalLights[0].color * sp * (flesh ? 0.04 : 0.004);
          if (eye) outgoingLight += vec3(1.1) * pow(clamp(dot(normal, normalize(Ld * 0.6 + V)), 0.0, 1.0), 160.0);
          if (flesh && !eye) { float lit = reflectedLight.directDiffuse.r / max(0.02, diffuseColor.r); outgoingLight += diffuseColor.rgb * vec3(0.15, 0.045, 0.02) * (1.0 - smoothstep(0.0, 0.5, lit)); }   // 光の当たらない肌は、灰色ではなく赤みが残る
          #endif
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'people' + (light ? 1 : 0);
  return m;
}

// 骨の行列を自前で書きこむ入れ物
export class Body {
  constructor(model, mat) {
    this.model = model; this.r = model.rest;
    const bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; });
    this.sk = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); const sk = this.sk;
    sk.update = () => { if (sk.boneTexture) sk.boneTexture.needsUpdate = true; };
    this.mesh = new THREE.SkinnedMesh(model.geo, mat); this.mesh.bindMode = 'detached'; this.mesh.bind(sk, new THREE.Matrix4());
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.root = { x: 0, z: 0, f: 1, s: 1 };
  }
  // 骨 b を、関節 p に、向き d・横 q でおく。sx,sy,sz は胸のふくらみなど
  bone(b, p, d, q, sx = 1, sy = 1, sz = 1) {
    const i = ID[b], R = this.r.inv[i], a = R.a, c = axes(d, q), m = this.sk.boneMatrices, k = i * 16, { x, z, f, s } = this.root, t = s;
    const M = []; // 3x3 = 今の軸 × 元の軸の転置
    for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) M[v * 3 + u] = (c[0][u] * a[0][v] * sx + c[1][u] * a[1][v] * sy + c[2][u] * a[2][v] * sz) * t;
    const o = R.o, tx = p[0] * t - (M[0] * o[0] + M[3] * o[1] + M[6] * o[2]), ty = p[1] * t - (M[1] * o[0] + M[4] * o[1] + M[7] * o[2]), tz = p[2] * t - (M[2] * o[0] + M[5] * o[1] + M[8] * o[2]);
    for (let v = 0; v < 3; v++) { m[k + v * 4] = M[v * 3] * f * 2; m[k + v * 4 + 1] = M[v * 3 + 1] * 2; m[k + v * 4 + 2] = M[v * 3 + 2] * f * 2; m[k + v * 4 + 3] = 0; }  // 2倍は座標の圧縮を戻す分
    m[k + 12] = tx * f + x; m[k + 13] = ty; m[k + 14] = tz * f + z; m[k + 15] = 1;
  }
  // 2本の骨でつなぐ。届かない時は、届く所まで
  limb(p, target, l1, l2, pole) {
    let d = sub(target, p), D = len(d); const max = (l1 + l2) * 0.998; const n = unit(d); D = Math.min(D, max);
    const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), k = dot(pole, n), e = unit([pole[0] - n[0] * k, pole[1] - n[1] * k, pole[2] - n[2] * k]);
    const mid = [0, 1, 2].map(i => p[i] + n[i] * a + e[i] * h), end = [0, 1, 2].map(i => p[i] + n[i] * D); return [mid, end, e];
  }

  /* P: hip[x,y,z] 腰の位置, lean 上体の後ろへの傾き(rad), curl 背中の丸み, twist 上体のひねり, raise 肩の上がり(m), puff 胸のふくらみ,
     head 頭の傾き(rad, 後ろが+), turn 顔の向き, mouth 0-1, hands [L,R] 握る点か手首の位置, grip 綱を握るか, feet [L,R] 足首の位置, toe [L,R] つま先の上がり(rad) */
  pose(P) {
    const { J, L } = this.r, rot = (v, a, tw = 0) => { const c = Math.cos(tw), s = Math.sin(tw), x = v[0] * c + v[2] * s, z = -v[0] * s + v[2] * c, C = Math.cos(a), S = Math.sin(a); return [x, v[1] * C + z * S, -v[1] * S + z * C]; };
    const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], U = [0, 1, 0], W = [0, 0, 1];
    const a0 = P.lean * 0.75 - P.curl * 0.1, a1 = P.lean - P.curl * 0.45, a2 = P.lean - P.curl, hip = P.hip;
    this.bone('hips', hip, rot(U, a0), rot(W, a0));
    const sp = add(hip, rot(sub(J.spine, J.hips), a0)); this.bone('spine', sp, rot(U, a1, P.twist / 2), rot(W, a1, P.twist / 2), 1 + P.puff * 0.3, 1, 1 + P.puff * 0.6);
    const ch = add(sp, rot(sub(J.chest, J.spine), a1, P.twist / 2)), R2 = v => rot(v, a2, P.twist); this.bone('chest', ch, R2(U), R2(W), 1 + P.puff * 0.45, 1 + P.puff * 0.15, 1 + P.puff);
    const nk = add(ch, R2(sub(J.neck, J.chest))), an = a2 * 0.55 + P.head * 0.5; this.bone('neck', nk, rot(U, an, P.turn / 2), rot(W, an, P.turn / 2));
    const hd = add(nk, rot(sub(J.head, J.neck), an, P.turn / 2)), ah = P.head, H = v => rot(v, ah, P.turn); this.bone('head', hd, H(U), H(W));
    const jw = add(hd, H(sub(J.jaw, J.head))), aj = ah - P.mouth * 0.5; this.bone('jaw', jw, rot(U, aj, P.turn), rot(W, aj, P.turn));
    for (const s of ['L', 'R']) {
      const i = s === 'L' ? 0 : 1, e = i ? -1 : 1, cl = add(ch, R2(sub(J['clav' + s], J.chest)));
      let sh = add(ch, R2(sub(J['uarm' + s], J.chest))); const rz = P.raise; sh = add(sh, R2([e * -0.25 * Math.max(0, rz), rz, (P.reach || 0)])); const cd = sub(sh, cl); this.bone('clav' + s, cl, cd, R2(U));
      let wr = P.hands[i], hd_, palm;
      if (P.grip) { hd_ = unit([-e * 0.84, 0.10, 0.40]); palm = unit([-e * 0.10, 1, 0]);   // 下から綱を受け、指を巻く
        const k = dot(palm, hd_); palm = unit([palm[0] - hd_[0] * k, palm[1] - hd_[1] * k, palm[2] - hd_[2] * k]); wr = [0, 1, 2].map(q => wr[q] - hd_[q] * 0.092 - palm[q] * 0.043); }
      const [el, en, ep] = this.limb(sh, wr, L['ua' + s], L['fa' + s], P.elbow || [e * 0.75, -0.75, -0.25]);
      // 上腕は、ねじらずに向きだけ変える（袖がよじれないように）
      const q0 = unit(R2(sub(J['farm' + s], J['uarm' + s]))), q1 = unit(sub(el, sh)), b0 = R2([0, 0, -1]), xk = cross(q0, q1), cc = 1 + dot(q0, q1);
      const xb = cross(xk, b0), xx = cross(xk, xb), bp = cc > 0.05 ? [0, 1, 2].map(q => b0[q] + xb[q] + xx[q] / cc) : ep, k0 = dot(bp, q1), bn = unit([bp[0] - q1[0] * k0, bp[1] - q1[1] * k0, bp[2] - q1[2] * k0]);
      this.bone('uarm' + s, sh, q1, bn); this.bone('farm' + s, el, sub(en, el), [bn[0] + ep[0] * 1.2, bn[1] + ep[1] * 1.2, bn[2] + ep[2] * 1.2]);
      if (!P.grip) { hd_ = unit(sub(en, el)); palm = [-e, 0, 0.2]; } this.bone('hand' + s, en, hd_, palm);
      const th = add(hip, rot(sub(J['thigh' + s], J.hips), a0 * 0.5)), [kn, an2, kp] = this.limb(th, P.feet[i], L['th' + s], L['sh' + s], [e * 0.22, 0.25, 1]);
      this.bone('thigh' + s, th, sub(kn, th), kp); this.bone('shin' + s, kn, sub(an2, kn), kp);
      const f = J['toe' + s], g = J['foot' + s], fd = sub(f, g), t = P.toe[i]; this.bone('foot' + s, an2, rot([fd[0], fd[1], fd[2]], t), rot(U, t));
    }
  }
}
