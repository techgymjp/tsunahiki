// 遊びの手ざわりを決める数値は、すべてここにある。長さは m、時間は秒。
export const CFG = {
  // --- 勝負 ---
  winDistance: 4.0,      // 印がこれだけ動いたら1本
  timeLimit: 30,         // 時間切れ。印が寄っている側の1本
  boutsToWin: 2,         // 先にこの本数を取ったら勝ち抜け

  // --- 号令 ---
  callBeat: 0.85,        // 1本目の、号令1拍の長さ
  callBeatNext: 0.6,     // 2本目から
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

  // --- 総攻め：相手が深く吸った次に、一気に引いてくる ---
  surgeTime: 1.4,        // 続く長さ
  surgeOpen: 1.1,       // 離していると、毎秒これだけ引かれる
  surgeHeld: 0.25,       // 押して踏ん張れば、これだけで済む

  // --- 総崩れ：「そこだ！」を続けて決める ---
  streakToBreak: 3,
  breakGain: 0.9,
  breakTime: 0.7,        // 相手が立て直すまで（この間、相手の間は止まる）

  // --- がけっぷち：ここまで引かれたら、粘れるし、取り返しも大きい ---
  brinkAt: 2.6,
  brinkDrag: 0.3,       // 引きずられる速さの倍率
  brinkGain: 2.0,        // 引く距離の倍率
  comebackFrom: 2.0,     // これより引かれてから取ったら「逆転」

  // --- ラスト：残りこの秒数になったら、動く距離が大きくなる ---
  lastTime: 9,
  lastGain: 1.6,

  moveTau: 0.12,         // 一気に動く時の速さ。小さいほど鋭い
};

// 相手。
// rhythm: [力を入れる長さ, 吸う長さ, 吸うふりの時刻?] をくり返す（1本の中で間は変えない）
// surge: 何回目の息の後に総攻めが来るか。その後は every 回ごと
// late: 印がこの距離まで引かれると間が変わる（最後の相手だけ）
export const OPPONENTS = [
  { id: 'town',   rhythm: [[2.0, 0.7]], surge: 4, every: 5, dragged: 0.17, paint: ['#1d3f8f', '#efece2', '#f4f1ea'], team: [1, 2, 3, 1, 2, 3, 1, 4] },
  { id: 'market', rhythm: [[1.15, 0.55]], surge: 5, every: 7, dragged: 0.33, gain: 0.72, paint: ['#8c1c17', '#eee3c8', '#f4f1ea'], team: [3, 1, 2, 3, 1, 3, 2, 4] },
  { id: 'sumo',   rhythm: [[3.1, 0.85]], surge: 2, every: 3, dragged: 0.24, gain: 1.5, paint: ['#22242c', '#cfc3a4', '#22242c'], team: [4, 4, 4, 4, 4, 4, 4, 4] },
  { id: 'cheer',  rhythm: [[2.1, 0.62]], shout: 0.93, surge: 3, every: 4, dragged: 0.27, paint: ['#121317', '#d9d9d6', '#c4211c'], team: [1, 1, 3, 1, 2, 1, 1, 4] },
  { id: 'twins',  rhythm: [[1.7, 0.62], [2.5, 0.62, 1.1]], surge: 4, every: 5, dragged: 0.27, paint: ['#0e6470', '#f2efe6', '#f2efe6'], team: [1, 1, 1, 1, 1, 1, 1, 1] },
  { id: 'champ',  rhythm: [[1.9, 0.58], [1.9, 0.58], [2.4, 0.58, 1.0]], late: { at: 2.0, rhythm: [[1.25, 0.5]] }, surge: 3, every: 4, dragged: 0.34, paint: ['#46246b', '#e2bd55', '#e2bd55'], team: [1, 4, 2, 3, 1, 4, 2, 4] },
];
export const FEINT_TIME = 0.4;   // 吸うふりの長さ
