import assert from 'node:assert/strict';
import { LANGS, TEXT, KEYS, pickLang } from '../src/i18n.js';
assert.equal(LANGS.length, 20);
const holes = s => (s.match(/\{\w\}/g) || []).sort().join();
for (const { code } of LANGS) {
  assert.deepEqual(Object.keys(TEXT[code]), KEYS, code);
  for (const k of KEYS) { assert(TEXT[code][k], `${code}.${k}`); assert.equal(holes(TEXT[code][k]), holes(TEXT.ja[k]), `${code}.${k}`); }
}
assert.equal(pickLang(null, ['pt-BR']), 'pt');
assert.equal(pickLang(null, ['zh-TW']), 'zh-Hant');
assert.equal(pickLang(null, ['nl', 'ur-PK']), 'ur');
assert.equal(pickLang('ta', ['ja']), 'ta');
assert.equal(pickLang(null, ['nl']), 'en');
console.log('i18n ok');
