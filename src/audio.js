// 音はすべて計算で作り、試合の前に鳴らせる形まで仕上げておく。通信はしない。
const RATE = 32000;
const noise = (c, len, brown) => {
  const b = c.createBuffer(1, Math.ceil(len * RATE), RATE), d = b.getChannelData(0); let l = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; d[i] = brown ? (l = (l + 0.03 * w) / 1.03) * 5 : w; }
  const s = c.createBufferSource(); s.buffer = b; return s;
};
const env = (c, points) => { const g = c.createGain(); g.gain.setValueAtTime(0, 0); for (const [t, v] of points) g.gain.linearRampToValueAtTime(v, t); g.connect(c.destination); return g; };
const filter = (c, type, f, q = 1) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
const tone = (c, type, f0, f1, len, out) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, 0); o.frequency.exponentialRampToValueAtTime(f1, len); o.connect(out); o.start(0); o.stop(len); };
const whistle = (c, len) => { const g = env(c, [[0.02, 0.28], [len - 0.05, 0.28], [len, 0]]), am = c.createGain(), l = c.createOscillator(), d = c.createGain(); am.gain.value = 0.6; l.frequency.value = 32; d.gain.value = 0.4; l.connect(d).connect(am.gain); l.start(); am.connect(g); tone(c, 'sine', 2350, 2300, len, am); tone(c, 'sine', 2790, 2740, len, am); };

const MAKE = {
  // 綱のきしみと踏んばり。繰り返して鳴らし、相手が吸う間だけ消す
  strain: [2, c => {
    const g = c.createGain(); g.connect(c.destination);
    const n = noise(c, 2, true); n.connect(filter(c, 'lowpass', 420)).connect(g); n.start();
    for (let i = 0; i < 9; i++) {
      const t = 0.1 + i * 0.205, o = c.createOscillator(), e = c.createGain(), f = filter(c, 'bandpass', 620 + (i * 137) % 300, 7);
      o.type = 'sawtooth'; o.frequency.setValueAtTime(70 + (i * 31) % 40, t); o.frequency.linearRampToValueAtTime(95 + (i * 17) % 40, t + 0.15);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.5, t + 0.04); e.gain.linearRampToValueAtTime(0, t + 0.16); o.connect(f).connect(e).connect(g); o.start(t); o.stop(t + 0.17);
    }
  }],
  // 観客のざわめき（繰り返し）と歓声
  crowd: [3, c => { for (const [f, q, a] of [[420, 0.8, 0.5], [900, 1.2, 0.35], [1900, 1.4, 0.12]]) { const n = noise(c, 3), g = c.createGain(), l = c.createOscillator(), d = c.createGain(); g.gain.value = a * 0.7; l.frequency.value = [1, 1.667, 2.333][[420, 900, 1900].indexOf(f)]; d.gain.value = a * 0.3; l.connect(d).connect(g.gain); l.start(); n.connect(filter(c, 'bandpass', f, q)).connect(g).connect(c.destination); n.start(); } }],
  roar: [2.2, c => { for (const [f, a] of [[520, 0.8], [1050, 0.7], [2300, 0.3]]) { const n = noise(c, 2.2), b = filter(c, 'bandpass', f, 1.3); b.frequency.setValueAtTime(f * 0.7, 0); b.frequency.linearRampToValueAtTime(f * 1.15, 0.5); n.connect(b).connect(env(c, [[0.18, a], [0.9, a * 0.8], [2.2, 0]])); n.start(); } }],
  surge: [1.5, c => { for (let i = 0; i < 9; i++) { const t = i * 0.15, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.14); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.55 + i * 0.05, t + 0.006); g.gain.linearRampToValueAtTime(0, t + 0.15); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.16); } }],
  heart: [0.5, c => { for (const [t, a] of [[0, 0.9], [0.17, 0.6]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(75, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.13); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.01); g.gain.linearRampToValueAtTime(0, t + 0.15); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.16); } }],
  // 掛け声の代わりの、手をたたく音（応援団がずらして鳴らす）
  clap: [0.2, c => { const n = noise(c, 0.2); n.connect(filter(c, 'bandpass', 1500, 1.1)).connect(env(c, [[0.003, 0.9], [0.03, 0.35], [0.16, 0]])); n.start(); }],
  drum: [0.35, c => { tone(c, 'sine', 170, 70, 0.33, env(c, [[0.005, 0.8], [0.33, 0]])); }],
  pull: [0.6, c => whistle(c, 0.55)],
  good: [0.45, c => { tone(c, 'sine', 130, 45, 0.3, env(c, [[0.005, 0.8], [0.3, 0]])); const n = noise(c, 0.45); n.connect(filter(c, 'bandpass', 900)).connect(env(c, [[0.02, 0.35], [0.43, 0]])); n.start(); }],
  perfect: [0.8, c => {
    tone(c, 'sine', 160, 38, 0.45, env(c, [[0.004, 1], [0.45, 0]]));
    const n = noise(c, 0.6); n.connect(filter(c, 'bandpass', 1100)).connect(env(c, [[0.02, 0.5], [0.58, 0]])); n.start();
    for (const f of [523, 784, 1047]) tone(c, 'triangle', f, f * 1.002, 0.75, env(c, [[0.01, 0.16], [0.75, 0]]));
  }],
  firm: [0.16, c => tone(c, 'triangle', 120, 90, 0.15, env(c, [[0.004, 0.55], [0.15, 0]]))],
  slip: [0.7, c => { const f = filter(c, 'bandpass', 2400, 1.5); f.frequency.setValueAtTime(2600, 0); f.frequency.exponentialRampToValueAtTime(400, 0.5); const n = noise(c, 0.7); n.connect(f).connect(env(c, [[0.03, 0.8], [0.45, 0.3], [0.65, 0]])); n.start(); }],
  win: [1.3, c => { [523, 659, 784, 1047].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = i * 0.13; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.02); g.gain.linearRampToValueAtTime(0, t + 0.7); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.75); }); }],
  lose: [1, c => { [392, 330, 262].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = i * 0.2; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.02); g.gain.linearRampToValueAtTime(0, t + 0.45); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.5); }); }],
};

