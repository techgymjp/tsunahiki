// 1本の勝負の計算だけ。画面にも時計にも触らないので、node でそのまま試せる。
// pos は綱の印の位置。＋が自分の側、−が相手の側。t=0 が「プル」。
import { FEINT_TIME } from './config.js';

export function createMatch(cfg, opp, beat = cfg.callBeat) {
  const m = {
    cfg, opp, beat,
    t: -(beat * 3 + cfg.callLead),
    pos: 0, pending: 0,          // pending は、これから一気に動く残り
    worst: 0,                    // いちばん引かれた位置
    breath: 1, held: false, low: false, wait: 0, releasedFor: 9, slip: 0,
    call: -1, startBonus: false, startUsed: false,
    foe: { inhaling: false, since: 0, n: 0, firm: 0, inhale: 0, feintAt: -1, feint: -1, surging: false, deep: false, broken: 0, hit: false, heaved: false },
    streak: 0, brink: false, last: false,
    over: false, result: null,
    perfects: 0, goods: 0, heaves: 0, slips: 0, breaks: 0,
    delays: [],                  // 吸っている間に押した時の、吸い始めからの遅れ
    events: [],
  };
  beat_(m); return m;
}

// 次のひと息ぶんを決める
function beat_(m) {
  const f = m.foe, o = m.opp, r = o.late && m.pos >= o.late.at ? o.late.rhythm : o.rhythm, b = r[f.n % r.length];
  [f.firm, f.inhale] = b; f.feintAt = b[2] ?? -1;
  f.surging = isSurge(o, f.n); f.deep = isSurge(o, f.n + 1); f.since = 0; f.inhaling = false; f.hit = false; f.heaved = false; f.feint = -1;
  if (f.surging) f.feintAt = -1;
}
const isSurge = (o, n) => n >= o.surge && (n - o.surge) % o.every === 0;

// 相手の間だけを進める（題名の画面の見本にも使う）
export function stepFoe(m, dt) {
  const f = m.foe;
  if (f.broken > 0) { f.broken = Math.max(0, f.broken - dt); return; }
  const was = f.since; f.since += dt;
  if (!f.inhaling) {
    if (f.surging && was === 0) m.events.push({ type: 'surge' });
    f.feint = f.feintAt >= 0 && f.since >= f.feintAt && f.since < f.feintAt + FEINT_TIME ? f.since - f.feintAt : -1;
    if (f.since >= f.firm) { f.inhaling = true; f.since -= f.firm; f.feint = -1; }
  } else if (f.since >= f.inhale) {
    if (!f.hit) m.streak = 0;                    // 息を1回見のがすと、続きは切れる
    const rest = f.since - f.inhale; f.n++; beat_(m); if (!f.surging) f.since = rest;
  }
}
export const surgingNow = m => m.foe.surging && !m.foe.inhaling && m.foe.since < m.cfg.surgeTime && !m.foe.broken;

export function press(m) {
  if (m.over || m.held || m.slip > 0) return;
  const c = m.cfg, f = m.foe;
  m.held = true;

  if (m.t < c.startWindow + c.displayLag && !m.startUsed) {
    if (m.t >= -c.startEarly) { m.startUsed = true; m.startBonus = true; }
    return;                      // 号令より早い押しは、ただ握っているだけ
  }

  const ready = m.releasedFor >= c.setTime, surge = surgingNow(m);
  m.breath -= c.pressCost + (f.inhaling || surge || f.broken ? 0 : c.firmCost);
  if (m.breath <= 0) return slipDown(m);

  if (surge) return;
  if (f.broken) return;
  if (!f.inhaling) { m.streak = 0; m.events.push({ type: f.feint >= 0 ? 'fooled' : 'firm' }); return; }
  if (!ready || f.hit) { m.events.push({ type: 'weak' }); return; }
  const d = Math.max(0, f.since - c.displayLag);
  m.delays.push(d); f.hit = true;
  if (d > c.goodWindow) { m.streak = 0; m.events.push({ type: 'weak' }); return; }

  const perfect = d <= c.perfectWindow, gain = (perfect ? c.perfectGain : c.goodGain) * boost(m);
  if (perfect) { m.perfects++; m.streak++; } else { m.goods++; m.streak = 0; }
  if (m.streak >= c.streakToBreak) {
    m.streak = 0; m.breaks++; f.broken = c.breakTime; m.pending += gain + c.breakGain * (m.opp.gain ?? 1);
    m.events.push({ type: 'break', gain: gain + c.breakGain * (m.opp.gain ?? 1) });
  } else { m.pending += gain; m.events.push({ type: perfect ? 'perfect' : 'good', gain, streak: m.streak }); }
}

