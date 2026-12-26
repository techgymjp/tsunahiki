import { CFG, OPPONENTS, dailyOpponent } from './config.js';
import { createMatch, heave, lower, press, release, step, stepFoe, surgingNow } from './sim.js';
import { createScene } from './scene.js';
import { createAudio } from './audio.js';
import { createTwo } from './two.js';
import { createApp } from './app.js';
import { LANGS, TEXT, isRtl, pickLang } from './i18n.js';

const SHARE_URL = 'https://techgymjp.github.io/tsunahiki/';
const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const app = createApp({ sound: on => audio.sleep(!on) }), touch = app.native || matchMedia('(pointer: coarse)').matches || !matchMedia('(any-hover: hover)').matches;
document.body.classList.toggle('touch', touch); document.body.classList.toggle('app', app.native);

// ---- 言葉 ----
let two = null, lang = pickLang(store.get('tsunahiki.lang'), navigator.languages || [navigator.language]), T = TEXT[lang], ready = false;
const fill = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k]);
for (const { code, name } of LANGS) $('lang').add(new Option(name, code));
function setLang(code) {
  lang = code; T = TEXT[code];
  document.documentElement.lang = code; document.documentElement.dir = isRtl(code) ? 'rtl' : 'ltr';
  document.title = T.title; $('lang').value = code;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T[e.dataset.t]; });
  $('privacy').href = `https://techgym.jp/privacy-policy${code === 'ja' ? '' : '-en'}/`;
  $('hold').setAttribute('aria-label', T.pause); $('play').textContent = ready ? T.play : T.loading; names(); two?.words();
}
$('lang').onchange = e => { setLang(e.target.value); store.set('tsunahiki.lang', e.target.value); };

// ---- 音 ----
let muted = store.get('tsunahiki.mute') === '1';
const audio = createAudio(muted);
const showMute = () => { $('mute').classList.toggle('off', muted); $('mute').setAttribute('aria-pressed', muted); };
$('mute').onclick = () => { muted = !muted; audio.mute(muted); store.set('tsunahiki.mute', muted ? '1' : '0'); showMute(); };
showMute();