// ---- 曲 ----  運動会の徒競走ふうのギャロップ（オリジナル）。16小節を、伴奏（base）・旋律（tune）・追いこみ（drive）の3枚に分けて重ねる
const SR = 22050, BEAT = 60 / 156, BAR = BEAT * 4, BARS = 16, SONG = BAR * BARS, S16 = BEAT / 4;
const midi = n => 440 * 2 ** ((n - 69) / 12);
const PITCH = { C: 60, D: 62, E: 64, F: 65, G: 67, A: 69, B: 71, c: 72, d: 74, e: 76, f: 77, q: 78, g: 79, a: 81, b: 83, k: 84, l: 86, m: 88 };
// [音, 長さ(8分音符)]。. は休み
const TUNE = 'g1 g1 g1 e1 c2 e2|g1 a1 g1 e1 g2 .2|f1 f1 f1 d1 B2 d2|f1 g1 f1 d1 f2 .2|e1 e1 e1 c1 G2 c2|e1 f1 g1 a1 b1 k1 b1 a1|g1 q1 g1 a1 g1 f1 e1 d1|c2 g1 g1 c2 .2|a2 a1 b1 k2 a2|g2 g1 a1 g2 e2|f2 f1 g1 f2 d2|e2 g2 k2 .2|a1 b1 k1 b1 a1 g1 f1 a1|g1 a1 g1 e1 c1 e1 g1 k1|b1 a1 g1 f1 e1 d1 c1 B1|c1 g1 e1 g1 c2 .2';
const CHORD = { C: [48, 43, [64, 67, 72]], G: [43, 50, [62, 65, 71]], F: [41, 48, [60, 65, 69]] }, HARMONY = 'CCGGCCGCFCGCFCGC';
const hit = (c, out, t, f0, f1, len, vol, type = 'sine') => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.6); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len); };
const snap = (c, out, n, t, f, q, len, vol) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = n; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(filter(c, 'bandpass', f, q)).connect(g).connect(out); s.start(t, (t * 7.3) % 0.4); s.stop(t + len); };
// 金管：のこぎり波を、吹きはじめだけ明るくする
const brass = (c, out, t, f, len, vol, bright) => { const o = c.createOscillator(), p = c.createOscillator(), l = filter(c, 'lowpass', f * 2, 0.7), g = c.createGain(); o.type = p.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.985, t); o.frequency.linearRampToValueAtTime(f, t + 0.03); p.frequency.value = f * 1.003; l.frequency.setValueAtTime(f * 1.5, t); l.frequency.linearRampToValueAtTime(f * bright, t + 0.04); l.frequency.linearRampToValueAtTime(f * bright * 0.6, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.018); g.gain.setValueAtTime(vol * 0.8, t + Math.max(0.02, len - 0.04)); g.gain.linearRampToValueAtTime(0, t + len); o.connect(l); p.connect(l); l.connect(g).connect(out); for (const x of [o, p]) { x.start(t); x.stop(t + len); } };
const mallet = (c, out, t, f, vol) => { hit(c, out, t, f, f, 0.20, vol); hit(c, out, t, f * 3.93, f * 3.93, 0.05, vol * 0.45); };
const melody = fn => TUNE.split('|').forEach((bar, b) => { let t = b * BAR; for (const w of bar.split(' ')) { const len = Number(w[1]) * BEAT / 2; if (PITCH[w[0]]) fn(t, midi(PITCH[w[0]]), len); t += len; } });
const SONGS = {
  base: c => {
    const n = noise(c, 1).buffer, o = c.destination;
    for (let b = 0; b < BARS; b++) { const [root, fifth, up] = CHORD[HARMONY[b]]; for (let i = 0; i < 4; i++) {
      const t = b * BAR + i * BEAT; brass(c, o, t, midi(i % 2 ? fifth : root) / (root > 45 ? 1 : 1), BEAT * 0.42, 0.34, 3.2);            // ブン
      for (const k of up) brass(c, o, t + BEAT / 2, midi(k), BEAT * 0.26, 0.075, 3.5);                      // チャッ
      hit(c, o, t, 95, 48, 0.16, i % 2 ? 0.30 : 0.55); snap(c, o, n, t + BEAT / 2, 2100, 0.7, 0.09, 0.42); if (i === 3) { snap(c, o, n, t + S16 * 3, 2100, 0.7, 0.05, 0.22); }
    } if (b % 4 === 0) snap(c, o, n, b * BAR, 7200, 0.5, 0.9, 0.30); }
  },
  tune: c => { const o = c.destination; melody((t, f, len) => { brass(c, o, t, f, len * 0.82, 0.22, 4.5); mallet(c, o, t, f * 2, 0.20); }); },
  drive: c => {
    const n = noise(c, 1).buffer, o = c.destination;
    for (let i = 0; i < BARS * 16; i++) { const t = i * S16, a = i % 4 === 0 ? 0.42 : i % 4 === 2 ? 0.30 : 0.17; snap(c, o, n, t, 2300, 0.6, 0.06, a); hit(c, o, t, 210, 180, 0.05, a * 0.5, 'triangle'); }     // 小太鼓の刻み
    for (let b = 0; b < BARS; b++) { const up = CHORD[HARMONY[b]][2]; for (let i = 0; i < 8; i++) mallet(c, o, b * BAR + i * BEAT / 2 + S16, midi(up[[0, 1, 2, 1, 0, 2, 1, 2][i]] + 24), 0.09); if (b % 2 === 0) snap(c, o, n, b * BAR, 6500, 0.4, 0.7, 0.42); hit(c, o, b * BAR, 80, 40, 0.3, 0.6); hit(c, o, b * BAR + BEAT * 2, 80, 40, 0.3, 0.5); }
  },
};
const songs = async (Off, buf) => { const len = Math.round(SONG * SR); await Promise.all(Object.entries(SONGS).map(async ([k, make]) => {
  const c = new Off(1, len + SR, SR); make(c); const all = (await c.startRendering()).getChannelData(0), b = new Off(1, 1, SR).createBuffer(1, len, SR), d = b.getChannelData(0);
  d.set(all.subarray(0, len)); for (let i = 0; i < SR; i++) d[i] += all[len + i]; buf['song_' + k] = b;   // 終わりの余韻を頭に重ね、切れ目をなくす
})); };

