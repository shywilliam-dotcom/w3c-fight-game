// ============ 出兵 =====
function spawnUnit(b) {
  // 每方最多30个战斗单位（不含召唤物）
  const myCount = game.units.filter(u => u.side===b.side && u.type!=='skeleton' && u.type!=='golem').length;
  if (myCount >= 30) return;
  const def = UNIT_TYPES[b.unitType];
  const lv = b.level || 1;
  // 兵种分类
  const isMage = ['mage','arcane','ice','fire'].includes(b.unitType);
  // 统一成长系数1.1
  const mul = Math.pow(1.1, lv-1);
  // 只有弓手类射程成长，其他单位射程不成长
  const isArcher = ['archer','musketeer','ranger','crossbow'].includes(b.unitType);
  const rangeMul = isArcher ? (1 + (lv-1)*0.05) : 1.0;
  // 后期rush：300秒后新出兵攻击每60秒+15%
  const timeMul = 1 + Math.max(0, (game.time-300)/60)*0.15;
  // 移动速度按护甲类型调整
  let speedMul = 1.0;
  if (def.armorType === 'fort') speedMul = 0.8; // 城甲-20%
  else if (def.armorType === 'light') speedMul = 1.3; // 轻甲+30%
  else if (def.armorType === 'unarmored') speedMul = 0.9; // 无甲-10%
  if (isMage) speedMul = 0.9; // 法师类都-10%
  // v14.65 对称：y 偏移改为按本方出兵序号确定性生成（两侧同序号同偏移，不消耗全局随机）
  const _hSeq = (game._hSpawnSeq = game._hSpawnSeq || {my:0, enemy:0});
  const _hk = _hSeq[b.side]++;
  const yOff = ((((_hk * 7) % 11) - 5) / 5) * 90;
  const u = {
    x:b.side==='my'?MY_BASE_X+40:EN_BASE_X-40, y:LANE_Y[b.lane]+yOff, yOff:yOff, lane:b.lane, side:b.side, type:b.unitType,
    name:getUnitName(b.unitType),
    dir: b.side==='my'?1:-1, level:lv,
    atkType: def.atkType || 'normal',
    armorType: def.armorType || 'unarmored',
    flatArmor: def.armor || 0, baseArmor: def.armor || 0,
    hp:Math.round(def.hp*mul), maxHp:Math.round(def.hp*mul),
    atk:Math.round(def.atk*mul*timeMul), atkSpeed:def.atkSpeed,
    range:def.range*rangeMul*SCALE, speed:def.speed*speedMul*SCALE, atkTimer:0,
    crit:['cannon','rocket','tesla','siege'].includes(b.unitType)?0:(b.unitType==='fighter'?0.10:0.05)*mul, dodge:['cannon','rocket','tesla','siege'].includes(b.unitType)?0:(b.unitType==='fighter'?0.15:0.05)*mul, instantKill:0, polymorpth:0,
    burnDps:0, poison:0, poisonDps:0, splash:0,
    doubleStrike:0, doubleAttack:0, reflectPierce:0, reflectMagic:0, reflectMagicCD:0, multiTarget:0, splashRange:0,
    focusFire:0, focusStacks:0, focusTarget:null,
    doubleStrikeBonus:0, // 连击保底：未触发时+10%
    aoe:0, dmgReduce:0, buildingDamage:0,
    iceBlock:false, berserk:false, holyHeal:false, holyHealCD:0,
    armorPierce:false, armorReduce:0, summonGolem:0, chainLightning:0, longRange:0,
    stun:0, vulnerable:0, dodgeCounter:false, execute:0, electricField:0,
    summonSkeleton:0, skeletonTimer:0, burnStack:0,
    currentTarget:null, targetSwitchTimer:0, firstAttackDone:false,
    shieldWall:0, shieldCD:0, shield:0,
    shieldAlly:0, shieldAllyCD:0, dmgReduce:0,
    golemCD:0, charge:0, chargeCD:0, rocketCd:0,
    airSlugCD:0, airSlugStacks:0, stunBlastCD:0, stunBlastStacks:0,
    pierceCD:0, blizzardCD:0, whirlwindCD:0, whirlwindActive:0,
    backJumpCD:0, knockback:0, strikeStun:0, healAlly:0,
    ultimate: lv>=6 ? def.ult : null,
    st:{ polymorphed:0, burn:0, burnDps:0, poison:0, poisonDps:0, poisonStacks:0, iceBlock:0, iceBlockCD:0, stun:0, vulnerable:0, burnStacks:0, slow:0 }
  };
  // 自动应用skill1/skill2/skill3（按等级缩放）
  [def.skill1, def.skill2, def.skill3].forEach(s => {
    if (!s) return;
    if (s.k==='dmgReduce') u.dmgReduce = s.v*mul;
    else if (s.k==='crit') u.crit = Math.max(u.crit, s.v*mul);
    else if (s.k==='dodge') u.dodge = Math.max(u.dodge, s.v*mul);
    else if (s.k==='instantKill') u.instantKill = s.v; // 固定3%不成长
    else if (s.k==='polymorph') u.polymorpth = s.v*mul;
    else if (s.k==='burn') u.burnDps = 20*mul;
    else if (s.k==='poison') { u.poison = s.v*mul; u.poisonDps = 6*mul; }
    else if (s.k==='splash') u.splash = s.v*mul;
    else if (s.k==='splashRange') u.splashRange = s.v*rangeMul;
    else if (s.k==='doubleStrike') u.doubleStrike = s.v*mul;
    else if (s.k==='doubleAttack') u.doubleAttack = s.v; // 固定概率攻击2次，不成长
    else if (s.k==='reflectPierce') u.reflectPierce = s.v; // 反射穿刺伤害，不成长
    else if (s.k==='reflectMagic') u.reflectMagic = s.v; // 反射魔法攻击CD，不成长
    else if (s.k==='focusFire') u.focusFire = s.v;
    else if (s.k==='armorPierce') u.armorPierce = !!s.v;
    else if (s.k==='aoe') u.aoe = s.v;
    else if (s.k==='berserk') u.berserk = !!s.v;
    else if (s.k==='holyHeal') u.holyHeal = !!s.v;
    else if (s.k==='iceBlock') u.iceBlock = !!s.v;
    else if (s.k==='summonGolem') u.summonGolem = s.v; // v14.49 CD 不吃等级倍率
    else if (s.k==='chainLightning') u.chainLightning = s.v;
    else if (s.k==='buildingDamage') u.buildingDamage = s.v;
    else if (s.k==='longRange') u.range *= 1.3;
    else if (s.k==='stun') u.stun = s.v*mul;
    else if (s.k==='vulnerable') u.vulnerable = s.v*mul;
    else if (s.k==='dodgeCounter') u.dodgeCounter = !!s.v;
    else if (s.k==='execute') u.execute = s.v;
    else if (s.k==='parryArcher') u.parryArcher = s.v; // 固定30%不成长
    else if (s.k==='electricField') u.electricField = s.v;
    else if (s.k==='summonSkeleton') u.summonSkeleton = s.v;
    else if (s.k==='burnStack') u.burnStack = 1;
    else if (s.k==='shieldWall') u.shieldWall = s.v;
    else if (s.k==='shieldAlly') u.shieldAlly = s.v;
    else if (s.k==='charge') u.charge = s.v;
    else if (s.k==='backJump') u.backJump = s.v;
    else if (s.k==='knockback') u.knockback = s.v;
    else if (s.k==='strikeStun') u.strikeStun = s.v;
    else if (s.k==='healAlly') u.healAlly = s.v;
    else if (s.k==='armorReduce') u.armorReduce = s.v;
  });
  // 格斗家专属：闪避随等级大幅成长（后期型）
  if (b.unitType==='fighter') { u.dodge += (lv-1)*0.05; u.dodgeCounter = true; }
  // v14.33 修复阵营不对称：羁绊原来只对 side==='my' 生效，敌方 buff 算出来从来没用过
  function buffsOf(side) {
    const b = (side === 'my') ? game.myBuffs : game.enemyBuffs;
    return b || {};
  }
  // 羁绊：法师3种齐全 → 全体血量+15%
  if (buffsOf(b.side).mageMaster) {
    u.maxHp = Math.round(u.maxHp*1.15);
    u.hp = u.maxHp;
  }
  bondBindAndApply(u);   // v14.69i 冻结基底 + 立即按当前帧表回算（不留裸基底瞬态）
  game.units.push(markPending(u));
  if(DEBUG) dlog('spawn', 'unit ' + u.name + ' type=' + u.type + ' side=' + u.side + ' lv=' + u.level, {x:u.x,y:u.y});
}