// ---- 勝ち抜き ----
const rival = i => T[i ? 'r' + i : 'rival'];
let stage = Math.min(OPPONENTS.length - 1, Math.max(0, Number(store.get('tsunahiki.stage')) || 0)), tour = null;
const foeName = () => tour?.day ? T.today : rival(tour ? tour.stage : 0);
function names() { $('foeName').textContent = foeName(); }
const dayOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ---- 画面の切り替え ----
let paused = false, asking = 0, scene = null, view = 'title', m = createMatch(CFG, OPPONENTS[0]), clock = 0, overAt = 0, savedAt = 0, again = false, resultText = '';
const queue = [];
function show(name) { view = name; document.body.dataset.view = name; adBar(); }
const adBar = () => app.banner(paused || view === 'title' || view === 'how' || view === 'result' || view === 'duel' && two?.phase === 'end');
function startTour(i, day = '') {
  audio.unlock(); tour = { stage: i, day, opp: day ? dailyOpponent(day) : OPPONENTS[i], won: 0, lost: 0, perfects: 0, delays: [], comeback: 0, redo: 0 };
  scene.setTeam(tour.opp); names(); startBout();
}
// 今日の相手：1日1回。途中でやめたら続きから、終わっていたらその日の結果を見せる
function saveToday() {
  if (!tour?.day) return; const { cfg, opp, events, ...rest } = m, { opp: _, ...t } = tour;
  store.set('tsunahiki.today', JSON.stringify({ ...t, m: view === 'play' && !m.over ? rest : null })); savedAt = performance.now();
}
function startToday() {
  const day = dayOf(new Date()); let old = null; try { old = JSON.parse(store.get('tsunahiki.today')); } catch {}
  if (old?.day !== day) return startTour(0, day);
  const { m: rest, ...t } = old; tour = { ...t, opp: dailyOpponent(day) }; scene.setTeam(tour.opp); names();
  if (Math.max(tour.won, tour.lost) < CFG.boutsToWin) { audio.unlock(); return startBout(rest); }
  m = createMatch(CFG, tour.opp); m.over = true; m.result = tour.won > tour.lost ? 'win' : 'lose'; m.t = 1; scene.reset(); showResult();
}
function startBout(rest) {
  const k = tour.won + tour.lost; if (!rest) tour.before = { perfects: tour.perfects, delays: [...tour.delays], comeback: tour.comeback };
  m = createMatch(CFG, tour.opp, k ? CFG.callBeatNext : CFG.callBeat); m.t -= k ? 0.4 : 1.1;
  if (rest) { Object.assign(m, rest); release(m); }
  queue.length = 0; pointer = null; keyDown = false; clock = performance.now(); overAt = 0; scene.reset(); hud(true); pips(); show('play');
  $('say').textContent = $('call').textContent = ''; saveToday();
  if (rest) { for (let i = 0; i < 10; i++) scene.frame(m, 0.1, 'play'); setPause(true); again = true; return; }   // 続きは、止めた画面から始める
  $('vsName').textContent = foeName(); fit($('vsName')); $('vsRound').textContent = fill(T.round, { k: k + 1 });
  $('vs').animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0', offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: k ? 1000 : 1600, fill: 'both' });
}
function pips() {
  for (const [id, n] of [['pipUs', tour.won], ['pipFoe', tour.lost]]) $(id).replaceChildren(...Array.from({ length: CFG.boutsToWin }, (_, i) => { const e = document.createElement('i'); if (i < n) e.className = 'on'; return e; }));
}
function title() { if (view === 'duel') { two.close(); scene?.endDuel(); } tour = null; m = createMatch(CFG, OPPONENTS[0]); scene?.setTeam(OPPONENTS[0]); scene?.reset(); names(); show('title'); }
two = createTwo({ audio, text: () => T, fit, touch, onHome: title, onShare: shareText, onPhase: () => adBar(), via: app.via });
$('two').onclick = () => app.via(() => { audio.unlock(); tour = null; scene.setTeam(OPPONENTS[0]); show('duel'); two.open(scene); });
$('play').onclick = () => app.via(() => startTour(stage));
$('again').onclick = () => app.via(() => startTour(stage));
$('today').onclick = () => app.via(startToday);
$('how').onclick = () => { show('how'); $('howto').scrollTop = 0; $('back').focus({ preventScroll: true }); };
$('back').onclick = $('home').onclick = () => app.via(title);

// ---- 一時停止：戻るボタン、Esc、ほかの画面へ移った時 ----
function setPause(on) { paused = on; document.body.toggleAttribute('data-paused', on); audio.sleep(on); if (!on) { two.resume(); last = clock = performance.now(); } adBar(); }
function pause() { if (paused || !(view === 'play' && !m.over || view === 'duel' && two.live)) return; letGo(); saveToday(); setPause(true); }
const resume = () => { if (again) { again = false; return setPause(false); } app.via(() => setPause(false)); }, quit = () => app.via(() => { again = false; saveToday(); setPause(false); title(); });
$('hold').onclick = () => { $('hold').blur(); pause(); };
$('resume').onclick = resume; $('quit').onclick = quit;
app.onBack(() => { if (asking) return endAsk(); if (paused) return quit(); if (view === 'play' || view === 'duel' && two.phase === 'play') return pause(); if (view === 'title' || view === 'result') return app.exit(); app.via(title); });
app.whenPrivacy(on => { $('adset').hidden = !on; }); $('adset').onclick = app.openPrivacy; $('ver').textContent = app.version;

// ---- 負けが決まった1本を、広告を見てやり直す（アプリだけ。1試合に1回） ----
function endAsk(done = showResult) { clearTimeout(asking); asking = 0; document.body.removeAttribute('data-ask'); done(); }
function askRedo() { overAt = 0; document.body.setAttribute('data-ask', ''); asking = setTimeout(endAsk, 6000); }
$('redoGo').onclick = () => { if (asking) endAsk(async () => { if (!await app.reward()) return showResult(); tour.lost--; Object.assign(tour, tour.before); tour.redo++; startBout(); }); };

