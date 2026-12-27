// Android アプリの時だけ働く部分：広告（AdMob）、戻るボタン、共有。Web 版では何もしない。
import { MODE, VERSION } from './app-config.js';

const UNITS = {
  test: { inter: 'ca-app-pub-3940256099942544/1033173712', reward: 'ca-app-pub-3940256099942544/5224354917', banner: 'ca-app-pub-3940256099942544/9214589741' },   // Google 公式のテスト用
  production: { inter: 'ca-app-pub-6411535997477460/5441188346', reward: 'ca-app-pub-6411535997477460/7965399007', banner: 'ca-app-pub-6411535997477460/6945841705' },      // 本番用。空の種類は出ない
};
const cap = window.Capacitor, native = !!cap?.isNativePlatform?.(), plug = native ? cap.Plugins || {} : {}, Ad = plug.AdMob;
const testing = MODE !== 'production', ids = UNITS[testing ? 'test' : 'production'], RETRY = 20000;

export function createApp({ sound }) {
  let ready = false, showing = false, privacy = false, onPrivacy = () => {}, rewarded = false; const wait = {};
  const slot = {
    inter: { ok: false, job: null, load: () => Ad.prepareInterstitial({ adId: ids.inter, isTesting: testing }) },
    reward: { ok: false, job: null, load: () => Ad.prepareRewardVideoAd({ adId: ids.reward, isTesting: testing }) },
  };
  // 先に読んでおく。失敗したら、少し待ってまた読む
  function prepare(k) {
    const s = slot[k]; if (!ready || !ids[k]) return Promise.resolve(false); if (s.ok) return Promise.resolve(true);
    return s.job ||= s.load().then(() => s.ok = true, () => { setTimeout(() => prepare(k), RETRY); return false; }).finally(() => { s.job = null; });
  }
  function finish(k, result) { if (!showing) return; showing = false; sound(true); const w = wait[k]; wait[k] = null; prepare(k); w?.(result); setTimeout(() => banner(), 0); }
  function present(k, call) { showing = true; slot[k].ok = false; banner(); sound(false); return new Promise(done => { wait[k] = done; call().catch(() => finish(k, false)); }); }

  // ---- バナー：題名、遊び方、一時停止、結果の画面だけ ----
  let want = false, made = false, seen = false, height = 0;
  const space = () => document.documentElement.style.setProperty('--banner-h', (seen ? height : 0) + 'px');
  function banner(on = want) {
    want = on; if (!Ad || !ready || !ids.banner) return; const v = want && !showing; if (v === seen) return; seen = v; space();
    if (v && !made) { made = true; Ad.showBanner({ adId: ids.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: testing }).catch(() => { made = seen = false; space(); }); }
    else (v ? Ad.resumeBanner() : Ad.hideBanner()).catch(() => {});
  }
  async function init() {
    try { await Ad.initialize({ initializeForTesting: testing }); } catch { return; }
    // 同意が必要な地域でだけ確認が出る。確認そのものに失敗しても、広告は止めない
    try { let c = await Ad.requestConsentInfo(); if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await Ad.showConsentForm(); ready = c.canRequestAds !== false; privacy = c.privacyOptionsRequirementStatus === 'REQUIRED'; } catch { ready = true; }
    Ad.addListener('bannerAdSizeChanged', i => { height = i?.height || 0; space(); }); Ad.addListener('bannerAdFailedToLoad', () => { height = 0; space(); });
    Ad.addListener('interstitialAdDismissed', () => finish('inter')); Ad.addListener('interstitialAdFailedToShow', () => finish('inter'));
    Ad.addListener('onRewardedVideoAdShowed', () => { rewarded = false; }); Ad.addListener('onRewardedVideoAdReward', () => { rewarded = true; });
    Ad.addListener('onRewardedVideoAdDismissed', () => finish('reward', rewarded)); Ad.addListener('onRewardedVideoAdFailedToShow', () => finish('reward', false));
    prepare('inter'); prepare('reward'); banner(); onPrivacy(privacy);
  }
  if (Ad) init();

  let busy = false;
  return {
    native, version: VERSION, banner,
    get showing() { return showing; },
    get canReward() { return !!Ad && ready && slot.reward.ok; },
    // 全画面広告をはさんでから次へ。Web 版や、まだ読めていない時は、そのまま進む
    via(next) {
      if (busy || showing) return; if (!Ad || !ready || !slot.inter.ok) return next();
      busy = true; present('inter', () => Ad.showInterstitial()).then(() => { busy = false; next(); });
    },
    reward: () => present('reward', () => Ad.showRewardVideoAd()),
    whenPrivacy(f) { onPrivacy = f; f(privacy); }, openPrivacy: () => Ad?.showPrivacyOptionsForm().catch(() => {}),
    onBack(f) { plug.App?.addListener('backButton', () => { if (!showing && !busy) f(); }); }, exit: () => plug.App?.exitApp(),
    share: plug.Share ? o => plug.Share.share(o) : null,
  };
}
