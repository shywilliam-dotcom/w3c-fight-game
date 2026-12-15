// ==================== v14.69i 补刀辅助（L1 斩杀刻度 / L2 补刀·反补） ====================
// 口径：
//  · 判据是"可斩杀"（predictNextHit >= 帧初血量），不是"血量最低"
//  · 一次按键 = 一次攻击意图，打完即消费（绝不常驻自动）
//  · 目标定序：金币价值高 > 距离近 > simSeedKey（零坐标，绝不靠数组序）
//  · 只在玩家接管路径（playerControlUpdate）生效；AI/comp-sim 无接管者 ⇒ 零影响
const LH = Object.freeze({ enable:1, denyPerWave:2, reach:24 });
// 选出本次意图的目标；kind='last' 正补(敌方) / 'deny' 反补(己方)
function lhPick(kind) {
  const ctrl = (typeof getControlledHero === 'function') ? getControlledHero() : null;
  if (!ctrl || !LH.enable) return { ctrl:null, target:null };
  if (kind === 'deny' && (game._denyWaveN || 0) >= LH.denyPerWave) return { ctrl, target:null };
  const wantEnemy = (kind !== 'deny');
  const rng = ctrl.range + LH.reach;
  let best = null, bestV = -1, bestD = 0, bestK = '';
  const pool = game._roster0F || game.units;
  for (const o of pool) {
    if (!o || o === ctrl) continue;
    if (o.type === undefined && !o.isHero) continue;                 // 建筑不参与
    if (wantEnemy ? (o.side === ctrl.side) : (o.side !== ctrl.side)) continue;
    if (o.hp <= 0 || hpDec(o) <= 0) continue;
    if (stF0(o, 'iceBlock') > 0) continue;
    const d = Math.hypot(o.x - ctrl.x, o.y - ctrl.y);
    if (d > rng) continue;
    if (predictNextHit(ctrl, o) < hpDec(o)) continue;                // 斩杀线：读帧初
    const v = (UNIT_TYPES[o.type] && UNIT_TYPES[o.type].cost) || 0;
    const k = simSeedKey(o);
    if (!best || v > bestV
        || (v === bestV && d < bestD - 1e-6)
        || (v === bestV && Math.abs(d - bestD) <= 1e-6 && k < bestK)) { best = o; bestV = v; bestD = d; bestK = k; }
  }
  return { ctrl, target: best };
}
// 按键入口（UI 调用）：只登记意图，真正的选靶在下一帧帧初做
function lhPress(kind) {
  if (!LH.enable) return false;
  const ctrl = (typeof getControlledHero === 'function') ? getControlledHero() : null;
  if (!ctrl) return false;
  const p = lhPick(kind);
  if (!p.target) return false;                                        // 无目标时不登记，避免空按键
  game._lhIntent = { kind: kind, t: game.time };
  return true;
}
// 帧初解析（_roster0F 快照之后、任何伤害之前）
function lhResolve(game) {
  const it = game._lhIntent;
  if (!it) return;
  game._lhIntent = null;
  if (!LH.enable) return;
  const p = lhPick(it.kind);
  if (!p.ctrl || !p.target) return;
  p.ctrl._lhOrder = { target: p.target, kind: it.kind, t: game.time, key: simSeedKey(p.target) };
  if (typeof aiStat === 'function') aiStat('my', 'lhOrder');
}
// 打掉即消费（一次按键只换一次攻击）
function lhConsume(u, tgt) {
  if (!u || !u._lhOrder) return;
  if (tgt !== u._lhOrder.target) return;
  if (u._lhOrder.kind === 'deny') game._denyWaveN = (game._denyWaveN || 0) + 1;
  u._lhOrder = null;
}