// ---- 指1本 ----
let pointer = null, keyDown = false, baseY = 0, isLow = false;
const put = (type, e) => queue.push({ type, at: Math.min(e?.timeStamp || performance.now(), performance.now()) });
$('pad').addEventListener('pointerdown', e => {
  if (view === 'duel') return two.down(e);
  if (view !== 'play' || pointer !== null || (e.pointerType === 'mouse' && e.button)) return;
  e.preventDefault(); audio.unlock(); pointer = e.pointerId; baseY = e.clientY; isLow = false; put('down', e);
});
// 押したままの上下。いちばん下がった所を基準にして、そこから上へ払えば「もうひと引き」
addEventListener('pointermove', e => {
  if (view === 'duel') return two.move(e);
  if (e.pointerId !== pointer) return; const d = e.clientY - baseY;
  if (d > CFG.dragDown) { baseY = e.clientY - CFG.dragDown; if (!isLow) { isLow = true; put('low', e); } }
  else if (d < -CFG.dragUp) { baseY = e.clientY; isLow = false; put('heave', e); }
  else if (isLow && d < CFG.dragDown * 0.3) { isLow = false; put('mid', e); }
});
const up = e => { two.up(e); if (e.pointerId === pointer) { pointer = null; put('up', e); } };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
addEventListener('keydown', e => {
  if (e.code === 'Escape' && !e.repeat) return paused ? resume() : pause(); if (paused) return;
  if (view === 'duel') return two.key(e, true);
  if (view === 'play' && (e.code === 'ArrowUp' || e.code === 'ArrowDown')) { e.preventDefault(); if (!e.repeat) put(e.code === 'ArrowUp' ? 'heave' : 'low', e); return; }
  if (e.code !== 'Space' || view !== 'play') return;
  e.preventDefault(); if (!e.repeat && !keyDown) { keyDown = true; put('down', e); }
});
addEventListener('keyup', e => { if (view === 'duel') return two.key(e, false); if (e.code === 'ArrowDown' && view === 'play') put('mid', e); if (e.code === 'Space' && keyDown) { e.preventDefault(); keyDown = false; put('up', e); } });
const letGo = () => { two.letGo(); if (pointer !== null || keyDown) { pointer = null; keyDown = false; put('up'); } };
addEventListener('blur', letGo);
addEventListener('pagehide', () => { if (view === 'play') saveToday(); });
document.addEventListener('visibilitychange', () => { letGo(); if (document.hidden) { if (view === 'play') saveToday(); pause(); } audio.sleep(document.hidden || paused || app.showing); last = clock = performance.now(); });
document.addEventListener('contextmenu', e => { if (view === 'play' || view === 'duel') e.preventDefault(); });
document.addEventListener('touchmove', e => { if (view === 'play' || view === 'duel') e.preventDefault(); }, { passive: false });
addEventListener('resize', () => scene?.resize());

