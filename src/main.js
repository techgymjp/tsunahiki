import { CFG, OPPONENT } from './config.js';
import { createMatch, opponentAt, press, release, step } from './sim.js';
import { createScene } from './scene.js';
import { createAudio } from './audio.js';
import { LANGS, TEXT, isRtl, pickLang } from './i18n.js';

const SHARE_URL = 'https://techgymjp.github.io/tsunahiki/';
const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const touch = matchMedia('(pointer: coarse)').matches || !matchMedia('(any-hover: hover)').matches;
document.body.classList.toggle('touch', touch);

// ---- 言葉 ----
let lang = pickLang(store.get('tsunahiki.lang'), navigator.languages || [navigator.language]), T = TEXT[lang], ready = false;
const fill = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k]);
for (const { code, name } of LANGS) $('lang').add(new Option(name, code));
function setLang(code) {
  lang = code; T = TEXT[code];
  document.documentElement.lang = code; document.documentElement.dir = isRtl(code) ? 'rtl' : 'ltr';
  document.title = T.title; $('lang').value = code;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T[e.dataset.t]; });
  $('play').textContent = ready ? T.play : T.loading;
}
$('lang').onchange = e => { setLang(e.target.value); store.set('tsunahiki.lang', e.target.value); };

// ---- 音 ----
let muted = store.get('tsunahiki.mute') === '1';
const audio = createAudio(muted);
const showMute = () => { $('mute').classList.toggle('off', muted); $('mute').setAttribute('aria-pressed', muted); };
$('mute').onclick = () => { muted = !muted; audio.mute(muted); store.set('tsunahiki.mute', muted ? '1' : '0'); showMute(); };
showMute();

// ---- 画面の切り替え ----
const scene = createScene($('c'), touch);
let view = 'title', m = createMatch(CFG, OPPONENT), clock = 0, idle = 0, overAt = 0, resultText = '';
const queue = [];
function show(name) { view = name; document.body.dataset.view = name; }
function startMatch() {
  audio.unlock(); m = createMatch(CFG, OPPONENT); queue.length = 0; pointer = null; keyDown = false;
  clock = performance.now(); overAt = 0; scene.reset(); hud(true);
  $('say').textContent = $('call').textContent = ''; show('play');
}
$('play').onclick = $('again').onclick = startMatch;
$('how').onclick = () => { show('how'); $('back').focus({ preventScroll: true }); };
$('back').onclick = $('home').onclick = () => { m = createMatch(CFG, OPPONENT); scene.reset(); show('title'); };

// ---- 指1本 ----
let pointer = null, keyDown = false;
const put = (type, e) => queue.push({ type, at: Math.min(e?.timeStamp || performance.now(), performance.now()) });
$('pad').addEventListener('pointerdown', e => {
  if (view !== 'play' || pointer !== null || (e.pointerType === 'mouse' && e.button)) return;
  e.preventDefault(); audio.unlock(); pointer = e.pointerId; put('down', e);
});
const up = e => { if (e.pointerId === pointer) { pointer = null; put('up', e); } };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
addEventListener('keydown', e => {
  if (e.code !== 'Space' || view !== 'play') return;
  e.preventDefault(); if (!e.repeat && !keyDown) { keyDown = true; put('down', e); }
});
addEventListener('keyup', e => { if (e.code === 'Space' && keyDown) { e.preventDefault(); keyDown = false; put('up', e); } });
const letGo = () => { if (pointer !== null || keyDown) { pointer = null; keyDown = false; put('up'); } };
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { letGo(); audio.sleep(document.hidden); last = clock = performance.now(); });
document.addEventListener('contextmenu', e => { if (view === 'play') e.preventDefault(); });
document.addEventListener('touchmove', e => { if (view === 'play') e.preventDefault(); }, { passive: false });
addEventListener('resize', () => scene.resize());

