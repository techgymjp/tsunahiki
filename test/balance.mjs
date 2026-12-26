// いろいろな遊び方の代役を6組と戦わせ、「見て引く人だけが勝つ」ことを確かめる。
import assert from 'node:assert/strict';
import { CFG, OPPONENTS, dailyOpponent } from '../src/config.js';
import { createMatch, heave, lower, press, release, step, surgingNow } from '../src/sim.js';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.2832 * rnd());
function play(opp, bot) {
  const m = createMatch(CFG, opp), dt = 1 / 120;
  while (!m.over) { bot(m); step(m, dt); }
  return m;
}
// 吸うのを見て mean 秒後に押す。総攻めは少し遅れて踏ん張る。ふりには fool の割合でだまされる
const reader = (mean, sd, { guard = true, fool = 0.3, miss = 0.05, drag = 0 } = {}) => {
  let n = -1, at = 9, off = 0, braced = -1, lastTry = -1, trick = false;
  return m => {
    const f = m.foe; if (m.t < 0) return;
    if (f.n !== n) { n = f.n; at = rnd() < miss ? 9 : mean + gauss() * sd; trick = rnd() < fool; }
    if (f.inhaling && !f.hit && !m.held && f.since >= at && !f.broken) { press(m); off = m.t + (guard && f.deep ? 1.9 : 1.0); }
    if (f.feint > 0.3 && trick) { trick = false; press(m); off = m.t + 0.3; }
    if (guard && surgingNow(m) && f.since > 0.35 && braced !== n && !m.held && m.breath > 0.4) { braced = n; press(m); off = m.t + 0.9; }
    if (drag && m.held) { lower(m, surgingNow(m) && f.since > 0.4); if (f.hit && !f.heaved && f.inhaling && f.since > at + 0.25 && !(m.wait > 0) && lastTry !== n) { lastTry = n; if (rnd() < drag) heave(m); } }
    if (m.held && (m.t >= off || m.breath < 0.08)) release(m);
  };
};
const masher = (hz, duty = 0.5) => m => { if (m.t >= 0) (m.t * hz) % 1 < duty ? press(m) : release(m); };
const random = () => { let n = 0; return m => { if (m.t > n) { m.held ? release(m) : press(m); n = m.t + 0.2 + rnd() * 1.4; } }; };

const bots = [
  ['間を覚えて押す', () => reader(0.15, 0.07), 0.85, 1],
  ['だいたい合う', () => reader(0.24, 0.1, { miss: 0.1 }), 0.4, 1],
  ['だいたい合い、上下も使う', () => reader(0.24, 0.1, { miss: 0.1, drag: 0.8 }), 0.55, 1],
  ['途中でこつをつかむ', () => { const a = reader(0.45, 0.1, { miss: 0.4, fool: 1 }), b = reader(0.13, 0.05, { miss: 0, fool: 0 }); return m => (m.t < 13 ? a : b)(m); }, 0.2, 1],
  ['見てから押す', () => reader(0.33, 0.06), 0, 1],
  ['見て押すが総攻めに無防備', () => reader(0.33, 0.06, { guard: false }), 0, 1],
  ['何もしない', () => () => {}, 0, 0],
  ['押しっぱなし', () => m => press(m), 0, 0.05],
  ['でたらめ', random, 0, 0.12],
  ...[1, 2, 4, 8].map(hz => [`連打 毎秒${hz}回`, () => masher(hz), 0, 0.05]),
  ['上へ払い続ける', () => m => { press(m); heave(m); }, 0, 0.05],
  ['腰を落としたまま', () => m => { press(m); lower(m, true); }, 0, 0.05],
  ['連打しながら払う', () => { const a = masher(2); return m => { a(m); heave(m); }; }, 0, 0.05],
  ['軽い連打', () => masher(4, 0.15), 0, 0.05],
];
const bad = [];
for (const [name, make, lo, hi] of bots) {
  const row = OPPONENTS.map(o => {
    const r = Array.from({ length: 150 }, () => play(o, make())), win = r.filter(m => m.result === 'win').length / r.length;
    if (win < lo || win > hi) bad.push(`${name} 対 ${o.id}: ${win}`);
    const sec = r.reduce((a, m) => a + m.t, 0) / r.length, back = r.filter(m => m.comeback).length / r.length;
    return `${(win * 100).toFixed(0).padStart(3)}% ${sec.toFixed(0)}秒 逆${(back * 100).toFixed(0).padStart(2)}`;
  });
  console.log(row.join(' | '), name);
}

// 今日の相手：どの日も、引けば勝てて、連打では勝てない
{ const rate = (o, make, n) => Array.from({ length: n }, () => play(o, make())).filter(m => m.result === 'win').length / n, all = [];
  for (let d = 0; d < 120; d++) { const day = new Date(Date.UTC(2026, 0, 1 + d * 3)).toISOString().slice(0, 10), o = dailyOpponent(day); assert.deepEqual(o, dailyOpponent(day));
    const a = rate(o, () => reader(0.15, 0.07), 24), b = rate(o, () => reader(0.24, 0.1, { miss: 0.1 }), 24), c = rate(o, () => masher(2), 4); all.push(b); if (a < 0.8 || b < 0.25 || c > 0.25) bad.push(`${day}: ${a} ${b} ${c} ${JSON.stringify(o)}`); }
  all.sort((a, b) => a - b); console.log('今日の相手（だいたい合う人の勝率）', '低い日', all[6].toFixed(2), 'ふつう', all[60].toFixed(2), '高い日', all[113].toFixed(2)); }

// 判定の境目
const o = OPPONENTS[0], hitAt = d => { const m = createMatch(CFG, o); while (m.t < 2 + d) step(m, 1 / 1000); m.events = []; press(m); return m.events[0].type; };
assert.equal(hitAt(-0.02), 'firm'); assert.equal(hitAt(0.01), 'perfect'); assert.equal(hitAt(CFG.displayLag + 0.19), 'perfect');
assert.equal(hitAt(CFG.displayLag + 0.22), 'good'); assert.equal(hitAt(CFG.displayLag + 0.52), 'weak');
// 3回続けて決めると総崩れ
{ const m = play(o, reader(0.1, 0, { miss: 0 })); assert(m.breaks >= 1); }
assert.deepEqual(bad, []);
console.log('ok');