const boost = m => (m.opp.gain ?? 1) * (m.brink ? m.cfg.brinkGain : m.last ? m.cfg.lastGain : 1);

// 押したまま下へ：腰を落とす
export function lower(m, on) { m.low = on && m.held; }
// 押したまま上へ払う：もうひと引き
export function heave(m) {
  if (m.over || !m.held || m.t < 0 || m.wait > 0) return;
  const c = m.cfg, f = m.foe, ok = f.inhaling && f.hit && !f.heaved; m.low = false; m.wait = c.heaveWait;
  m.breath -= ok ? c.heaveCost : c.heaveMiss; if (m.breath <= 0) return slipDown(m);
  if (!ok) { m.events.push({ type: f.inhaling ? 'weak' : 'firm' }); return; }
  f.heaved = true; m.heaves++; const gain = c.heaveGain * boost(m); m.pending += gain; m.events.push({ type: 'heave', gain });
}

export function release(m) {
  if (!m.held) return;
  m.held = m.low = false;
  m.releasedFor = 0; m.braced = false;
}

function slipDown(m) {
  m.breath = 0; m.held = m.low = false; m.releasedFor = 0; m.streak = 0;
  m.slip = m.cfg.slipTime; m.slips++;
  m.pending -= m.cfg.slipLoss;
  m.events.push({ type: 'slip', gain: -m.cfg.slipLoss });
}

export function step(m, dt) {
  if (m.over) return;
  const c = m.cfg;
  m.t += dt;

  const call = Math.min(3, Math.floor(m.t / m.beat + 3 + 1e-9));
  if (call > m.call && call >= 0) { m.call = call; m.events.push({ type: 'call', index: call }); }
  if (!m.held) m.releasedFor += dt;
  if (m.t < 0) return;

  if (m.startBonus) {
    m.startBonus = false; m.pending += c.startGain;
    m.events.push({ type: 'start', gain: c.startGain });
  }

  stepFoe(m, dt);
  const f = m.foe, surge = surgingNow(m), soft = m.brink ? c.brinkDrag : 1;
  let v = 0;
  m.wait = Math.max(0, m.wait - dt); if (!surge) m.braced = false;
  if (m.held) {
    m.breath -= c.holdDrain * (surge && m.low ? c.surgeLowDrain : 1) * dt;
    if (surge && m.low && !m.braced) { m.braced = true; m.events.push({ type: 'brace' }); }
    if (m.breath <= 0) slipDown(m);
    v = f.broken ? c.pullVsInhale * 2 : surge ? -(m.low ? c.surgeLow : c.surgeHeld) : f.inhaling ? c.pullVsInhale : c.pullVsFirm;
  } else if (surge) v = -c.surgeOpen * soft;
  else if (!f.inhaling && !f.broken && !m.slip) v = -(m.opp.dragged ?? c.dragged) * soft;
  if (m.slip > 0) m.slip = Math.max(0, m.slip - dt);

  if (!m.held && m.releasedFor > c.recoverDelay) m.breath = Math.min(1, m.breath + c.recover * dt);

  const jump = m.pending * (1 - Math.exp(-dt / c.moveTau));
  m.pending -= jump;
  m.pos += v * dt + jump;
  m.worst = Math.min(m.worst, m.pos);

  if (!m.brink && m.pos <= -c.brinkAt) { m.brink = true; m.events.push({ type: 'brink' }); }
  else if (m.brink && m.pos > -c.brinkAt + 1.2) m.brink = false;

  if (!m.last && m.t >= c.timeLimit - c.lastTime) { m.last = true; m.events.push({ type: 'last' }); }

  const lim = c.winDistance;
  if (Math.abs(m.pos) >= lim) finish(m, 'distance');
  else if (m.t >= c.timeLimit) finish(m, 'time');
}

function finish(m, by) {
  m.over = true; m.held = m.low = false; m.by = by;
  m.pos = Math.max(-m.cfg.winDistance, Math.min(m.cfg.winDistance, m.pos));
  m.result = m.pos > 0 ? 'win' : 'lose';
  m.comeback = m.result === 'win' && m.worst <= -m.cfg.comebackFrom ? Math.max(1, Math.round((m.cfg.winDistance + m.worst) * 100)) : 0;
  m.events.push({ type: 'over', result: m.result });
}
