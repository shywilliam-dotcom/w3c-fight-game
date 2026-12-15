// ===== v14.6/v14.7 全局战略层 =====
// 目的不是"让每个英雄更聪明"，而是给劣势方一个反滚雪球的机制：
// 收缩止损 → 攒一波兵力 → 集中到能打的一路换塔。
const STRATEGY_INTERVAL = 12;

// 阈值集中管理（window.__strat 可覆盖，便于参数扫描；不改代码就能调参）
const STRAT_P = {
  consolidate: -0.30,   // 全局劣势线
  tradeWeak: -0.40,     // 弃守路判定
  tradeGood: -0.15,     // 换塔目标路的最低要求
  focus: 0.30,          // 集中兵力判定
  hysteresis: false,    // 模式切换迟滞：实测开启会变僵（平局29%→37.5%），默认关闭
  // v14.7.1: regroupHold/regroupNeedHero/regroupDur 曾用于"集结反打"，实测有害已停用
};
if (typeof window !== 'undefined' && window.__strat) Object.assign(STRAT_P, window.__strat);

