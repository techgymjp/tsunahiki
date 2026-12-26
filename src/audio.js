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

// ---- 曲 ----  祭りばやし風のオリジナル。8小節を、太鼓（base）・笛（tune）・追い太鼓（drive）の3枚に分けて重ねる
const BEAT = 60 / 136, BAR = BEAT * 4, SONG = BAR * 8, S16 = BEAT / 4;
const hit = (c, out, t, f0, f1, len, vol, type = 'sine') => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.6); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len); };
const snap = (c, out, n, t, f, q, len, vol) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = n; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(filter(c, 'bandpass', f, q)).connect(g).connect(out); s.start(t, (t * 7.3) % 0.7); s.stop(t + len); };
const grid = (pat, fn) => { for (let b = 0; b < 8; b++) { const p = pat[b % pat.length]; for (let i = 0; i < 16; i++) if (p[i] !== '.') fn((b * 16 + i) * S16 + (i % 2 ? S16 * 0.16 : 0), p[i], b); } };   // 裏を少し遅らせて、はねる
const NOTE = { D: 293.66, E: 329.63, G: 392, A: 440, C: 523.25, d: 587.33, e: 659.26, g: 783.99, a: 880, c: 1046.5 };
// 笛：[音, 長さ(8分音符)]。. は休み
const FLUTE = 'a3 g1 e2 g2|a2 c1 a1 g2 .2|e3 d1 e1 g1 e2|d2 C1 A1 A2 .2|a1 a1 g1 a1 c2 a2|g1 a1 g1 e1 d2 e2|g2 e1 d1 C1 d1 e1 C1|A4 .4';
const SONGS = {
  base: c => {
    const n = noise(c, 1).buffer, o = c.destination;
    grid(['O..o..O...o.O...', 'O..o..O.o.o.O.o.', 'O..o..O...o.O...', 'O.oo..O.O.O.o.oo'], (t, k) => { const v = k === 'O' ? 0.8 : 0.42; hit(c, o, t, 118, 56, 0.42, v); snap(c, o, n, t, 380, 0.8, 0.07, v * 0.5); });
    grid(['x.xxx.xxx.xxx.xx'], (t, k, b) => { const i = Math.round(t / S16) % 4 === 0; hit(c, o, t, 2630, 2620, i ? 0.16 : 0.05, i ? 0.075 : 0.035, 'triangle'); hit(c, o, t, 4170, 4160, i ? 0.10 : 0.04, i ? 0.04 : 0.02); });
    // 三味線ふうの低い弦
    grid(['A..A..E.A..G..E.', 'A..A..C.A..G..E.', 'D..D..A.D..E..G.', 'A..A..E.G..E..A.'], (t, k) => { const g = c.createGain(); g.gain.value = 0.55; g.connect(filter(c, 'lowpass', 1500, 0.8)).connect(o); hit(c, g, t, NOTE[k] / 2, NOTE[k] / 2 - 0.5, 0.26, 0.30, 'sawtooth'); snap(c, o, n, t, 2200, 1.5, 0.02, 0.10); });
  },
  tune: c => {
    const n = noise(c, 1).buffer; FLUTE.split('|').forEach((bar, b) => { let t = b * BAR; for (const w of bar.split(' ')) {
      const f = NOTE[w[0]], len = Number(w[1]) * BEAT / 2, at = t; t += len; if (!f) continue;
      const g = c.createGain(), v = c.createOscillator(), vd = c.createGain(), end = at + len * 0.94; v.frequency.value = 5.6; vd.gain.setValueAtTime(0, at); vd.gain.linearRampToValueAtTime(f * 0.012, at + Math.min(0.3, len)); v.connect(vd); v.start(at); v.stop(end);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.42, at + 0.03); g.gain.setValueAtTime(0.36, Math.max(at + 0.04, end - 0.05)); g.gain.linearRampToValueAtTime(0, end); g.connect(c.destination);
      for (const [k, a] of [[1, 0.75], [2, 0.2], [3, 0.06]]) { const o = c.createOscillator(), h = c.createGain(); h.gain.value = a; o.frequency.setValueAtTime(f * k * 1.12, at); o.frequency.exponentialRampToValueAtTime(f * k, at + 0.035); vd.connect(o.frequency); o.connect(h).connect(g); o.start(at); o.stop(end); }   // 指打ちの前打音
      const s = c.createBufferSource(), h = c.createGain(); s.buffer = n; s.loop = true; h.gain.value = 0.16; s.connect(filter(c, 'bandpass', f * 2, 2)).connect(h).connect(g); s.start(at); s.stop(end);
    } });
  },
  drive: c => {
    const n = noise(c, 1).buffer, o = c.destination;
    grid(['T.ttT.ttT.ttTttt', 'T.ttT.ttTtTtTTTT'], (t, k) => { const v = k === 'T' ? 0.42 : 0.2; hit(c, o, t, 460, 330, 0.09, v, 'triangle'); snap(c, o, n, t, 2600, 0.9, 0.05, v * 0.8); });
    grid(['O...O...O...O.O.'], t => { hit(c, o, t, 92, 44, 0.5, 0.75); });
  },
};
const songs = async (Off, buf) => { const len = Math.round(SONG * RATE); await Promise.all(Object.entries(SONGS).map(async ([k, make]) => {
  const c = new Off(1, len + RATE, RATE); make(c); const all = (await c.startRendering()).getChannelData(0), b = new Off(1, 1, RATE).createBuffer(1, len, RATE), d = b.getChannelData(0);
  d.set(all.subarray(0, len)); for (let i = 0; i < RATE; i++) d[i] += all[len + i]; buf['song_' + k] = b;   // 終わりの余韻を頭に重ね、切れ目をなくす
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
