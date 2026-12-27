# 綱引き

相手が息を吸った瞬間に引く、8人対8人の3D綱引き。指1本で遊ぶ。

- 遊ぶ：https://techgymjp.github.io/tsunahiki/
- いまの範囲：6組との勝ち抜き（2本先取）、今日の相手（1日1回、日付で決まる）、ふたりで対戦（1台を2人で）、20言語
- 操作：押すと引く、離すと耐える。押したまま下で腰を落とし、吸った瞬間に引いた後の上でもうひと引き

## 手元で動かす

Web 版はビルド不要。

    npm start        # http://localhost:8080
    npm test         # 勝ち負けの釣り合いと、20言語の文言の確認

## どこに何があるか

| ファイル | 中身 |
|---|---|
| `src/config.js` | 息の減り方、戻り方、判定の幅、動く距離、6組の癖、総攻め、総崩れ。**手ざわりの調整はここだけ** |
| `src/sim.js` | 勝負の計算 |
| `src/duel.js` `src/two.js` | ふたりで対戦の計算と画面。釣り合いは `test/duel.mjs` で確かめる |
| `src/scene.js` | 場面、姿勢、カメラ |
| `src/people.js` | 人物モデルの読み込みと骨の動かし方 |
| `assets/` | 人物、背景、土、綱。`tools/` の2つで作り直せる |
| `src/audio.js` | 音と曲（どちらも計算で作ったオリジナル）。試合の前にすべて作り終える |
| `src/i18n.js` | 20言語の文言 |
| `test/balance.mjs` | 「見て引く人だけが勝つ」ことの確認。数値を変えたら必ず通す |

## 公開

`main` に push すると GitHub Pages に出る（Settings → Pages → `main` / `/ (root)`）。

## Android アプリ

[Capacitor](https://capacitorjs.com/) でゲームを丸ごと同梱する（通信なしでも遊べる）。アプリ ID は `jp.techgym.tsunahiki`（Google Play に一度出すと変えられない）。縦画面固定、全画面、遊んでいる間は画面が消えない。

- 動作確認用 APK：https://github.com/techgymjp/tsunahiki/releases/tag/android-latest （直接：https://github.com/techgymjp/tsunahiki/releases/latest/download/tsunahiki.apk ）

<img src="docs/apk-qr.png" alt="APK のページの QR コード" width="180">

- 作り方：`main` に push すると `.github/workflows/android.yml` が APK を作り、上のページに載せる。GitHub Secrets に署名鍵が4つそろっていれば、Google Play 用の `tsunahiki-release-aab` も Artifacts に出る
- 手元で作る時：`npm ci` → `npm run android:sync` → `npm run android:open`
- 戻るボタン：試合中は一時停止（画面右上のボタンでも止められる）、題名と結果では終了。ほかのアプリに移ると自動で止まる
- 版の番号とプライバシーポリシーは「遊び方」の一番下
- ストアの文と画像（20言語）：文は `docs/store/listings/src/*.txt` を直して `node scripts/build-listings.mjs`（字数の確認つき。ゲーム内の言葉は自動で差しこむ）。画像は `docs/store/play/`。登録と申請は techgymjp/play-publisher の Actions で行う

### 広告（AdMob。アプリだけ。Web 版には出ない）

| 種類 | 出る場面 |
|---|---|
| バナー | 題名、遊び方、一時停止、結果。試合中は出ない |
| 全画面 | 始める、題名に戻る、一時停止から再開、もう1回（次の相手） |
| リワード | 2本取られて負けが決まった時、その1本をやり直す（1試合1回。結果とシェアに「やり直し1回」と出る） |

- 広告ユニット ID は `src/app.js` の `production`、アプリ ID は `android/app/src/main/res/values/strings.xml` の `admob_app_id`。ID が空の種類は、本番では出ない
- APK は常にテスト広告。本番の広告を自分で触らない

## ライセンス

著作権はテックジム株式会社に帰属。許可なく複製、改変、再配布、アプリやサイトとしての公開はできない（受講生の学習目的は可）。詳しくは `LICENSE`。下の「使っているもの」は、それぞれのライセンスに従う。

## 使っているもの

three.js r184（MIT）、MakeHuman の人体データ（CC0。形を変え、服と髪は `tools/build_people.py` で作成）、Dela Gothic One（SIL OFL。使う文字だけに縮めたもの）
