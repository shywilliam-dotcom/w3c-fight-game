// ============ S1 经济层（利息 + 连胜连败）=====
// 口径全部来自 S1-PRD.md，实现层不得自行改数：
//  §1.1 利息只吃自然金币 aiGold，不吃 aiBonus（防复利自激），写入 aiBonus
//  §2.3 draw 显式归零，禁止 winner==='side' 二分支兜底
//  §7.5d(1) streak 只属于单局 session，startMatch 无条件置 0
//  §4.2/§1.2 全程确定性，不碰 Math.random
const S1 = Object.freeze({
  enable: true,
  interestUnit: 10,     // 每 10 金
  interestCap: 5,       // 每回合上限 +5
  roundInterval: BASE_GOLD_INTERVAL,   // 一个"回合"= 一次底薪结算（10s），确定性
  streakWin:  [0, 0, 3, 5, 7],   // 连胜 1/2/3/4+ → 奖励（下标=连胜数）
  streakLose: [0, 0, 2, 4, 6],   // 连败 1/2/3/4+ → 补偿
});
function s1InterestTick(key) {
  if (!S1.enable || !game) return 0;
  game.roundNo = game.roundNo || { my: 0, enemy: 0 };
  game.aiBonus = game.aiBonus || { my: 0, enemy: 0 };
  game.roundNo[key] = (game.roundNo[key] || 0) + 1;
  const itr = Math.min(S1.interestCap, Math.floor((game.aiGold[key] || 0) / S1.interestUnit));
  if (itr > 0) {
    game.aiBonus[key] = (game.aiBonus[key] || 0) + itr;
    if (game.incomeSrc && game.incomeSrc[key]) game.incomeSrc[key].interest = (game.incomeSrc[key].interest || 0) + itr;
  }
  return itr;
}
// 购买时把独立账本并进可用金币；先扣 aiBonus 再扣 aiGold（两侧同序，镜像等价）
function s1Spend(key, cost) {
  game.aiBonus = game.aiBonus || { my: 0, enemy: 0 };
  let rest = cost;
  const b = game.aiBonus[key] || 0;
  if (b > 0) { const use = Math.min(b, rest); game.aiBonus[key] = b - use; rest -= use; }
  if (rest > 0) game.aiGold[key] = (game.aiGold[key] || 0) - rest;
  return cost;
}
function s1Gold(key) { return (game.aiGold[key] || 0) + ((game.aiBonus && game.aiBonus[key]) || 0); }
// 单局结束结算：draw 显式归零（§2.3），胜/负按 §2.1 翻号；奖励写入 seriesBonus 供下一局起手并入
function s1SettleMatch(winner) {
  if (!game) return;
  game.streak = game.streak || { my: 0, enemy: 0 };
  game.seriesBonus = game.seriesBonus || { my: 0, enemy: 0 };
  if (winner === 'draw') { game.streak.my = 0; game.streak.enemy = 0; return; }  // 单独一支，不留二分支
  for (const key of ['my', 'enemy']) {
    const win = (key === winner);
    let s = game.streak[key] || 0;
    if (win) s = (s > 0 ? s + 1 : 1); else s = (s < 0 ? s - 1 : -1);
    game.streak[key] = s;
    const tbl = win ? S1.streakWin : S1.streakLose;
    const amt = tbl[Math.min(Math.abs(s), tbl.length - 1)] || 0;
    game.seriesBonus[key] = (game.seriesBonus[key] || 0) + amt;
  }
}
function income() {
  return 0;   // 连续底薪已废弃，改由 BASE_GOLD_INTERVAL 定时发放
}