export function createAudio(muted) {
  const buf = {}; let ctx, master, strain, crowd, last = -1, lastC = -1; const layers = [], levels = [-1, -1, -1];
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, Ctx = window.AudioContext || window.webkitAudioContext;
  const load = async () => {
    if (!Off || !Ctx) return;
    await Promise.all(Object.entries(MAKE).map(async ([k, [len, make]]) => { const c = new Off(1, Math.ceil(len * RATE), RATE); make(c); buf[k] = await c.startRendering(); })); await songs(Off, buf);
    ctx = new Ctx({ latencyHint: 'interactive' });
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    strain = ctx.createGain(); strain.gain.value = 0; strain.connect(master);
    const s = ctx.createBufferSource(); s.buffer = buf.strain; s.loop = true; s.connect(strain); s.start();
    crowd = ctx.createGain(); crowd.gain.value = 0; crowd.connect(master); const w = ctx.createBufferSource(); w.buffer = buf.crowd; w.loop = true; w.connect(crowd); w.start();
    const t0 = ctx.currentTime + 0.05; for (const k in SONGS) { const g = ctx.createGain(), q = ctx.createBufferSource(); g.gain.value = 0; g.connect(master); q.buffer = buf['song_' + k]; q.loop = true; q.connect(g); q.start(t0); layers.push(g); }
  };
  return {
    // 音が作れない端末でも、待たせずに遊べるようにする
    ready: Promise.race([load().catch(() => {}), new Promise(r => setTimeout(r, 9000))]),
    names: () => Object.keys(buf), buf,
    unlock() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); },
    // 3枚の音量。相手が吸う間は、すぐに消える
    bgm(...v) { v.forEach((x, i) => { if (layers[i] && x !== levels[i]) { levels[i] = x; layers[i].gain.setTargetAtTime(x, ctx.currentTime, x ? 0.10 : 0.02); } }); },
    crowd(level) { if (crowd && level !== lastC) { lastC = level; crowd.gain.setTargetAtTime(level, ctx.currentTime, level ? 0.12 : 0.03); } },
    play(k) { if (!ctx || !buf[k] || muted) return; const s = ctx.createBufferSource(); s.buffer = buf[k]; s.connect(master); s.start(); },
    strain(level) { if (strain && level !== last) { last = level; strain.gain.setTargetAtTime(level, ctx.currentTime, 0.02); } },
    mute(on) { muted = on; if (master) master.gain.value = on ? 0 : 0.8; },
    sleep(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); },
  };
}
