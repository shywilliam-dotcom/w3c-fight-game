// ============ 英雄系统 ============
// 从祭坛召唤英雄
function spawnHero(altar, slotIdx) {
  const slot = altar.slots[slotIdx];
  if (!slot.unlocked || slot.state !== 'dead') return null;
  const def = UNIT_TYPES[slot.unitType];
  const lv = slot.heroLevel || 1;
  const isMage = ['mage','arcane','ice','fire'].includes(slot.unitType);
  const mul = Math.pow(1.15, lv-1); // 英雄每级+15%
  const isArcher = ['archer','musketeer','ranger','crossbow'].includes(slot.unitType);
  const rangeMul = isArcher ? (1 + (lv-1)*0.05) : 1.0;
  let speedMul = 1.0;
  if (def.armorType === 'fort') speedMul = 0.8;
  else if (def.armorType === 'light') speedMul = 1.3;
  else if (def.armorType === 'unarmored') speedMul = 0.9;
  if (isMage) speedMul = 0.9;
  const yOff = (slotIdx - 1.5) * 40; // 16格在基地附近排开
  const heroId = ++game.heroIdCounter;
  const heroLane = (typeof slot.lane==='number' && slot.lane>=0 && slot.lane<=2) ? slot.lane : assignHeroLane(altar.side);
  if (typeof slot.lane!=='number') slot.lane = heroLane;
  const u = {
    x:altar.x + (altar.side==='my'?60:-60), y:LANE_Y[heroLane]+yOff, yOff:yOff, lane:heroLane, side:altar.side, type:slot.unitType,
    name:slot.heroName || getUnitName(slot.unitType),
    isHero:true, heroId:heroId, transformCount: slot.transformCount || 0,
    altarRef:{altarIdx:game.altars.indexOf(altar), slotIdx:slotIdx},
    dir: altar.side==='my'?1:-1, level:lv, exp:slot.heroExp||0, expToNext:expToLevel(lv),
    atkType: def.atkType || 'normal',
    armorType: def.armorType || 'unarmored',
    flatArmor: def.armor || 0, baseArmor: def.armor || 0,
    hp:Math.round(def.hp*mul), maxHp:Math.round(def.hp*mul),
    atk:Math.round(def.atk*mul), atkSpeed:def.atkSpeed,
    range:def.range*rangeMul*SCALE, speed:def.speed*speedMul*SCALE, atkTimer:0.3,
    crit:['cannon','rocket','tesla','siege'].includes(slot.unitType)?0:(slot.unitType==='fighter'?0.10:0.05)*mul,
    dodge:['cannon','rocket','tesla','siege'].includes(slot.unitType)?0:(slot.unitType==='fighter'?0.15:0.05)*mul,
    instantKill:0, polymorpth:0, burnDps:0, poison:0, poisonDps:0, splash:0,
    doubleStrike:0, doubleAttack:0, reflectPierce:0, reflectMagic:0, reflectMagicCD:0, multiTarget:0, splashRange:0,
    focusFire:0, focusStacks:0, focusTarget:null, doubleStrikeBonus:0,
    aoe:0, dmgReduce:0, buildingDamage:0,
    iceBlock:false, berserk:false, holyHeal:false, holyHealCD:0,
    armorPierce:false, armorReduce:0, summonGolem:0, chainLightning:0, longRange:0,
    stun:0, vulnerable:0, dodgeCounter:false, execute:0, electricField:0,
    summonSkeleton:0, skeletonTimer:0, burnStack:0,
    currentTarget:null, targetSwitchTimer:0, firstAttackDone:false,
    shieldWall:0, shieldCD:0, shield:0, shieldAlly:0, shieldAllyCD:0,
    golemCD:0, charge:0, chargeCD:0, rocketCd:0,
    airSlugCD:0, airSlugStacks:0, stunBlastCD:0, stunBlastStacks:0,
    pierceCD:0, blizzardCD:0, whirlwindCD:0, whirlwindActive:0,
    backJumpCD:0, knockback:0, strikeStun:0, healAlly:0,
    ultimate: lv>=6 ? def.ult : null,
    st:{ polymorphed:0, burn:0, burnDps:0, poison:0, poisonDps:0, poisonStacks:0, iceBlock:0, iceBlockCD:0, stun:0, vulnerable:0, burnStacks:0, slow:0 },
    _retreatTimer:0, _aiTarget:null
  };
  // 保存英雄名字到slot
  slot.heroName = u.name;
  slot.heroId = heroId;
  slot.state = 'alive';
  slot.heroLevel = lv;
  slot.heroExp = u.exp;
  // 应用技能
  [def.skill1, def.skill2, def.skill3].forEach(s => {
    if (!s) return;
    if (s.k==='dmgReduce') u.dmgReduce = s.v*mul;
    else if (s.k==='crit') u.crit = Math.max(u.crit, s.v*mul);
    else if (s.k==='dodge') u.dodge = Math.max(u.dodge, s.v*mul);
    else if (s.k==='instantKill') u.instantKill = s.v;
    else if (s.k==='polymorph') u.polymorpth = s.v*mul;
    else if (s.k==='burnDps') u.burnDps = s.v*mul;
    else if (s.k==='poison') { u.poison = s.v*mul; u.poisonDps = s.dps || 0; }
    else if (s.k==='splash') { u.splash = s.v*mul; u.splashRange = s.range || 40; }
    else if (s.k==='doubleStrike') u.doubleStrike = s.v*mul;
    else if (s.k==='doubleAttack') u.doubleAttack = s.v;
    else if (s.k==='reflectPierce') u.reflectPierce = s.v;
    else if (s.k==='reflectMagic') u.reflectMagic = s.v;
    else if (s.k==='focusFire') u.focusFire = s.v;
    else if (s.k==='armorReduce') u.armorReduce = s.v;
    else if (s.k==='stun') u.stun = s.v*mul;
    else if (s.k==='vulnerable') u.vulnerable = s.v*mul;
    else if (s.k==='execute') u.execute = s.v;
    else if (s.k==='chainLightning') u.chainLightning = s.v;
    else if (s.k==='parryArcher') u.parryArcher = s.v;
    else if (s.k==='healAlly') u.healAlly = s.v;
    else if (s.k==='electricField') u.electricField = s.v;
    else if (s.k==='longRange') u.longRange = s.v;
    else if (s.k==='multiTarget') u.multiTarget = s.v;
    else if (s.k==='dodgeCounter') u.dodgeCounter = true;
    else if (s.k==='summonGolem') u.summonGolem = s.v;
    else if (s.k==='summonSkeleton') u.summonSkeleton = s.v;
  });
  if (slot.unitType==='fighter') { u.dodge += (lv-1)*0.05; u.dodgeCounter = true; }
  bondBindAndApply(u);   // v14.69i 冻结基底 + 立即按当前帧表回算（技能/成长应用完毕之后）
  game.units.push(markPending(u));
  // v14.35 只有玩家主动接管才算"受控"：这里不再自动接管任何英雄
  // 理由（主人）：玩家没接管的时候英雄本来就该由 AI 处理，不该白占一个受控位。
  // 接管途径：点击己方英雄（6273）／信息栏"手动操控"按钮 → 那一刻才置 _playerControlled=true，
  // 交回 / 阵亡（1119）时置 false，重新由 AI 接管。
  u._playerControlled = false;
  // 探针：slot 身份追踪（对象引用 + 祭坛槽位）
  u._ref = (game._uRef = (game._uRef || 0) + 1);
  u._slotInfo = (game.altars.indexOf(altar)) + ':' + slotIdx + ':' + slot.unitType;
  u._slotKey = slotIdx; // 镜像一致：两侧第 k 个祭坛槽位同号
  if (DEBUG || game._slotTrace) console.error('USLOT_CREATE', +game.time.toFixed(1), u.side + '#' + slot.unitType, 'ref=' + u._ref,
    'slotInfo=' + u._slotInfo, 'lv=' + lv, 'x=' + Math.round(u.x));
  if(DEBUG) dlog('spawn', 'hero ' + u.name + ' type=' + u.type + ' side=' + u.side + ' lv=' + lv + ' heroId=' + heroId);
  pushCombatLog(`⚔ ${u.name}（${def.name} Lv.${lv}）登场！`, u.side);
  if (altar.side === 'my') AudioKit.play('buy');
  return u;
}

