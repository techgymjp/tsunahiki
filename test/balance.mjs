// いろいろな遊び方の代役を戦わせ、「見て引く人だけが勝つ」ことを確かめる。
import assert from 'node:assert/strict';
import { CFG, OPPONENT } from '../src/config.js';
import { createMatch, opponentAt, press, release, step } from '../src/sim.js';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.2832 * rnd());

function play(bot) {
  const m = createMatch(CFG, OPPONENT), dt = 1 / 120;
  while (!m.over) { bot(m); step(m, dt); }
  return m;
}
// 吸い始めから mean 秒後に押し、hold 秒引いて離す
const reader = (mean, sd, hold) => {
  let plan = -1, at = 0, off = 0;
  return m => {
    const { firm, inhale } = m.opp, cyc = firm + inhale;
    const next = Math.max(0, Math.floor((m.t - 0.6) / cyc)); // 吸い終わる頃の押しも同じ回に入れる
    if (m.t > 0 && next !== plan && !at) { plan = next; at = next * cyc + firm + mean + gauss() * sd; }
    if (at && m.t >= at) { press(m); off = m.t + hold; at = 0; }
    if (m.held && m.t >= off) release(m);
  };
};
const masher = (hz, duty = 0.5) => m => {
  if (m.t < 0) return;
  (m.t * hz) % 1 < duty ? press(m) : release(m);
};
const random = () => { let n = 0; return m => { if (m.t > n) { m.held ? release(m) : press(m); n = m.t + 0.2 + rnd() * 1.4; } }; };

const bots = {
  '間を覚えて押す（遅れ0.12秒）': [() => reader(0.12, 0.06, 1.1), 1],
  '見てから押す（遅れ0.33秒）': [() => reader(0.33, 0.06, 1.1), 1],
  '見てから押すが、すぐ離す': [() => reader(0.33, 0.06, 0.3), null],
  '遅い人（遅れ0.5秒）': [() => reader(0.5, 0.1, 0.8), null],
  '何もしない': [() => () => {}, 0],
  '押しっぱなし（滑ったら押し直す）': [() => m => press(m), 0],
  'でたらめ': [random, 0.25],
};
for (const hz of [1, 1.5, 2, 3, 5, 8, 12]) bots[`連打 毎秒${hz}回`] = [() => masher(hz), 0];
for (const hz of [3, 6]) bots[`軽い連打 毎秒${hz}回`] = [() => masher(hz, 0.15), 0];

for (const [name, [make, want]] of Object.entries(bots)) {
  const r = Array.from({ length: 200 }, () => play(make()));
  const avg = f => r.reduce((a, m) => a + f(m), 0) / r.length;
  const win = avg(m => +(m.result === 'win'));
  console.log(`勝率${(win * 100).toFixed(0).padStart(4)}%  印${avg(m => m.pos).toFixed(2).padStart(6)}m  ${avg(m => m.t).toFixed(1).padStart(5)}秒  滑り${avg(m => m.slips).toFixed(1)}  ${name}`);
  if (want === 1) assert(win > 0.9, name);
  if (want !== null && want < 1) assert(win <= want + 0.1, name);
}

// 判定の境目
const hitAt = d => { const m = createMatch(CFG, OPPONENT); while (m.t < OPPONENT.firm + d) step(m, 1 / 1000); m.events = []; press(m); return m.events[0].type; };
assert.equal(hitAt(-0.02), 'firm');
assert.equal(hitAt(0.01), 'perfect');
assert.equal(hitAt(CFG.displayLag + 0.19), 'perfect');
assert.equal(hitAt(CFG.displayLag + 0.22), 'good');
assert.equal(hitAt(CFG.displayLag + 0.52), 'weak');
const m = createMatch(CFG, OPPONENT);
assert.equal(opponentAt(m, 2.1).inhaling, true);
assert.equal(opponentAt(m, 2.1 + 2.7 * 8).inhaling, true);
console.log('ok');
