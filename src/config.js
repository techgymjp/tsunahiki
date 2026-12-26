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

  // --- 押したまま指を上下に動かす ---
  dragDown: 26,          // 下へこれだけ（画面の点）引くと、腰を落とす
  dragUp: 30,            // 上へこれだけ払うと、もうひと引き
  heaveGain: 0.2,        // 吸った瞬間に押した後、同じ息の間に1回だけ
  heaveCost: 0.08,
  heaveMiss: 0.14,       // 合わない時に払うと、息だけ減る
  heaveWait: 0.4,        // 続けて払えない時間

  // --- 滑る ---
  slipLoss: 0.5,         // 滑って引かれる距離
  slipTime: 1.1,         // 立ち直るまで

  // --- 総攻め：相手が深く吸った次に、一気に引いてくる ---
  surgeTime: 1.4,        // 続く長さ
  surgeOpen: 1.1,       // 離していると、毎秒これだけ引かれる
  surgeHeld: 0.32,       // 押して踏ん張れば、これだけで済む
  surgeLow: 0.05,        // 腰まで落とせば、ほとんど動かない
  surgeLowDrain: 0.5,    // その間に使う息の倍率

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

  // --- ふたりで対戦。相手の息は、相手が指を離した時に始まる ---
  duel: {
    perfectWindow: 0.36, // 人の反応に合わせて、1人用より長くとる
    goodWindow: 0.62,
    perfectGain: 0.7,
    goodGain: 0.4,
    dragged: 0.30,       // 相手だけが引いている時、毎秒
    pressCost: 0.08,
    fakeCost: 0.02,      // 吸うふりは、さらに息を使う
    missCost: 0.12,      // ふりにつられて払った時
    lowDrain: 0.55,      // 腰を落としている間の息の減り
    lowDrag: 0.07,       // その代わり、立って引く相手に少しずつ引かれる
    overtime: 12,        // 印がほぼ真ん中のまま時間切れになった時の延長
    evenWithin: 0.1,
  },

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

// 今日の相手。日付から決めるので、同じ日なら全員が同じ癖の相手と戦う
export function dailyOpponent(day) {
  let h = 2166136261; for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const r = () => { h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9 | 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(r() * a.length)], num = (a, b) => Math.round((a + r() * (b - a)) * 100) / 100; r(); r();
  const inhale = num(0.55, 0.72), first = num(1.3, 2.6), kind = pick(['even', 'two', 'three', 'feint']);
  const rhythm = kind === 'even' ? [[first, inhale]] : kind === 'two' ? [[first, inhale], [num(first + 0.5, first + 1.1), inhale]]
    : kind === 'three' ? [[first, inhale], [first, inhale], [num(first + 0.6, first + 1.2), inhale]] : [[first, inhale], [2.4, inhale, 1.0]];
  const mean = rhythm.reduce((a, b) => a + b[0] + b[1], 0) / rhythm.length;
  return { id: 'day' + day, rhythm, surge: pick([2, 3, 4]), every: pick([4, 5]), shout: r() < 0.25 ? 0.93 : undefined, dragged: num(0.22, 0.28), gain: Math.round(mean / 2.5 * 100) / 100,
    paint: pick([['#1f5c3a', '#efe8d2', '#efe8d2'], ['#a3461a', '#f2ead9', '#20242e'], ['#27384a', '#d9c08a', '#d9c08a'], ['#6b1f3f', '#efe2df', '#efe2df'], ['#4a3a24', '#e8dcc0', '#b3261e'], ['#2a5f8c', '#f1efe8', '#e0b23c']]),
    team: Array.from({ length: 8 }, (_, i) => i === 7 ? 4 : pick([1, 2, 3, 1, 2, 4])) };
}