// 给击杀点附近英雄分配经验
function giveExp(killer, x, y, amount) {
  if (!amount || amount <= 0) return;
  if(DEBUG) dlog('exp', 'giveExp amount=' + amount + ' killer=' + (killer&&killer.name), {x:x,y:y});
  const side = killer.side;
  // 找到1500范围内的友方英雄
  const heroes = game.units.filter(u => u.isHero && u.side===side && u.hp>0 && Math.hypot(u.x-x, u.y-y) <= EXP_SHARE_RANGE);
  if (heroes.length === 0) return;
  // 击杀者额外+20%
  const baseShare = amount / heroes.length;
  heroes.forEach(h => {
    let gain = baseShare;
    if (h === killer) gain *= 1.2;
    gain = Math.round(gain);
    h.exp += gain;
    // 检查升级
    while (h.exp >= h.expToNext && h.level < MAX_HERO_LEVEL) {
      h.exp -= h.expToNext;
      h.level++;
      h.expToNext = expToLevel(h.level);
      // 升级属性成长
      const mul = 1.15;
      const oldMaxHp = h.maxHp;
      h.maxHp = Math.round(h.maxHp * mul);
      h.hp += (h.maxHp - oldMaxHp); // 升级回血
      // v14.69i：等级成长只乘不可变基底（否则羁绊加成会被反复复合）
      if (h._bAtk !== undefined) h._bAtk = Math.round(h._bAtk * mul);
      h.atk = Math.round(h.atk * mul);
      if(DEBUG) dlog('levelup', h.name + ' -> Lv' + h.level);
      if (h.level === 6) {
        const def = UNIT_TYPES[h.type];
        h.ultimate = def.ult;
        pushCombatLog(`✨ ${h.name} 升到Lv.${h.level}！解锁大招！`, h.side);
      } else {
        pushCombatLog(`✨ ${h.name} 升到Lv.${h.level}！`, h.side);
      }
    }
    if (h._bAtk !== undefined) recomputeBond(h, bondOf(h.side));   // v14.69i 升级后从新基底重算
    // 同步到祭坛slot
    if (h.altarRef) {
      const altar = game.altars[h.altarRef.altarIdx];
      if (altar) {
        const slot = altar.slots[h.altarRef.slotIdx];
        if (slot) { slot.heroLevel = h.level; slot.heroExp = h.exp; }
      }
    }
  });
}