// v14.27 波次参数：每30秒一波、每路2个（每方每波6个，三路合计）
const MINION_WAVE_INTERVAL = 2;
const MINION_WAVE_SIZE = 1;

// 生成无技能小兵
function spawnMinion(side, lane) {
  // v14.25 取消"每方20兵上限"：出兵严格按基地节拍（每2秒三路各1），不受死亡速度影响
  // 旧上限导致"死得快才刷得出来"，双方出兵量被死亡速度反推（我方581 vs 敌方315），
  // 这不是设计意图——兵线推进速度应该由战斗结果决定，而不是由刷兵上限决定。
  // 仅保留 600 的性能安全阀（正常局远达不到，纯粹防止极端堆兵拖垮渲染）
  const myCount = game.units.filter(u => u.side===side && u.type==='minion').length;
  if (myCount >= 600) { if (typeof aiStat==='function') aiStat(side,'spawnSkip'); return; }
  // 小兵等级：每40秒+1级，属性+10%/级（对齐英雄升级节奏：模拟中位2级20s/3级51s/4级101s）
  const mLevel = Math.floor(game.time / MINION_LEVEL_INTERVAL) + 1;
  // v14.8 超级兵：该路每被破一座塔，我出兵 +15%（最多 +45%），越推越强，逼防守方必须回防
  const superLv = (game.superBuff && game.superBuff[side] && game.superBuff[side][lane]) || 0;
  const mMul = (1 + (mLevel - 1) * 0.1) * (1 + superLv * 0.15);
  // v14.65 对称：小兵 y 偏移改为按本方出兵序号确定性生成
  const _mSeq = (game._mSpawnSeq = game._mSpawnSeq || {my:0, enemy:0});
  const _mk = _mSeq[side]++;
  const yOff = ((((_mk * 7) % 11) - 5) / 5) * 60 * GEO;
  const u = {
    x: side==='my'?MY_BASE_X+60*GEO:EN_BASE_X-60*GEO,
    y: LANE_Y[lane]+yOff, yOff:yOff, lane:lane, side:side, type:'minion', _mk:_mk,
    name: superLv>0 ? '超级兵' : '小兵', dir: side==='my'?1:-1, level:mLevel,
    atkType:'normal', armorType:'unarmored',
    flatArmor:0, baseArmor:0,
    hp:Math.round(150*mMul), maxHp:Math.round(150*mMul), atk:Math.round(8*mMul), atkSpeed:1.0,
    range:15*SCALE, speed:70*SCALE, atkTimer:0,
    crit:0, dodge:0, instantKill:0, polymorpth:0,
    burnDps:0, poison:0, poisonDps:0, splash:0,
    doubleStrike:0, doubleAttack:0, reflectPierce:0, reflectMagic:0, reflectMagicCD:0,
    multiTarget:0, splashRange:0, focusFire:0, focusStacks:0, focusTarget:null,
    doubleStrikeBonus:0, aoe:0, dmgReduce:0, buildingDamage:0,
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
    ultimate:null, isHero:false,
    st:{ polymorphed:0, burn:0, burnDps:0, poison:0, poisonDps:0, poisonStacks:0, iceBlock:0, iceBlockCD:0, stun:0, vulnerable:0, burnStacks:0, slow:0 }
  };
  game.units.push(markPending(u));
  if(DEBUG) dlog('spawn', 'minion side=' + side + ' lane=' + lane + ' lv=' + mLevel);
}

