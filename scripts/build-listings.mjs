// docs/store/listings/src/*.txt から、Google Play 用の listings.json と release-notes.json を作る。
// {HOW} {DUEL} {r0}… はゲーム内の言葉に置きかえるので、説明とゲームの言葉がずれない。
import fs from 'node:fs';
import { TEXT } from '../src/i18n.js';

const dir = new URL('../docs/store/listings/', import.meta.url), out = {}, notes = {}; let bad = 0;
for (const f of fs.readdirSync(new URL('src/', dir)).filter(f => f.endsWith('.txt')).sort()) {
  const code = f.slice(0, -4), raw = fs.readFileSync(new URL('src/' + f, dir), 'utf8').trim(), meta = {};
  const body = raw.replace(/^@(\w+) (.*)\n/gm, (_, k, v) => { meta[k] = v.trim(); return ''; }).trim(), T = TEXT[meta.lang];
  const words = { HOW: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8'].map(k => '• ' + T[k]).join('\n'), DUEL: T.h9, r0: T.rival };
  const full = body.replace(/\{(\w+)\}/g, (_, k) => { const v = words[k] ?? T[k]; if (!v) throw new Error(`${code}: {${k}} がない`); return v; });
  const n = s => [...s].length, caps = meta.cap.split('|').length, ok = n(meta.title) <= 30 && n(meta.short) <= 80 && full.length <= 4000 && n(full) >= 3000 && caps === 6 && meta.news;
  if (!ok) bad++; console.log(ok ? 'ok' : 'NG', code.padEnd(6), '名前', n(meta.title), '短い説明', n(meta.short), '詳しい説明', n(full));
  out[code] = { title: meta.title, short: meta.short, full }; notes[code] = meta.news;
}
fs.writeFileSync(new URL('listings.json', dir), JSON.stringify(out, null, 1) + '\n'); fs.writeFileSync(new URL('../release-notes.json', dir), JSON.stringify(notes, null, 1) + '\n');
console.log(Object.keys(out).length + ' 言語'); process.exitCode = bad ? 1 : 0;