// ---- 試合中の表示。変わった時だけ書きかえる ----
const shown = {};
const text = (id, s) => { if (shown[id] !== s) { shown[id] = s; $(id).textContent = s; } };
const css = (id, p, s) => { const k = id + p; if (shown[k] !== s) { shown[k] = s; $(id).style[p] = s; } };
function hud(force) {
  if (force) for (const k in shown) delete shown[k];
  text('time', String(Math.max(0, Math.ceil(CFG.timeLimit - Math.max(0, m.t)))));
  text('left', fill(T.left, { m: Math.max(0, CFG.winDistance - m.pos).toFixed(1) }));
  css('mark', 'transform', `translateY(${(m.pos / CFG.winDistance * 50).toFixed(1)}cqh)`);
  css('fill', 'transform', `scaleX(${Math.max(0, m.breath).toFixed(3)})`);
  const tired = m.breath < CFG.tiredBelow;
  if (shown.tired !== tired) { shown.tired = tired; $('breath').classList.toggle('tired', tired); }
}
function say(msg, cls, gain) {
  const e = $('say'); e.className = cls; e.textContent = msg;
  if (gain) { const s = document.createElement('small'); s.textContent = (gain > 0 ? '+' : '−') + Math.round(Math.abs(gain) * 100) + ' cm'; s.dir = 'ltr'; e.append(s); }
  e.getAnimations().forEach(a => a.cancel());
  e.animate([{ opacity: 1, scale: 0.7 }, { opacity: 1, scale: 1.06, offset: 0.12 }, { opacity: 1, scale: 1, offset: 0.7 }, { opacity: 0, scale: 1 }], { duration: cls === 'small' ? 550 : 950, fill: 'forwards' });
}
function onEvent(e) {
  scene.kick(e);
  switch (e.type) {
    case 'call': {
      const c = $('call'); c.textContent = T['call' + e.index]; c.className = e.index === 3 ? 'go' : '';
      c.animate(e.index === 3 ? [{ opacity: 1, scale: 1.25 }, { opacity: 1, scale: 1, offset: 0.5 }, { opacity: 0 }] : [{ opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, offset: 0.15 }, { opacity: 1 }], { duration: 800, fill: 'forwards' });
      audio.play(e.index === 3 ? 'pull' : 'drum'); break;
    }
    case 'start': say(T.start, 'good', e.gain); audio.play('good'); break;
    case 'perfect': say(T.perfect, 'perfect', e.gain); audio.play('perfect'); break;
    case 'good': say(T.good, 'good', e.gain); audio.play('good'); break;
    case 'firm': say(T.firm, 'small'); audio.play('firm'); break;
    case 'weak': say(T.weak, 'small'); audio.play('firm'); break;
    case 'slip': say(T.slip, 'bad', e.gain); audio.play('slip'); break;
    case 'over': overAt = performance.now(); audio.play(e.result === 'win' ? 'win' : 'lose'); break;
  }
}
function showResult() {
  $('verdict').textContent = T[m.result]; $('result').dataset.result = m.result;
  $('st1').textContent = fill(T.statPerfect, { n: m.perfects });
  const d = m.delays; $('st2').hidden = !d.length;
  if (d.length) $('st2').textContent = fill(T.statDelay, { s: (d.reduce((a, b) => a + b, 0) / d.length).toFixed(2) });
  resultText = fill(T[{ win: 'shareWin', lose: 'shareLose', draw: 'shareDraw' }[m.result]], { n: m.perfects }) + '\n#techgym';
  $('share').textContent = T.share; show('result');
}
$('share').onclick = async () => {
  if (touch && navigator.share) {
    try { await navigator.share({ text: resultText, url: SHARE_URL }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const all = resultText + '\n' + SHARE_URL;
  try { await navigator.clipboard.writeText(all); }
  catch { const a = document.createElement('textarea'); a.value = all; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  $('share').textContent = T.copied;
};

// ---- 毎こま ----
const STEP = 1 / 120;
let last = performance.now();
function advance(now) {
  if (now - clock > 250) clock = now - 250;                       // 止まっていた分は進めない
  while (clock + STEP * 1000 <= now && !m.over) {
    clock += STEP * 1000;
    while (queue.length && queue[0].at <= clock) (queue.shift().type === 'down' ? press : release)(m);
    step(m, STEP);
  }
  while (m.events.length) onEvent(m.events.shift());
}
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) return;
  if (view !== 'play' && touch && now - last < 30) return;         // 試合の外では、描く回数を半分に
  const dt = Math.max(0, (now - last) / 1000); last = now;
  if (view === 'play') {
    advance(performance.now()); hud(); scene.pace(dt * 1000);
    const o = opponentAt(m);
    audio.strain(m.over || m.t < 0 || o.inhaling ? 0 : 0.5);       // 吸う間だけ静かになる
    if (overAt && now - overAt > 900) showResult();
  } else { audio.strain(0); idle += Math.min(dt, 0.1); }
  scene.frame(m, dt, view === 'title' || view === 'how' ? idle : undefined);
}

setLang(lang); show('title');
requestAnimationFrame(loop);
audio.ready.then(() => { ready = true; $('play').disabled = false; $('play').textContent = T.play; });
if (/[?&]test\b/.test(location.search)) window.game = { get m() { return m; }, get view() { return view; }, audio, scene, setLang, get resultText() { return resultText; } };
