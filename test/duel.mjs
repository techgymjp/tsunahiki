// ふたり対戦のつり合い。癖の違う人どうしを、席を入れかえながら戦わせる
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { createDuel, heave, lower, press, release, step } from '../src/duel.js';
const rng = s => () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };
// react: 相手が離してから手が動くまで  rest: 息を残す量  feint: ふりをする割合  wary: ふりを疑って少し待つ
function human({ react = 0.3, spread = 0.05, rest = 0.3, fill = 0.8, feint = 0, attack = 1, wary = false }) {
  return (m, i, r) => {
    const s = { at: -1, seen: false, back: -1, next: 1 + r() * 2, rest: rest + r() * 0.15, fill: fill - r() * 0.15 };
    return () => {
      const q = m.p[i], o = m.p[1 - i]; if (m.t < 0) return;
      if (!o.held && !s.seen) { s.seen = true; if (r() < attack) s.at = m.t + react + (r() - 0.5) * 2 * spread; } if (o.held) s.seen = false;
      if (s.at > 0 && m.t >= s.at) { s.at = -1; if (wary && o.held) return; q.held ? heave(m, i) : press(m, i); }
      if (s.back > 0 && m.t >= s.back) { s.back = -1; press(m, i); return; }
      if (q.held && q.breath < s.rest) { release(m, i); s.rest = rest + r() * 0.15; }
      else if (q.held && m.t > s.next && q.breath > 0.55) { s.next = m.t + 1.2 + r() * 2; if (r() < feint) { release(m, i); s.back = m.t + 0.16 + r() * 0.05; } }
      else if (!q.held && s.back < 0 && !q.slip && q.breath > s.fill) { press(m, i); s.fill = fill - r() * 0.15; }
    };
  };
}
const kinds = {
  steady: human({}), quick: human({ react: 0.24 }), slow: human({ react: 0.5, spread: 0.12 }), faker: human({ feint: 0.7 }), calm: human({ attack: 0 }), wary: human({ react: 0.42, wary: true }),
  masher: (m, i) => () => { if (m.t >= 0) Math.floor(m.t * 12) % 2 ? press(m, i) : release(m, i); },
  swiper: (m, i) => () => { if (m.t < 0) return; const q = m.p[i]; if (q.held && q.breath < 0.2) release(m, i); else if (!q.held && q.breath > 0.7) press(m, i); heave(m, i); },
  holder: (m, i) => () => { if (m.t >= 0) press(m, i); }, idle: () => () => {},
  squat: (m, i) => () => { if (m.t < 0) return; const q = m.p[i]; if (q.held && q.breath < 0.15) release(m, i); else if (!q.held && q.breath > 0.9) press(m, i); lower(m, i, true); },
};
function bout(a, b, seed) { const r = rng(seed), m = createDuel(CFG, 0.6), f = [kinds[a](m, 0, r), kinds[b](m, 1, r)]; while (!m.over) { f[seed & 1](); f[1 - (seed & 1)](); step(m, 1 / 120); m.events.length = 0; } return m; }
function rate(a, b, n = 400) { let w = 0, t = 0; for (let k = 0; k < n; k++) { const sw = k % 2, m = bout(sw ? b : a, sw ? a : b, k * 7 + 3), res = m.result === 'draw' ? 0.5 : (m.result === 'win') !== !!sw ? 1 : 0; w += res; t += m.t; } return { w: w / n, t: t / n }; }
const table = {}; for (const a in kinds) { table[a] = {}; for (const b in kinds) table[a][b] = rate(a, b, 120).w.toFixed(2); }
if (process.argv.includes('-v')) { console.table(table); for (const k of ['steady', 'quick', 'faker', 'calm']) console.log(k, '同士の長さ', rate(k, k).t.toFixed(1)); }
let left = 0; for (let k = 0; k < 600; k++) left += bout('steady', 'steady', k).result === 'win' ? 1 : 0;
assert(Math.abs(left / 600 - 0.5) < 0.07, '席で有利不利が出ている ' + left / 600);
for (const bad of ['masher', 'swiper', 'holder', 'idle', 'squat', 'calm', 'slow']) { const x = rate('steady', bad).w; assert(x > 0.7, `駆け引きをしない${bad}に勝ちにくい ${x}`); }
const qk = rate('quick', 'steady').w, fk = rate('faker', 'steady').w;
assert(qk > 0.4, '速い人が負けこす ' + qk); assert(fk > 0.3 && fk < 0.75, '吸うふりが、強すぎるか弱すぎる ' + fk);
assert.equal(bout('idle', 'idle', 1).result, 'draw');
console.log('duel ok');
