# 綱引き

相手が息を吸った瞬間に引く、8人対8人の3D綱引き。指1本で遊ぶ。

- 遊ぶ：https://techgymjp.github.io/tsunahiki/
- いまの範囲：6組との勝ち抜き（2本先取）、今日の相手（1日1回、日付で決まる）、ふたりで対戦（1台を2人で）、20言語
- 操作：押すと引く、離すと耐える。押したまま下で腰を落とし、吸った瞬間に引いた後の上でもうひと引き

## 手元で動かす

ビルドは不要。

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

## 使っているもの

three.js r184（MIT）、MakeHuman の人体データ（CC0。形を変え、服と髪は `tools/build_people.py` で作成）、Dela Gothic One（SIL OFL。使う文字だけに縮めたもの）