// 英雄死亡处理
function onHeroDeath(hero) {
  if (!hero.isHero || !hero.altarRef) return;
  hero._playerControlled=false; hero._manualOrder=null; // 死亡自动交回AI
  const altar = game.altars[hero.altarRef.altarIdx];
  if (!altar) return;
  const slot = altar.slots[hero.altarRef.slotIdx];
  if (!slot) return;
  slot.state = 'dead';
  slot.heroLevel = hero.level;
  slot.heroExp = hero.exp;
  slot.heroName = hero.name;
  slot.transformCount = hero.transformCount || 0;
  if (game._mvTrace) console.error('USLOT_REMOVE', +game.time.toFixed(1), hero.side + '#' + hero.type, 'ref=' + (hero._ref||-1), 'slotInfo=' + (hero._slotInfo||'-'));
  slot.reviveCost = getReviveCost(hero.type, hero.level);
  slot.reviveTotal = getReviveTime(hero.level);   // v14.21 记录总罚站时长，用于限制"秒买活"
  slot.reviveTimer = getReviveTime(hero.level);
  if(DEBUG) dlog('death', 'hero death ' + hero.name + ' lv=' + hero.level, {side:hero.side});
  pushCombatLog(`💀 ${hero.name} 阵亡！复活需${slot.reviveTimer.toFixed(0)}秒，费用${slot.reviveCost}金`, hero.side);
}

