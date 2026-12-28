// ふたりで対戦する画面。縦長なら上下（上の人の側は180度回す）、横長なら左右に分ける。
import { CFG } from './config.js';
import { createDuel, heave, lower, press, release, step } from './duel.js';

const STEP = 1 / 120, ACT = { down: press, up: release, low: (m, i) => lower(m, i, true), mid: (m, i) => lower(m, i, false), heave };
const KEYS = { KeyF: [0, 'down'], KeyR: [0, 'heave'], KeyV: [0, 'low'], KeyJ: [1, 'down'], KeyU: [1, 'heave'], KeyM: [1, 'low'] };

export function createTwo({ audio, text, fit, onHome, onShare, onPhase, touch, via }) {
  const $ = id => document.getElementById(id), root = $('duel'), T = () => text();
  const half = [0, 1].map(i => {
    const e = document.createElement('div'); e.className = 'half h' + i;
    e.innerHTML = '<div class="score"><span class="us"></span><b class="time">30</b><span class="foe"></span></div><i class="track"><u></u><em></em></i><div class="breath"><i><em></em></i></div><div class="call"></div><div class="say"></div><div class="ready"><p class="tip"></p><p class="keys"></p><b></b></div><h2 class="end"></h2>';
    root.prepend(e); const q = c => e.querySelector(c);
    return { e, us: q('.us'), foe: q('.foe'), time: q('.time'), mark: q('.track em'), breath: q('.breath'), fill: q('.breath em'), call: q('.call'), say: q('.say'), ready: q('.ready'), tip: q('.tip'), keys: q('.keys'), ok: q('.ready b'), end: q('.end') };
  });
  let m = createDuel(CFG), phase = 'off', won = [0, 0], ok = [false, false], clock = 0, overAt = 0, armAt = 0, scene = null, resultText = ''; const queue = [], ptr = [null, null], keyOn = new Set();
  const tall = () => innerHeight >= innerWidth, sideOf = e => tall() ? (e.clientY < innerHeight / 2 ? 1 : 0) : (e.clientX < innerWidth / 2 ? 0 : 1);

  function pips() { half.forEach((h, i) => [[h.us, won[i]], [h.foe, won[1 - i]]].forEach(([el, n]) => el.replaceChildren(...Array.from({ length: CFG.boutsToWin }, (_, k) => { const x = document.createElement('i'); if (k < n) x.className = 'on'; return x; })))); }
  function setPhase(p) { phase = p; root.dataset.phase = p; armAt = performance.now() + 1500; root.toggleAttribute('data-wait', p === 'end'); onPhase(); }
  function open(sc) {
    scene = sc; won = [0, 0]; ok = [false, false]; m = createDuel(CFG); m.t = -9; queue.length = 0; ptr.fill(null); keyOn.clear(); scene.reset(); pips(); words(); setPhase('ready');
  }
  function words() { half.forEach((h, i) => { h.tip.textContent = T().h9; h.keys.textContent = touch ? '' : i ? 'J   U ↑   M ↓' : 'F   R ↑   V ↓'; h.ok.textContent = ok[i] ? 'OK' : touch ? T().ready : i ? 'J' : 'F'; h.ok.classList.toggle('on', ok[i]); }); $('dAgain').textContent = T().again; $('dShare').textContent = T().share; $('dBack').textContent = T().back; }
  function bout() {
    m = createDuel(CFG, won[0] + won[1] ? CFG.callBeatNext : CFG.callBeat); m.t -= 0.7; queue.length = 0; overAt = 0; clock = performance.now(); scene.reset(); pips(); half.forEach(h => { h.call.textContent = h.say.textContent = ''; }); setPhase('play');
  }
  function touchReady(i) { if (ok[i]) return; ok[i] = true; audio.play('good'); words(); if (ok[0] && ok[1]) setTimeout(() => { if (phase === 'ready') bout(); }, 350); }

  // ---- 指。画面の半分ごとに1本ずつ ----
  const put = (i, type, e) => queue.push({ i, type, at: Math.min(e?.timeStamp || performance.now(), performance.now()) });
  function down(e) {
    if (phase === 'end') armAt = Math.max(armAt, performance.now() + 700);          // まだ押している間は、ボタンを出さない
    if (phase === 'off' || phase === 'end') return; const i = sideOf(e); e.preventDefault(); audio.unlock();
    if (phase === 'ready') return touchReady(i);
    if (ptr[i]) return; ptr[i] = { id: e.pointerId, y: e.clientY, low: false, dir: i && tall() ? -1 : 1 }; put(i, 'down', e);
  }
  function move(e) {
    const i = ptr.findIndex(p => p?.id === e.pointerId); if (i < 0) return; const p = ptr[i], d = (e.clientY - p.y) * p.dir;
    if (d > CFG.dragDown) { p.y = e.clientY - CFG.dragDown * p.dir; if (!p.low) { p.low = true; put(i, 'low', e); } }
    else if (d < -CFG.dragUp) { p.y = e.clientY; p.low = false; put(i, 'heave', e); }
    else if (p.low && d < CFG.dragDown * 0.3) { p.low = false; put(i, 'mid', e); }
  }
  function up(e) { const i = ptr.findIndex(p => p?.id === e.pointerId); if (i >= 0) { ptr[i] = null; put(i, 'up', e); } }
  function key(e, on) {
    const k = KEYS[e.code]; if (!k || phase === 'off' || phase === 'end') return; e.preventDefault(); if (e.repeat || on === keyOn.has(e.code)) return; on ? keyOn.add(e.code) : keyOn.delete(e.code);
    if (phase === 'ready') { if (on && k[1] === 'down') touchReady(k[0]); return; }
    if (on) put(k[0], k[1], e); else if (k[1] !== 'heave') put(k[0], k[1] === 'down' ? 'up' : 'mid', e);
  }
  function letGo() { ptr.forEach((p, i) => { if (p) { ptr[i] = null; put(i, 'up'); } }); keyOn.forEach(c => { if (KEYS[c][1] === 'down') put(KEYS[c][0], 'up'); }); keyOn.clear(); }

  // ---- 表示 ----
  function say(i, msg, cls, gain) {
    const e = half[i].say; e.className = 'say ' + cls; e.textContent = msg; if (gain) { const s = document.createElement('small'); s.dir = 'ltr'; s.textContent = (gain > 0 ? '+' : '−') + Math.round(Math.abs(gain) * 100) + ' cm'; e.append(s); }
    fit(e); e.getAnimations().forEach(a => a.cancel()); e.animate([{ opacity: 1, scale: 0.7 }, { opacity: 1, scale: 1.06, offset: 0.12 }, { opacity: 1, scale: 1, offset: 0.7 }, { opacity: 0, scale: 1 }], { duration: cls === 'small' ? 600 : 950, fill: 'forwards' });
  }
  const both = f => { f(0); f(1); };
  function onEvent(e) {
    const o = 1 - e.p; if (e.p !== undefined) scene.kickDuel(e);
    switch (e.type) {
      case 'call': for (const h of half) { h.call.textContent = T()['call' + e.index]; h.call.className = 'call' + (e.index === 3 ? ' go' : ''); fit(h.call); h.call.animate(e.index === 3 ? [{ opacity: 1, scale: 1.25 }, { opacity: 1, scale: 1, offset: 0.5 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1 }], { duration: 800, fill: 'forwards' }); } audio.play(e.index === 3 ? 'pull' : 'drum'); break;
      case 'perfect': case 'good': say(e.p, T()[e.type], e.type, e.gain); say(o, '', 'bad', -e.gain); audio.play(e.type); break;
      case 'start': say(e.p, T().start, 'good', e.gain); audio.play('good'); break;
      case 'firm': case 'weak': say(e.p, T()[e.type], 'small'); audio.play('firm'); break;
      case 'fooled': say(e.p, T().fooled, 'bad'); audio.play('firm'); break;
      case 'slip': say(e.p, T().slip, 'bad', e.gain); say(o, '', 'good', -e.gain); audio.play('slip'); break;
      case 'brink': say(e.p, T().brink, 'alert'); audio.play('heart'); break;
      case 'last': both(i => say(i, T().last, 'alert')); audio.play('drum'); audio.play('roar'); break;
      case 'over': {
        overAt = performance.now(); if (m.result === 'draw') { both(i => say(i, T().draw, 'bad')); audio.play('drum'); break; }
        const w = m.result === 'win' ? 0 : 1; won[w]++; pips(); say(w, T().took, 'perfect'); say(1 - w, T().lost, 'bad'); audio.play('win'); audio.play('roar'); break;
      }
    }
  }
  function after() {
    overAt = 0; if (m.result === 'draw' && !m.p[0].touched && !m.p[1].touched) return onHome();     // だれも触っていない
    if (Math.max(...won) < CFG.boutsToWin) return bout();
    half.forEach((h, i) => { h.end.textContent = won[i] > won[1 - i] ? T().win : T().lose; h.end.classList.toggle('won', won[i] > won[1 - i]); fit(h.end); });
    resultText = `${T().title} – ${T().duel} ${Math.max(...won)}–${Math.min(...won)}\n#techgym`; words(); setPhase('end');
  }
  const shown = {}, set = (k, v, f) => { if (shown[k] !== v) { shown[k] = v; f(v); } };
  function hud() {
    const sec = String(Math.max(0, Math.ceil(CFG.timeLimit - Math.max(0, m.t))));
    half.forEach((h, i) => {
      set('t' + i, sec, v => { h.time.textContent = v; }); set('m' + i, (m.pos * (i ? -1 : 1) / CFG.winDistance * 50).toFixed(1), v => { h.mark.style.transform = `translateY(${v}cqh)`; });
      set('b' + i, Math.max(0, m.p[i].breath).toFixed(3), v => { h.fill.style.transform = `scaleX(${v})`; }); set('w' + i, m.p[i].breath < CFG.tiredBelow, v => h.breath.classList.toggle('tired', v)); set('e' + i, m.brink[i] && !m.over, v => h.e.classList.toggle('edge', v));
    });
  }
  function frame(now, dt) {
    if (phase === 'play') {
      const t = performance.now(); if (t - clock > 250) clock = t - 250;
      while (clock + STEP * 1000 <= t && !m.over) { clock += STEP * 1000; while (queue.length && queue[0].at <= clock) { const q = queue.shift(); ACT[q.type](m, q.i); } step(m, STEP); }
      while (m.events.length) onEvent(m.events.shift());
      if (overAt && now - overAt > 1900) after();
    }
    if (phase === 'end' && !ptr[0] && !ptr[1] && performance.now() > armAt) root.removeAttribute('data-wait');
    const live = phase === 'play' && !m.over && m.t >= 0, pulling = live && m.p[0].held && m.p[1].held, hot = live && (m.last || m.brink[0] || m.brink[1]);
    audio.strain(pulling ? 0.45 : 0); audio.crowd(live ? hot ? 0.4 : 0.2 : m.over ? 0.35 : 0); audio.bgm(phase === 'play' ? 0.24 : 0.20, live ? 0.17 : phase === 'play' ? 0.12 : 0.30, hot ? 0.42 : 0);
    hud(); scene.frameDuel(m, dt);
  }
  $('dAgain').onclick = () => via(() => { won = [0, 0]; bout(); }); $('dBack').onclick = () => via(onHome); $('dShare').onclick = () => onShare(resultText, $('dShare'));
  // 止めた時の指はなかったことにし、先に触ったほうが得をしないようにする
  function resume() { ptr.fill(null); keyOn.clear(); queue.length = 0; [0, 1].forEach(i => { release(m, i); m.p[i].hit = true; }); clock = performance.now(); }
  return { open, resume, get live() { return phase === 'play' && !m.over; }, close() { setPhase('off'); audio.strain(0); }, words, down, move, up, key, letGo, frame, get m() { return m; }, get won() { return won; }, get phase() { return phase; }, get resultText() { return resultText; } };
}
