// 公開に使うファイルだけを www/ にまとめる。アプリ用は --app を付ける（テスト用の入口を取り除く）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'www'), app = process.argv.includes('--app');
fs.rmSync(out, { recursive: true, force: true });
for (const item of ['index.html', 'style.css', 'icon.svg', 'src', 'assets', 'fonts', 'vendor', 'LICENSE']) fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')), mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
const version = process.env.VERSION_CODE ? `v${process.env.VERSION_NAME || pkg.version} (build ${process.env.VERSION_CODE})` : 'dev';
fs.writeFileSync(path.join(out, 'src/app-config.js'), `// 作る時に自動で書かれる\nexport const MODE = '${mode}', VERSION = '${version}';\n`);
if (app) {
  const f = path.join(out, 'src/main.js'), lines = fs.readFileSync(f, 'utf8').split('\n'), kept = lines.filter(l => !l.includes('@web-only'));
  if (kept.length === lines.length) throw new Error('@web-only の行が見つからない'); fs.writeFileSync(f, kept.join('\n'));
}
console.log(`www/ を作成 (${app ? 'app' : 'web'}, 広告: ${mode}, 版: ${version})`);