function aiDecide(side, dt) {
  if (game.gameOver) return;
  const key = side==='my' ? 'my' : 'enemy';
  // v14.16 底薪改为每 10 秒 10 金
  game.aiGoldBaseT = game.aiGoldBaseT || { my: 0, enemy: 0 };
  game.aiGoldBaseT[key] += (dt||0.1);
  while (game.aiGoldBaseT[key] >= BASE_GOLD_INTERVAL) {
    game.aiGoldBaseT[key] -= BASE_GOLD_INTERVAL;
    game.aiGold[key] += BASE_GOLD_AMOUNT;
    if (game.incomeSrc) game.incomeSrc[key].fixed += BASE_GOLD_AMOUNT;
    s1InterestTick(key);   // S1 利息：同一节奏结算（只吃 aiGold，写 aiBonus）
  }
  if (game.aiBuildCD[key]>0) game.aiBuildCD[key] -= dt;
  if (game.aiReviveCD[key]>0) game.aiReviveCD[key] -= dt;
  const gold = s1Gold(key);   // S1：自然金币 + 利息/连胜独立账本
  const altars = game.altars.filter(a => a.side === side);
  const t = game.time;

  // 统计已解锁/存活英雄类型（用于阵容搭配）
  const aliveTypes = [];
  altars.forEach(a => a.slots.forEach(s => { if (s.unlocked && s.state==='alive') aliveTypes.push(s.unitType); }));
  const unlockedCount = altars.reduce((n,a)=>n+a.slots.filter(s=>s.unlocked).length, 0);
  const reserve = cheapestReviveCost(altars) * AI_PARAMS.reserveReviveCount;
  const foeReadable = enemyArmorMix(side).n >= COUNTER_P.minReadable;

  // 1. 前期（0-60s）优先解锁到名额上限
  const targetHeroes = Math.min(t < AI_PARAMS.earlyPhaseEnd ? AI_PARAMS.earlyTargetHeroes : MAX_HERO_LIMIT, heroSlotsLimit(key));
  if (unlockedCount < targetHeroes && game.aiBuildCD[key] <= 0) {
    const laneNeed = pressureLane(side);
    // v14.39 买不起就别 pick：原来每帧都先算一次选型（会消耗 Math.random），
    // 双方调用次数不同 → 全局随机流错位（暴击/闪避时序也受影响）
    const _cheapest = Math.min(...['melee','archer','mage','cannon'].map(k => summonCost(k, key)));
    if (gold - _cheapest < reserve && unlockedCount >= 2) return;
    const pick = aiPickBasicType(aliveTypes, side, laneNeed);
    const cost = summonCost(pick, key);
    // 保留至少 reserve 的复活费；最初期先保证开局
    if (gold - cost >= reserve || unlockedCount < 2) {
      const slot = findEmptySlot(altars);
      if (slot) {
        s1Spend(key, cost);
        slot.slot.unlocked = true;
        slot.slot.unitType = pick;
        slot.slot.state = 'dead';
        slot.slot.heroLevel = 1;
        slot.slot.heroExp = 0;
        slot.slot.reviveTimer = 0;
        slot.slot.reviveCost = getReviveCost(pick, 1);
        slot.slot.lane = (COUNTER_P.laneCounter && t >= AI_PARAMS.earlyPhaseEnd) ? laneNeed : assignHeroLane(key); // laneCounter=1 时中期优先补压力路
        spawnHero(slot.altar, slot.idx);
        game.aiBuildCD[key] = AI_PARAMS.aiBuildInterval;
        if (foeReadable) aiStat(side, 'counterPick');
        return;
      }
    }
  }

  // 2. 复活：按优先级（等级/转职/团战路）
  if (game.aiReviveCD[key] <= 0) {
    const victim = aiPickRevive(altars);
    // v14.23 撤掉"必须罚站 30% 才能买活"的门控：主人明确要"愿意花钱就花"。
    // 钱花在买活上就买不了兵/升不了级，这本身就是一条经济差异，不需要额外限制
    if (victim && gold >= victim.slot.reviveCost) {
      s1Spend(key, victim.slot.reviveCost);
      spawnHero(victim.altar, victim.idx);
      game.aiReviveCD[key] = AI_PARAMS.aiReviveInterval;
      aiStat(side, 'revive');
      return;
    }
  }

  // 3. 4级自动转职（中期开始）：按阵容缺口选方向
  if (t >= AI_PARAMS.earlyPhaseEnd) {
    const xf = aiPickTransform(altars, side);
    if (xf) {
      const cost = Math.round(UNIT_TYPES[xf.unit.type].cost * AI_PARAMS.transformCostMul);
      // 全员存活且金币>300 才转职；并保留复活储备
      const allAlive = altars.every(a=>a.slots.every(s=>!s.unlocked || s.state==='alive'));
      if (gold >= cost && gold - cost >= reserve && (allAlive || gold > 200)) {
        s1Spend(key, cost);
        aiDoTransform(xf.unit, xf.key);
        aiStat(side, 'upgrade');
        if (xf.countered) aiStat(side, 'counterPick');
        return;
      }
    }
  }
}

