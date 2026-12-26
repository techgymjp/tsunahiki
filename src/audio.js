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

export function createAudio(muted) {
  const buf = {}; let ctx, master, strain, crowd, last = -1, lastC = -1;
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, Ctx = window.AudioContext || window.webkitAudioContext;
  const load = async () => {
    if (!Off || !Ctx) return;
    await Promise.all(Object.entries(MAKE).map(async ([k, [len, make]]) => { const c = new Off(1, Math.ceil(len * RATE), RATE); make(c); buf[k] = await c.startRendering(); }));
    ctx = new Ctx({ latencyHint: 'interactive' });
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    strain = ctx.createGain(); strain.gain.value = 0; strain.connect(master);
    const s = ctx.createBufferSource(); s.buffer = buf.strain; s.loop = true; s.connect(strain); s.start();
    crowd = ctx.createGain(); crowd.gain.value = 0; crowd.connect(master); const w = ctx.createBufferSource(); w.buffer = buf.crowd; w.loop = true; w.connect(crowd); w.start();
  };
  return {
    // 音が作れない端末でも、待たせずに遊べるようにする
    ready: Promise.race([load().catch(() => {}), new Promise(r => setTimeout(r, 4000))]),
    names: () => Object.keys(buf),
    unlock() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); },
    crowd(level) { if (crowd && level !== lastC) { lastC = level; crowd.gain.setTargetAtTime(level, ctx.currentTime, level ? 0.12 : 0.03); } },
    play(k) { if (!ctx || !buf[k] || muted) return; const s = ctx.createBufferSource(); s.buffer = buf[k]; s.connect(master); s.start(); },
    strain(level) { if (strain && level !== last) { last = level; strain.gain.setTargetAtTime(level, ctx.currentTime, 0.02); } },
    mute(on) { muted = on; if (master) master.gain.value = on ? 0 : 0.8; },
    sleep(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); },
  };
}