// 更新祭坛（复活倒计时、自动复活）
function updateAltars(dt) {
  game.altars.forEach(altar => {
    altar.slots.forEach(slot => {
      if (slot.state === 'dead') {
        slot.reviveTimer -= dt;
        if (slot.reviveTimer <= 0) {
          slot.reviveTimer = 0;
          // v13.00修R1跨方金币泄漏：AUTO自动复活仅处理我方祭坛（altar.side==='my'），
          // 用 game.gold 扣费；敌方死亡英雄复活由 aiDecide（aiGold.enemy）负责，绝不拿玩家金币。
          if (game.autoRevive && altar.side === 'my') {
            const availableGold = game.gold;
            if (availableGold >= slot.reviveCost) {
              game.gold -= slot.reviveCost;
              if(DEBUG) dlog('revive', 'auto-revive side=' + altar.side + ' cost=' + slot.reviveCost);
              spawnHero(altar, altar.slots.indexOf(slot));
            }
          }
        }
      }
    });
  });
}

// 手动复活英雄
function manualRevive(altarIdx, slotIdx) {
  const altar = game.altars[altarIdx];
  if (!altar || altar.side !== 'my') return false;
  const slot = altar.slots[slotIdx];
  if (!slot || slot.state !== 'dead' || slot.reviveTimer > 0) return false;
  if (game.gold < slot.reviveCost) return false;
  game.gold -= slot.reviveCost;
  if(DEBUG) dlog('revive', 'manual-revive cost=' + slot.reviveCost, {gold:game.gold});
  spawnHero(altar, slotIdx);
  return true;
}

// 澄海3C式英雄召唤费：第一个英雄较贵，之后每多买一个递增（英雄是重大投资，不是量产兵）
// 实际费 = (兵种基础cost + 100) × (1 + 0.4 × 已解锁数)
function summonCost(unitType, side) {
  const def = UNIT_TYPES[unitType];
  if (!def) return 0;
  let owned = 0;
  for (const a of game.altars) if (a.side === side) for (const s of a.slots) if (s.unlocked) owned++;
  return Math.round((def.cost + 100) * (1 + 0.4 * owned));
}
// 解锁祭坛栏位（选择英雄种类）
function unlockAltarSlot(altarIdx, slotIdx, unitType) {
  const altar = game.altars[altarIdx];
  if (!altar || altar.side !== 'my') return false;
  const slot = altar.slots[slotIdx];
  if (!slot || slot.unlocked) return false;
  // 英雄名额限制：已拥有的英雄数达到名额上限则不能新增（需满级英雄解锁）
  if (unlockedHeroCount('my') >= heroSlotsLimit('my')) return false;
  const def = UNIT_TYPES[unitType];
  if (!def) return false;
  const cost = summonCost(unitType, 'my');
  if (game.gold < cost) return false;
  game.gold -= cost;
  slot.unlocked = true;
  slot.unitType = unitType;
  slot.state = 'dead';
  slot.heroLevel = 1;
  slot.heroExp = 0;
  slot.reviveTimer = 0;
  slot.lane = assignHeroLane('my'); // 新英雄自动分到最少英雄的一路（可后改）
  slot.reviveCost = getReviveCost(unitType, 1);
  // 解锁后立即召唤（首次免费）
  spawnHero(altar, slotIdx);
  return true;
}

