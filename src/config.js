// 遊びの手ざわりを決める数値は、すべてここにある。長さは m、時間は秒。
export const CFG = {
  // --- 勝負 ---
  winDistance: 4.0,      // 印がこれだけ動いたら勝ち
  timeLimit: 30,         // 時間切れ。印が寄っている側の勝ち
  drawMargin: 0.01,      // 時間切れの時、これ未満の差は引き分け

  // --- 号令 ---
  callBeat: 0.85,        // 号令1拍の長さ
  callLead: 0.5,         // 最初の号令までの間
  startWindow: 0.25,     // 「プル」からこの時間内に押すと、よい出だし
  startEarly: 0.12,      // 「プル」より少し早くても許す幅
  startGain: 0.4,        // よい出だしで引く距離

  // --- 判定（相手が吸い始めてから、押すまで） ---
  perfectWindow: 0.2,    // 「そこだ！」
  perfectGain: 0.6,
  goodWindow: 0.5,
  goodGain: 0.3,
  displayLag: 0.05,      // 画面とタッチの遅れとして差し引く時間
  setTime: 0.3,          // 押す前に、これだけ離して構えていないと力が出ない（連打封じ）

  // --- 押し続けた時、離している時の動き（毎秒） ---
  pullVsFirm: 0.02,      // 力の入った相手を引く
  pullVsInhale: 0.1,     // 吸っている相手を引き続ける
  dragged: 0.17,         // 離している間に引きずられる

  // --- 自分の息（0〜1） ---
  pressCost: 0.1,        // 引き始めるたびに使う
  firmCost: 0.2,         // 力の入った相手に引き始めると、さらに使う
  holdDrain: 0.26,       // 引いている間、毎秒
  recoverDelay: 0.15,    // 離してから戻り始めるまで
  recover: 0.38,         // 離している間、毎秒
  tiredBelow: 0.3,       // これを下回ると腕が震える

  // --- 滑る ---
  slipLoss: 0.5,         // 滑って引かれる距離
  slipTime: 1.1,         // 立ち直るまで

  moveTau: 0.12,         // 一気に動く時の速さ。小さいほど鋭い
};

// 相手。間は1試合の中で変えない。
export const OPPONENT = {
  id: 'town',            // 町内会。名前は i18n.js の rival
  firm: 2.0,             // 力を入れている長さ
  inhale: 0.7,           // 吸っている長さ
};