// ---- 試合中の表示。変わった時だけ書きかえる ----
const shown = {};
const text = (id, s) => { if (shown[id] !== s) { shown[id] = s; $(id).textContent = s; } };
const css = (id, p, s) => { const k = id + p; if (shown[k] !== s) { shown[k] = s; $(id).style.setProperty(p, s); } };
function hud(force) {
  if (force) for (const k in shown) delete shown[k];
  text('time', String(Math.max(0, Math.ceil(CFG.timeLimit - Math.max(0, m.t)))));
  text('left', m.over ? '' : fill(T.left, { m: Math.max(0, CFG.winDistance - m.pos).toFixed(1) }));
  css('mark', 'transform', `translateY(${(m.pos / CFG.winDistance * 50).toFixed(1)}cqh)`);
  css('fill', 'transform', `scaleX(${Math.max(0, m.breath).toFixed(3)})`);
  css('hud', '--edge', m.brink && !m.over ? '1' : '0');
  const tired = m.breath < CFG.tiredBelow;
  if (shown.tired !== tired) { shown.tired = tired; $('breath').classList.toggle('tired', tired); }
}
// 長い言葉は、画面におさまるまで縮める
function fit(e) { e.style.fontSize = ''; const over = e.scrollWidth / e.clientWidth; if (over > 1) e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) / over * 0.97 + 'px'; }
function say(msg, cls, gain) {
  const e = $('say'); e.className = cls; e.textContent = msg;
  if (gain) { const s = document.createElement('small'); s.textContent = (gain > 0 ? '+' : '−') + Math.round(Math.abs(gain) * 100) + ' cm'; s.dir = 'ltr'; e.append(s); }
  fit(e); e.getAnimations().forEach(a => a.cancel());
  e.animate([{ opacity: 1, scale: 0.7 }, { opacity: 1, scale: 1.06, offset: 0.12 }, { opacity: 1, scale: 1, offset: 0.7 }, { opacity: 0, scale: 1 }], { duration: cls === 'small' ? 600 : cls === 'alert' ? 1350 : 950, fill: 'forwards' });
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
    case 'heave': say(T.heave, 'good', e.gain); audio.play('good'); break;
    case 'good': say(T.good, 'good', e.gain); audio.play('good'); break;
    case 'firm': say(T.firm, 'small'); audio.play('firm'); break;
    case 'weak': say(T.weak, 'small'); audio.play('firm'); break;
    case 'slip': say(T.slip, 'bad', e.gain); audio.play('slip'); break;
    case 'break': say(T.brk, 'perfect', e.gain); audio.play('perfect'); audio.play('roar'); break;
    case 'fooled': say(T.fooled, 'bad'); audio.play('firm'); break;
    case 'surge': say(T.surge, 'alert'); audio.play('surge'); break;
    case 'brace': say(T.brace, 'small'); audio.play('good'); break;
    case 'brink': banner(T.brink, 'danger'); audio.play('heart'); break;
    case 'last': banner(T.last, 'gold'); audio.play('drum'); audio.play('roar'); break;
    case 'over': boutOver(e.result); break;
  }
}
// 上のほうに短く出す知らせ
function banner(msg, cls) { const b = $('banner'); b.textContent = msg; b.className = cls; fit(b); b.animate([{ opacity: 0, scale: 1.25 }, { opacity: 1, scale: 1, offset: 0.12 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 1500, fill: 'both' }); }
function boutOver(result) {
  const win = result === 'win'; overAt = performance.now(); win ? tour.won++ : tour.lost++; pips();
  tour.perfects += m.perfects; tour.delays.push(...m.delays); if (m.comeback) tour.comeback = tour.comeback ? Math.min(tour.comeback, m.comeback) : m.comeback;
  saveToday(); audio.play(win ? 'win' : 'lose'); audio.play(win ? 'roar' : 'drum'); $('call').textContent = '';
  say(win ? T.took : T.lost, win ? 'perfect' : 'bad'); if (m.comeback) banner(fill(T.comeback, { c: m.comeback }), 'gold');
}
function afterBout() {
  if (tour.won < CFG.boutsToWin && tour.lost < CFG.boutsToWin) startBout(); else if (tour.lost > tour.won && !tour.redo && app.canReward) askRedo(); else showResult();
}
function showResult() {
  const win = tour.won > tour.lost, final = win && !tour.day && tour.stage === OPPONENTS.length - 1;
  if (tour.day) saveToday(); else if (win) { stage = final ? 0 : tour.stage + 1; store.set('tsunahiki.stage', stage); }
  const verdict = final ? T.champ : win ? T.win : T.lose, back = win && tour.comeback ? fill(T.comeback, { c: tour.comeback }) : '';
  $('verdict').textContent = verdict; $('result').dataset.result = win ? 'win' : 'lose';
  $('st0').textContent = back; $('st0').hidden = !back;
  $('st1').textContent = `${foeName()}${tour.day ? ' ' + tour.day.slice(5).replace('-', '/') : ''}  ${tour.won} – ${tour.lost}`;
  const redone = tour.redo ? fill(T.redoN, { n: tour.redo }) : '';
  $('st2').textContent = [fill(T.statPerfect, { n: tour.perfects }), redone].filter(Boolean).join(' / ');
  const d = tour.delays; $('st3').hidden = !d.length;
  if (d.length) $('st3').textContent = fill(T.statDelay, { s: (d.reduce((a, b) => a + b, 0) / d.length).toFixed(2) });
  $('again').textContent = tour.day ? T.play : win && !final ? `${T.next}: ${rival(stage)}` : T.again;
  resultText = [`${T.title} – ${foeName()}${tour.day ? ' ' + tour.day.replaceAll('-', '/') : ''} ${tour.won}–${tour.lost} ${verdict}`, back, fill(T.statPerfect, { n: tour.perfects }), redone, '#techgym'].filter(Boolean).join('\n');
  $('share').textContent = T.share; show('result'); if (final) audio.play('roar');
}
$('share').onclick = () => shareText(resultText, $('share'));
async function shareText(body, button) {
  if (app.share) { try { await app.share({ text: body, url: SHARE_URL }); } catch {} return; }
  if (touch && navigator.share) {
    try { await navigator.share({ text: body, url: SHARE_URL }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const all = body + '\n' + SHARE_URL;
  try { await navigator.clipboard.writeText(all); }
  catch { const a = document.createElement('textarea'); a.value = all; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  button.textContent = T.copied;
}

// ---- 毎こま ----
const STEP = 1 / 120, ACT = { down: press, up: release, low: m => lower(m, true), mid: m => lower(m, false), heave };
let last = performance.now();
function advance(now) {
  if (now - clock > 250) clock = now - 250;                       // 止まっていた分は進めない
  while (clock + STEP * 1000 <= now && !m.over) {
    clock += STEP * 1000;
    while (queue.length && queue[0].at <= clock) ACT[queue.shift().type](m);
    step(m, STEP);
  }
  while (m.events.length) onEvent(m.events.shift());
}
let shouted = -1, beatAt = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden || paused || !scene) return;
  if (view !== 'play' && !(view === 'duel' && two.phase === 'play') && touch && now - last < 30) return;         // 試合の外では、描く回数を半分に
  const dt = Math.max(0, (now - last) / 1000); last = now;
  if (view === 'duel') { scene.pace(dt * 1000); two.frame(now, dt); return; }
  if (view === 'play') {
    advance(performance.now()); hud(); if (tour.day && !m.over && now - savedAt > 500) saveToday(); scene.pace(dt * 1000);
    const f = m.foe, live = !m.over && m.t >= 0, quiet = live && f.inhaling && !f.broken;
    audio.strain(!live || quiet ? 0 : surgingNow(m) ? 0.8 : 0.45);  // 吸う間だけ静かになる
    const hot = m.brink || m.last || surgingNow(m); audio.bgm(quiet ? 0 : m.over ? 0.12 : 0.30, quiet || !live ? 0 : 0.17, !live || quiet ? 0 : hot ? 0.42 : 0);
    audio.crowd(quiet ? 0 : m.over ? 0.35 : m.brink || m.last ? 0.4 : 0.2);
    if (live && m.opp.shout && !f.inhaling) { const k = f.n * 9 + Math.floor((f.since + 0.1) / m.opp.shout); if (k !== shouted) { shouted = k; audio.play('clap'); } }
    if (live && m.brink && !quiet && now - beatAt > 800) { beatAt = now; audio.play('heart'); }
    if (overAt && now - overAt > 1700) afterBout();
  } else {
    audio.strain(0); audio.crowd(0); audio.bgm(0.20, 0.30, 0);
    if (view !== 'result') { stepFoe(m, Math.min(dt, 0.1)); m.events.length = 0; if (m.foe.n >= 2) m.foe.n = 0; }   // 題名の画面では、相手の呼吸だけを見せる
  }
  scene.frame(m, dt, view);
}

for (const t of ['pointerup', 'click', 'keydown']) addEventListener(t, () => { if (!paused) audio.unlock(); });   // 最初に触った時から曲が鳴る
setLang(lang); show('title');
let pct = 0;
Promise.all([createScene($('c'), touch, v => { pct = Math.max(pct, Math.round(v * 100)); $('play').textContent = `${T.loading} ${pct}%`; }), audio.ready]).then(([sc]) => {
  scene = sc; scene.setTeam(OPPONENTS[0]); ready = true; last = performance.now(); requestAnimationFrame(loop);
  document.body.classList.add('ready'); $('play').disabled = $('today').disabled = $('two').disabled = false; $('play').textContent = T.play;
}).catch(e => { console.error(e); $('play').textContent = '↻'; $('play').disabled = false; $('play').onclick = () => location.reload(); });
/* @web-only */ if (/[?&]test\b/.test(location.search)) window.game = { get m() { return m; }, set m(x) { m = x; }, get tour() { return tour; }, get view() { return view; }, get scene() { return scene; }, two, app, pause, audio, setLang, startTour, startToday, fit, get resultText() { return resultText; } };
