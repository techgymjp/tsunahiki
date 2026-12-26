// ふたりで対戦する1本の計算だけ。sim.js と同じく、画面にも時計にも触らない。
// p[0] は綱の印を＋へ、p[1] は−へ引く。指を離している間は息を吸っていて、その吸い始めが相手のねらい目。
const player = () => ({ breath: 1, held: false, low: false, wait: 0, since: 9, hit: true, slip: 0, startUsed: false, perfects: 0, touched: false });

export function createDuel(cfg, beat = cfg.callBeat) {
  return { cfg, beat, t: -(beat * 3 + cfg.callLead), pos: 0, pending: 0, call: -1, p: [player(), player()], last: false, brink: [false, false], over: false, result: null, events: [] };
}
const sign = i => i ? -1 : 1;
const gainOf = (m, i) => m.brink[i] ? m.cfg.brinkGain : m.last ? m.cfg.lastGain : 1;

// 相手の吸い始めに合ったかを見る。1回の息に当たりは1回だけ
function strike(m, i) {
  const c = m.cfg, d = c.duel, o = m.p[1 - i], me = m.p[i], late = Math.max(0, o.since - c.displayLag);
  if (o.held || o.slip > 0) { m.events.push({ type: o.held && o.faked > 0 ? 'fooled' : 'firm', p: i }); return false; }
  if (o.hit || late > d.goodWindow) { m.events.push({ type: 'weak', p: i }); return false; }
  const perfect = late <= d.perfectWindow, gain = (perfect ? d.perfectGain : d.goodGain) * gainOf(m, i);
  o.hit = true; if (perfect) me.perfects++; m.pending += gain * sign(i);
  m.events.push({ type: perfect ? 'perfect' : 'good', p: i, gain }); return true;
}

export function press(m, i) {
  const c = m.cfg, q = m.p[i]; if (m.over || q.held || q.slip > 0) return;
  const rested = q.since; q.held = true; q.touched = true;
  if (m.t < c.startWindow + c.displayLag && !q.startUsed) {
    if (m.t >= -c.startEarly) { q.startUsed = true; m.pending += c.startGain * sign(i); m.events.push({ type: 'start', p: i, gain: c.startGain }); }
    return;
  }
  q.faked = rested < 0.35 ? 0.45 : 0;            // すぐ握りなおしたら「吸うふり」
  q.breath -= c.duel.pressCost + (q.faked ? c.duel.fakeCost : 0); if (q.breath <= 0) return slip(m, i);
  if (rested >= c.setTime && !m.p[1 - i].held) strike(m, i);
}
export function release(m, i) { const q = m.p[i]; if (!q.held) return; q.held = q.low = false; q.since = 0; q.hit = m.t < 0; }
export function lower(m, i, on) { m.p[i].low = on && m.p[i].held; }
export function heave(m, i) {
  const c = m.cfg, q = m.p[i]; if (m.over || !q.held || m.t < 0 || q.wait > 0) return;
  q.low = false; q.wait = c.heaveWait; const ok = strike(m, i);
  q.breath -= ok ? c.heaveCost : c.duel.missCost; if (q.breath <= 0) slip(m, i);
}
function slip(m, i) {
  const c = m.cfg, q = m.p[i]; q.breath = 0; q.held = q.low = false; q.since = 0; q.hit = true; q.slip = c.slipTime;
  m.pending -= c.slipLoss * sign(i); m.events.push({ type: 'slip', p: i, gain: -c.slipLoss });
}

export function step(m, dt) {
  if (m.over) return;
  const c = m.cfg, d = c.duel, [a, b] = m.p; m.t += dt;
  const call = Math.min(3, Math.floor(m.t / m.beat + 3 + 1e-9));
  if (call > m.call && call >= 0) { m.call = call; m.events.push({ type: 'call', index: call }); }
  for (const q of m.p) if (!q.held) q.since += dt;
  if (m.t < 0) return;

  let v = 0;
  for (let i = 0; i < 2; i++) {
    const q = m.p[i], o = m.p[1 - i];
    q.wait = Math.max(0, q.wait - dt); q.slip = Math.max(0, q.slip - dt); q.faked = Math.max(0, (q.faked || 0) - dt);
    if (q.held) { q.breath -= c.holdDrain * (q.low ? d.lowDrain : 1) * dt; if (q.breath <= 0) slip(m, i); }
    else if (q.since > c.recoverDelay) q.breath = Math.min(1, q.breath + c.recover * dt);
    if (q.held && !o.held) v += d.dragged * (q.low ? 0.5 : 1) * (m.brink[1 - i] ? c.brinkDrag : 1) * sign(i);
    else if (q.held && !q.low && o.low) v += d.lowDrag * sign(i);
  }
  const jump = m.pending * (1 - Math.exp(-dt / c.moveTau)); m.pending -= jump; m.pos += v * dt + jump;

  for (let i = 0; i < 2; i++) {
    const mine = m.pos * sign(i);
    if (!m.brink[i] && mine <= -c.brinkAt) { m.brink[i] = true; m.events.push({ type: 'brink', p: i }); }
    else if (m.brink[i] && mine > -c.brinkAt + 1.2) m.brink[i] = false;
  }
  if (!m.last && m.t >= c.timeLimit - c.lastTime) { m.last = true; m.events.push({ type: 'last' }); }
  const even = Math.abs(m.pos) < d.evenWithin;
  if (Math.abs(m.pos) >= c.winDistance || (m.t >= c.timeLimit && (!even || m.t >= c.timeLimit + d.overtime))) {
    m.over = true; a.held = b.held = a.low = b.low = false; m.pos = Math.max(-c.winDistance, Math.min(c.winDistance, m.pos));
    m.result = even ? 'draw' : m.pos > 0 ? 'win' : 'lose';       // p[0] から見た結果
    m.events.push({ type: 'over', result: m.result });
  }
}
