// 勝負の計算だけ。画面にも時計にも触らないので、node でそのまま試せる。
// pos は綱の印の位置。＋が自分の側、−が相手の側。t=0 が「プル」。

export function createMatch(cfg, opp) {
  return {
    cfg, opp,
    t: -(cfg.callBeat * 3 + cfg.callLead),
    pos: 0, pending: 0,          // pending は、これから一気に動く残り
    breath: 1, held: false,
    releasedFor: 9, slip: 0,
    call: -1, startBonus: false, startUsed: false,
    lastHitCycle: -1,
    over: false, result: null,
    perfects: 0, goods: 0, slips: 0, presses: 0,
    delays: [],                  // 吸っている間に押した時の、吸い始めからの遅れ
    events: [],
  };
}

export function opponentAt(m, t = m.t) {
  const { firm, inhale } = m.opp;
  if (t < 0) return { inhaling: false, since: 0, cycle: -1, firmProgress: 0 };
  const cycle = Math.floor(t / (firm + inhale));
  const p = t - cycle * (firm + inhale);
  return p < firm
    ? { inhaling: false, since: p, cycle, firmProgress: p / firm }
    : { inhaling: true, since: p - firm, cycle, firmProgress: 1 };
}

export function press(m) {
  if (m.over || m.held || m.slip > 0) return;
  const c = m.cfg;
  m.held = true;

  if (m.t < c.startWindow + c.displayLag && !m.startUsed) {
    if (m.t >= -c.startEarly) { m.startUsed = true; m.startBonus = true; }
    return;                      // 号令より早い押しは、ただ握っているだけ
  }

  m.presses++;
  const ready = m.releasedFor >= c.setTime;
  const o = opponentAt(m);
  m.breath -= c.pressCost + (o.inhaling ? 0 : c.firmCost);
  if (m.breath <= 0) return slipDown(m);

  if (!o.inhaling) { m.events.push({ type: 'firm' }); return; }
  if (!ready || m.lastHitCycle === o.cycle) { m.events.push({ type: 'weak' }); return; }
  const d = Math.max(0, o.since - c.displayLag);
  m.delays.push(d);
  m.lastHitCycle = o.cycle;
  if (d <= c.perfectWindow) {
    m.perfects++; m.pending += c.perfectGain; m.events.push({ type: 'perfect', gain: c.perfectGain });
  } else if (d <= c.goodWindow) {
    m.goods++; m.pending += c.goodGain; m.events.push({ type: 'good', gain: c.goodGain });
  } else m.events.push({ type: 'weak' });
}

export function release(m) {
  if (!m.held) return;
  m.held = false;
  m.releasedFor = 0;
}

function slipDown(m) {
  m.breath = 0; m.held = false; m.releasedFor = 0;
  m.slip = m.cfg.slipTime; m.slips++;
  m.pending -= m.cfg.slipLoss;
  m.events.push({ type: 'slip', gain: -m.cfg.slipLoss });
}

export function step(m, dt) {
  if (m.over) return;
  const c = m.cfg;
  m.t += dt;

  const call = Math.min(3, Math.floor(m.t / c.callBeat + 3 + 1e-9));
  if (call > m.call && call >= 0) { m.call = call; m.events.push({ type: 'call', index: call }); }
  if (!m.held) m.releasedFor += dt;
  if (m.t < 0) return;

  if (m.startBonus) {
    m.startBonus = false; m.pending += c.startGain;
    m.events.push({ type: 'start', gain: c.startGain });
  }

  const o = opponentAt(m);
  let v = 0;
  if (m.slip > 0) m.slip = Math.max(0, m.slip - dt);
  else if (m.held) {
    v = o.inhaling ? c.pullVsInhale : c.pullVsFirm;
    m.breath -= c.holdDrain * dt;
    if (m.breath <= 0) slipDown(m);
  } else if (!o.inhaling) v = -c.dragged;

  if (!m.held && m.releasedFor > c.recoverDelay) m.breath = Math.min(1, m.breath + c.recover * dt);

  const jump = m.pending * (1 - Math.exp(-dt / c.moveTau));
  m.pending -= jump;
  m.pos += v * dt + jump;

  const lim = c.winDistance;
  if (m.pos >= lim || m.pos <= -lim) finish(m, m.pos > 0 ? 'win' : 'lose', 'distance');
  else if (m.t >= c.timeLimit) {
    finish(m, Math.abs(m.pos) < c.drawMargin ? 'draw' : m.pos > 0 ? 'win' : 'lose', 'time');
  }
}

function finish(m, result, by) {
  m.over = true; m.held = false; m.result = result; m.by = by;
  m.pos = Math.max(-m.cfg.winDistance, Math.min(m.cfg.winDistance, m.pos));
  m.events.push({ type: 'over', result });
}
