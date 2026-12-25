# 綱引き

相手が息を吸った瞬間に引く、8人対8人の3D綱引き。指1本で遊ぶ。

- 遊ぶ：https://techgymjp.github.io/tsunahiki/
- いまの範囲：段階1（町内会1組）、20言語

## 手元で動かす

ビルドは不要。

    npm start        # http://localhost:8080
    npm test         # 勝ち負けの釣り合いと、20言語の文言の確認

## どこに何があるか

| ファイル | 中身 |
|---|---|
| `src/config.js` | 息の減り方、戻り方、判定の幅、動く距離、相手の間。**手ざわりの調整はここだけ** |
| `src/sim.js` | 勝負の計算 |
| `src/scene.js` | 3Dの見た目 |
| `src/audio.js` | 音。試合の前にすべて作り終える |
| `src/i18n.js` | 20言語の文言 |
| `test/balance.mjs` | 「見て引く人だけが勝つ」ことの確認。数値を変えたら必ず通す |

## 公開

`main` に push すると GitHub Pages に出る（Settings → Pages → `main` / `/ (root)`）。

## 使っているもの

three.js r184（MIT）、Dela Gothic One（SIL OFL。使う文字だけに縮めたもの）
