// ============ 1v1模拟（复用主游戏战斗逻辑） ============
// 创建跟主游戏完全一样的unit对象
function createDuelUnit(type, side, lv, x) {
  const def = UNIT_TYPES[type];
  const mul = Math.pow(1.1, lv-1);
  const rangeMul = 1 + (lv-1)*0.05;
  const isMage = ['mage','arcane','ice','fire'].includes(type);
  let speedMul = 1.0;
  if (def.armorType === 'fort') speedMul = 0.8;
  else if (def.armorType === 'light') speedMul = 1.3;
  else if (def.armorType === 'unarmored') speedMul = 0.9;
  if (isMage) speedMul = 0.9;
  const u = {
    x:x, y:320, yOff:0, lane:1, side:side, type:type,
    name:getUnitName(type),
    dir: side==='my'?1:-1, level:lv,
    atkType: def.atkType || 'normal',
    armorType: def.armorType || 'unarmored',
    flatArmor: def.armor || 0, baseArmor: def.armor || 0,
    hp:Math.round(def.hp*mul), maxHp:Math.round(def.hp*mul),
    atk:Math.round(def.atk*mul), atkSpeed:def.atkSpeed,
    range:def.range*rangeMul*SCALE, speed:def.speed*speedMul, atkTimer:0.3, _duel:true,
    crit:['cannon','rocket','tesla','siege'].includes(type)?0:(type==='fighter'?0.10:0.05)*mul,
    dodge:['cannon','rocket','tesla','siege'].includes(type)?0:(type==='fighter'?0.15:0.05)*mul,
    instantKill:0, polymorpth:0,
    burnDps:0, poison:0, poisonDps:0, splash:0,
    doubleStrike:0, doubleAttack:0, reflectPierce:0, reflectMagic:0, reflectMagicCD:0, multiTarget:0, splashRange:0,
    focusFire:0, focusStacks:0, focusTarget:null,
    doubleStrikeBonus:0,
    aoe:0, dmgReduce:0, buildingDamage:0,
    iceBlock:false, berserk:false, holyHeal:false, holyHealCD:0,
    armorPierce:false, armorReduce:0, summonGolem:0, chainLightning:0, longRange:0,
    stun:0, vulnerable:0, dodgeCounter:false, execute:0, electricField:0,
    summonSkeleton:0, skeletonTimer:0, burnStack:0,
    currentTarget:null, targetSwitchTimer:0, firstAttackDone:false,
    shieldWall:0, shieldCD:0, shield:0,
    shieldAlly:0, shieldAllyCD:0,
    golemCD:0, charge:0, chargeCD:0, rocketCd:0,
    airSlugCD:0, airSlugStacks:0, stunBlastCD:0, stunBlastStacks:0,
    pierceCD:0, blizzardCD:0, whirlwindCD:0, whirlwindActive:0,
    backJumpCD:0, knockback:0, strikeStun:0, healAlly:0,
    parryArcher:0, rampageCD:0,
    ultimate: lv>=6 ? def.ult : null,
    holyShieldT:0, holyUltCD:0,
    arrowRainWaves:0, arrowRainWaveTimer:0, arrowRainX:0, arrowRainLane:1, arrowRainDmg:0,
    whirlwindTick:0,
    st:{ polymorphed:0, burn:0, burnDps:0, poison:0, poisonDps:0, poisonStacks:0, iceBlock:0, iceBlockCD:0, stun:0, vulnerable:0, burnStacks:0, slow:0 }
  };
  // 应用技能
  [def.skill1, def.skill2, def.skill3].forEach(s => {
    if (!s) return;
    if (s.k==='dmgReduce') u.dmgReduce = s.v*mul;
    else if (s.k==='crit') u.crit = Math.max(u.crit, s.v*mul);
    else if (s.k==='dodge') u.dodge = Math.max(u.dodge, s.v*mul);
    else if (s.k==='instantKill') u.instantKill = s.v;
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
    else if (s.k==='parryArcher') u.parryArcher = s.v;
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
  if (type==='fighter') { u.dodge += (lv-1)*0.05; u.dodgeCounter = true; }
  return u;
}

// 1v1虚拟game环境（doAttack需要访问game.units等）
let duelGame = null;

function startDuel(typeA, typeB, lv) {
  lv = lv || 6;
  const defA = UNIT_TYPES[typeA], defB = UNIT_TYPES[typeB];
  // 创建跟主游戏一样的unit（y=360中路，lane=1）
  const unitA = createDuelUnit(typeA, 'my', lv, 100);
  unitA.y = 360; unitA.lane = 1; unitA.yOff = 0;
  const unitB = createDuelUnit(typeB, 'enemy', lv, 740);
  unitB.y = 360; unitB.lane = 1; unitB.yOff = 0;
  // 虚拟game环境（完整结构，复用主游戏updateUnits）
  duelGame = {
    units: [unitA, unitB],
    towers: [], barracks: [], projectiles: [],
    myBuffs: {}, enemyBuffs: {},
    gold: 9999, time: 0, _isDuel: true,
    started: true, prepTime: 0, gameOver: false
  };
  duelAnim = {
    typeA, typeB, level: lv,
    a: unitA, b: unitB,
    game: duelGame,
    time: 0, done: false, winner: null,
    logs: [`战斗开始！${defA.name}(Lv${lv}) vs ${defB.name}(Lv${lv})，双方从两端入场！`],
    aAttackAnim: 0, bAttackAnim: 0
  };
  duelLogScroll = 0;
  duelLogAutoScroll = true;
  globalCombatLog = [];
}

// 多vs多模拟：双方各最多5个单位，y坐标错开
function startDuelMulti(teamA, teamB, lv) {
  lv = lv || 6;
  const units = [];
  const centerY = 360;
  const spacing = 55; // 单位间距
  // 我方单位从左侧入场，y坐标错开
  teamA.forEach((type, i) => {
    const y = centerY + (i - (teamA.length-1)/2) * spacing;
    const u = createDuelUnit(type, 'my', lv, 100);
    u.y = y; u.lane = 1; u.yOff = 0;
    units.push(u);
  });
  // 敌方单位从右侧入场，y坐标错开
  teamB.forEach((type, i) => {
    const y = centerY + (i - (teamB.length-1)/2) * spacing;
    const u = createDuelUnit(type, 'enemy', lv, 740);
    u.y = y; u.lane = 1; u.yOff = 0;
    units.push(u);
  });
  // 虚拟game环境
  duelGame = {
    units: units,
    towers: [], barracks: [], projectiles: [],
    myBuffs: {}, enemyBuffs: {},
    gold: 9999, time: 0, _isDuel: true,
    started: true, prepTime: 0, gameOver: false
  };
  const namesA = teamA.map(t => UNIT_TYPES[t].name).join('+');
  const namesB = teamB.map(t => UNIT_TYPES[t].name).join('+');
  duelAnim = {
    typeA: teamA[0], typeB: teamB[0], level: lv,
    a: units[0], b: units[teamA.length], // 兼容旧代码
    teamA: teamA, teamB: teamB, isMulti: true,
    game: duelGame,
    time: 0, done: false, winner: null,
    logs: [`战斗开始！[${namesA}](Lv${lv}) vs [${namesB}](Lv${lv})，双方从两端入场！`],
    aAttackAnim: 0, bAttackAnim: 0
  };
  duelLogScroll = 0;
  duelLogAutoScroll = true;
  globalCombatLog = [];
}

function updateDuel(dt) {
  if (!duelAnim || duelAnim.done) return;
  const d = duelAnim;
  const a = d.a, b = d.b;
  d.time += dt;
  d.game.time = d.time;

  // 同步全局战斗日志到1v1日志
  if (globalCombatLog.length > 0) {
    globalCombatLog.forEach(entry => d.logs.push({time: d.time.toFixed(1), msg: entry.msg, side: entry.side}));
    globalCombatLog = [];
  }

  // 攻击动画衰减
  d.aAttackAnim = Math.max(0, d.aAttackAnim - dt*3);
  d.bAttackAnim = Math.max(0, d.bAttackAnim - dt*3);

  // ===== 核心：复用主游戏的单位更新逻辑（移动/攻击/技能/召唤物/dot全部一致）=====
  // v14.48：doAttack 内部大量技能（溅射/群伤/连锁闪电/法师治疗/大招范围伤害）读的是全局 game，
  // 而决斗用的是 duelGame —— 不切换的话这些技能在面板里会去扫一局空战场，永远不触发。
  const _realGame = game;
  game = d.game;
  try { updateUnits(d.game, dt); } finally { game = _realGame; }

  // 胜负判定
  if (d.isMulti) {
    // 多vs多：一方全灭或超时
    const myAlive = d.game.units.filter(u => u.side==='my' && u.hp>0).length;
    const enemyAlive = d.game.units.filter(u => u.side==='enemy' && u.hp>0).length;
    if (myAlive===0 || enemyAlive===0 || d.time > 180) {
      d.done = true;
      if (myAlive>0 && enemyAlive===0) d.winner = '我方';
      else if (enemyAlive>0 && myAlive===0) d.winner = '敌方';
      else d.winner = myAlive>enemyAlive ? '我方' : (enemyAlive>myAlive ? '敌方' : '平局');
      d.logs.push(`战斗结束！胜者：${d.winner}，用时${d.time.toFixed(1)}秒`);
      duelLogAutoScroll = false;
      duelLogScroll = 0;
    }
  } else {
    // 1v1
    if (a.hp <= 0 || b.hp <= 0 || d.time > 120) {
      d.done = true;
      d.winner = a.hp <= 0 && b.hp <= 0 ? '平局' : a.hp > b.hp ? UNIT_TYPES[d.typeA].name : UNIT_TYPES[d.typeB].name;
      d.logs.push(`战斗结束！胜者：${d.winner}，用时${d.time.toFixed(1)}秒`);
      duelLogAutoScroll = false;
      duelLogScroll = 0;
    }
  }
}

const CODEX = [
  {cat:'近战', types:['melee','barbarian','paladin','fighter'],
   names:['刀盾手','斧头野蛮人','圣骑士','格斗家'],
   skills:[
     '【无大招】\n被动1【减伤】：常驻buff，受到伤害降低10%\n被动2【双击】：被动，攻击时15%概率攻击2次',
     '【大招·旋风斩】主动CD60s占用1次攻击，每秒造成攻击力120%的范围伤害，持续3秒\n被动1【群攻】：常驻，攻击时同时打击2个目标\n被动2【斩杀】：被动，目标血量<5%时直接斩杀\n被动3【招架】：30%概率招架弓手类攻击\n被动4【狂战】：每斩杀1个目标回10%血+攻击力永久+10%',
     '【大招·圣光普照】主动CD60s占用1次攻击，恢复自身100%生命\n被动1【圣光回血】：被动，血量<30%时触发CD15s，回复25%最大生命\n被动2【防御光环】：常驻buff，减伤30%\n被动3【重击】：攻击时10%概率昏迷目标1秒',
     '【大招·一闪】被动CD25s，躲闪后无敌2秒，对周围120范围造成100%伤害\n被动1【闪避】：常驻buff，15%概率闪避攻击\n被动2【瞬影步】：主动CD5s占用1次攻击，200范围内冲锋到敌人面前'
   ],
   desc:[
     '重甲 | 血300 攻10 攻速1.0 射程40 移速60 | 造价60\n普通攻击→重甲',
     '重甲 | 血320 攻18 攻速0.9 射程40 移速60 | 造价90\n普通攻击→重甲 | 早期强势',
     '重甲 | 血220 攻12 攻速1.0 射程40 移速60 | 造价90\n普通攻击→重甲 | 中期强势',
     '中甲 | 血250 攻20 攻速1.3 射程40 移速80 | 造价90\n普通攻击→中甲 | 后期强势'
   ]},
  {cat:'弓手', types:['archer','musketeer','ranger','crossbow'],
   names:['弓手','火枪手','游侠','破甲弩手'],
   skills:[
     '【无大招】\n被动1【毒箭】：debuff，攻击时20%概率附加持续毒伤3秒\n被动2【后跳】：被动，敌人近身时向后跳200并定身近身目标',
     '【大招·穿透射击】主动CD35s占用1次攻击，直线400内最多攻击5个单位\n被动1【即死】：debuff，攻击时8%概率直接秒杀目标\n被动2【霰弹】：被动，攻击时25%概率对目标周围造成范围伤害',
     '【大招·箭雨】主动CD40s占用1次攻击，150范围造成伤害\n被动1【毒箭】：debuff，攻击时25%概率附加毒伤+5%毒伤加成3秒\n被动2【长弓精通】：常驻buff，射程+15%',
     '【大招·连发】主动CD15s占用1次攻击，连续攻击5次，每次20%概率触发连击\n被动1【连锁连击】：被动，攻击时20%概率连击，最多连锁5次\n被动2【专注射击】：同一目标每次攻击攻速+6%最高300%，换目标清零\n被动3【护甲撕裂】：每次攻击降低目标0.5护甲，持续5秒可叠加50层(下限-25)'
   ],
   desc:[
     '轻甲 | 血120 攻7 攻速0.9 射程140 移速70 | 造价80\n穿刺攻击→轻甲',
     '中甲 | 血60 攻10 攻速0.9 射程150 移速70 | 造价120\n穿刺攻击→中甲 | 中期强势',
     '轻甲 | 血60 攻11 攻速1.0 射程220×1.15=253 移速70 | 造价120\n穿刺攻击→轻甲 | 早期强势',
     '轻甲 | 血60 攻10 攻速1.1 射程145 移速70 | 造价120\n穿刺攻击→轻甲 | 后期强势'
   ]},
  {cat:'法师', types:['mage','ice','arcane','fire'],
   names:['法师','冰巫师','奥战法','暗火法'],
   skills:[
     '【无大招】\n被动1【治疗术】：buff，攻击时100%概率给附近血量最低友方回3%最大生命',
     '【大招·暴风雪】主动CD60s占用1次攻击，以目标为中心180范围造成80伤害(随等级提升)，主目标冰冻3秒不可动不可攻击，范围内目标减速30%持续5秒+易伤debuff\n被动1【冰霜护盾】：主动CD3s占用1次攻击，给1个友方加护盾减伤15%，近战攻击者打护盾单位移速降20%攻速降20%\n被动2【易伤】：debuff，攻击时33%概率使目标攻速降20%持续5秒',
     '【大招·奥术闪现】主动CD60s占用1次攻击，濒死时无敌1秒传送回基地并回20%生命\n被动1【变羊】：debuff，攻击时10%概率使目标变羊不可攻击3秒四处游走\n被动2【群体护盾】：主动CD15s占用1次攻击，周围5个友方获得血上限40%的护盾\n被动3【召唤傀儡】：召唤CD15秒\n  召唤物：奥术傀儡(近战/重甲)\n  初始生命180/初始攻击12\n  减伤50%\n  成长：随法师等级每级+15%血和攻击(指数)\n  碰撞体积0可自由穿行',
     '【大招·暗炎爆发】主动CD20s占用1次攻击，对目标造成500%伤害\n被动1【灼烧】：debuff，攻击时100%触发灼烧dot，连续攻击同一目标dot叠加，持续3秒\n被动2【召唤骷髅】：召唤CD5秒\n  召唤物：小骷髅(近战)\n  初始生命50/初始攻击4\n  成长：随法师等级每级+15%血和攻击(指数)\n  碰撞体积0可自由穿行'
   ],
   desc:[
     '无甲 | 血120 攻16 攻速0.7 射程135 移速65 | 造价90\n魔法攻击→无甲',
     '无甲 | 血80 攻10 攻速0.6 射程135 移速65 | 造价135\n魔法攻击→无甲 | 中期强势',
     '中甲 | 血55 攻18 攻速0.6 射程135 移速65 | 造价135\n魔法攻击→中甲 | 早期强势',
     '无甲 | 血55 攻15 攻速0.6 射程135 移速65 | 造价135\n魔法攻击→无甲 | 后期强势'
   ]},
  {cat:'攻城', types:['cannon','siege','rocket','tesla'],
   names:['攻城车','攻城炮','火箭炮','特斯拉'],
   skills:[
     '【无大招】\n被动1【溅射】：常驻，攻击时40范围溅射伤害\n被动2【击退】：被动，攻击时10%概率击退主要目标',
     '【大招·重力冲击】主动CD40s，下2次攻击造成200%伤害并击飞目标，受击单位丢失目标重新锁定\n被动1【攻城专长】：常驻buff，对塔/基地造成3倍伤害\n被动2【溅射】：常驻，攻击时50范围溅射',
     '【大招·火箭突袭】被动CD=3倍攻击间隔(约10s)不占攻击CD，发射1枚火箭全屏随机打击1个目标造成120%伤害\n被动1【大范围溅射】：常驻，攻击时150范围溅射60%伤害\n被动2【燃烧弹头】：被动，攻击时25%概率触发50范围额外溅射50%伤害',
     '【大招·过载电击】主动CD40s，下3次攻击必然使目标昏迷2秒并丢失攻击目标\n被动1【连锁闪电】：被动，攻击时连锁8个目标，每单位15%概率昏迷1秒\n被动2【电磁力场】：常驻buff，身边50范围每秒造成20点伤害'
   ],
   desc:[
     '城甲 | 血350 攻22 攻速0.35 射程170 移速50 | 造价220\n攻城攻击→城甲',
     '城甲 | 血252 攻25 攻速0.35 射程170 移速50 | 造价494\n攻城攻击→城甲 | 早期强势',
     '城甲 | 血180 攻25 攻速0.3 射程220 移速50 | 造价494\n攻城攻击→城甲 | 中期强势',
     '城甲 | 血180 攻25 攻速0.3 射程190 移速50 | 造价494\n攻城攻击→城甲 | 后期强势'
   ]}
];

function showCodex() {
  codexOpen = true;
  codexSel = 0;
  render();
}

// 统一计算图鉴/1v1选兵按钮位置，绘制和点击共用，确保严格一致
function getCodexButtonRect(idx) {
  const lx = 30;
  const isDuel = duelMode;
  let by = isDuel ? 30 : 70;
  const titleH = isDuel ? 24 : 26;
  const bw = isDuel ? 110 : 110, bh = isDuel ? 56 : 60;
  const hGap = isDuel ? 14 : 16, vGap = isDuel ? 10 : 12;
  const catGap = isDuel ? 12 : 12;
  let n = 0;
  for (const cat of CODEX) {
    by += titleH;
    for (let i=0; i<cat.names.length; i++) {
      if (n === idx) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        return { x: lx + col*(bw+hGap), y: by + row*(bh+vGap), w: bw, h: bh, cat: cat, type: cat.types[i], name: cat.names[i] };
      }
      n++;
    }
    by += 2*(bh+vGap) + catGap;
  }
  return null;
}

function drawCodex() {
  if (!codexOpen) return;
  const T = THEMES[currentTheme];
  ctx.fillStyle = T.panel;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  if (duelMode) {
    // 右上角关闭按钮（放大方便点击）
    ctx.fillStyle = '#e94560';
    ctx.fillRect(1120, 10, 70, 45);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('✕', 1155, 40);
    ctx.textAlign = 'start';
    ctx.fillStyle = '#FFD700'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign='center';
    const duelTitle = duelPick===10 ? `多vs多 - 选择我方阵容 (${duelTeamA.length}/${MAX_DUEL_TEAM})` :
                      duelPick===11 ? `多vs多 - 选择敌方阵容 (${duelTeamB.length}/${MAX_DUEL_TEAM})` :
                      duelPick===12 ? '多vs多对战' :
                      duelPick===0 ? '选择第一个兵种' : duelPick===1 ? '选择第二个兵种' : '1v1对战';
    ctx.fillText(duelTitle, 420, 35);
    ctx.textAlign='start';
    // 多vs多选兵界面：显示已选阵容（最底部，不遮挡兵种按钮）
    if (duelPick === 10 || duelPick === 11) {
      const team = duelPick === 10 ? duelTeamA : duelTeamB;
      const teamColor = duelPick === 10 ? '#4FC3F7' : '#EF5350';
      // 阵容显示框（最底部y=645，高度60，不遮挡攻城类按钮）
      ctx.fillStyle = '#1a1a2e'; ctx.fillRect(30, 645, 720, 60);
      ctx.strokeStyle = teamColor; ctx.lineWidth = 2; ctx.strokeRect(30, 645, 720, 60);
      ctx.fillStyle = teamColor; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(duelPick === 10 ? '我方阵容：' : '敌方阵容：', 45, 668);
      team.forEach((t, i) => {
        ctx.fillStyle = '#fff'; ctx.font = '13px sans-serif';
        ctx.fillText(`${i+1}.${UNIT_TYPES[t].name}`, 45 + (i%3)*230, 690 + Math.floor(i/3)*18);
      });
      if (team.length === 0) {
        ctx.fillStyle = '#888'; ctx.font = '13px sans-serif';
        ctx.fillText('点击上方兵种加入阵容，最多5个', 45, 690);
      }
      ctx.lineWidth = 1;
      // 清空按钮
      ctx.fillStyle = '#666'; ctx.fillRect(780, 650, 150, 50);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('清空阵容', 855, 682);
      // 完成按钮
      ctx.fillStyle = team.length > 0 ? '#4CAF50' : '#444';
      ctx.fillRect(950, 650, 220, 50);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 17px sans-serif';
      ctx.fillText(duelPick === 10 ? '完成选择 →' : '开始对战 →', 1060, 682);
      ctx.textAlign = 'start';
    }
    // 1v1等级选择（选完第二个兵种后显示）
    if (duelPick===2 && !duelAnim) {
      ctx.fillStyle='#3a3a5a'; ctx.fillRect(300, 80, 600, 400);
      ctx.strokeStyle='#888'; ctx.strokeRect(300, 80, 600, 400);
      ctx.fillStyle='#fff'; ctx.font='bold 24px sans-serif'; ctx.textAlign='center';
      ctx.fillText(`选择等级: ${duelLv}级`, 600, 140);
      ctx.font='14px sans-serif';
      ctx.fillText(`我方：${UNIT_TYPES[duelA].name}`, 600, 175);
      ctx.fillText(`敌方：${UNIT_TYPES[duelB].name}`, 600, 200);
      for (let i=1; i<=10; i++) {
        const bx = 340 + (i-1)*56;
        ctx.fillStyle = i===duelLv ? '#4CAF50' : '#666';
        ctx.fillRect(bx, 240, 48, 40);
        ctx.fillStyle='#fff'; ctx.font='bold 16px sans-serif';
        ctx.fillText(i, bx+24, 265);
      }
      ctx.fillStyle='#FF9800'; ctx.fillRect(450, 330, 300, 50);
      ctx.fillStyle='#fff'; ctx.font='bold 20px sans-serif';
      ctx.fillText('开始对战', 600, 362);
      ctx.textAlign='start';
    }
    // 多vs多等级选择
    if (duelPick===12 && !duelAnim) {
      ctx.fillStyle='#3a3a5a'; ctx.fillRect(60, 80, 680, 450);
      ctx.strokeStyle='#888'; ctx.strokeRect(60, 80, 680, 450);
      ctx.fillStyle='#fff'; ctx.font='bold 24px sans-serif'; ctx.textAlign='center';
      ctx.fillText(`选择等级: ${duelLv}级`, 600, 150);
      ctx.font='14px sans-serif';
      ctx.fillText(`我方：${duelTeamA.map(t=>UNIT_TYPES[t].name).join('+')}`, 600, 185);
      ctx.fillText(`敌方：${duelTeamB.map(t=>UNIT_TYPES[t].name).join('+')}`, 600, 210);
      for (let i=1; i<=10; i++) {
        const bx = 200 + (i-1)*80;
        ctx.fillStyle = i===duelLv ? '#4CAF50' : '#666';
        ctx.fillRect(bx, 250, 60, 40);
        ctx.fillStyle='#fff'; ctx.font='bold 16px sans-serif';
        ctx.fillText(i, bx+30, 275);
      }
      ctx.fillStyle='#FF9800'; ctx.fillRect(450, 350, 300, 50);
      ctx.fillStyle='#fff'; ctx.font='bold 20px sans-serif';
      ctx.fillText('开始对战', 600, 382);
      ctx.textAlign='start';
    }
    if (duelAnim && (duelPick===2 || duelPick===12)) {
      const d = duelAnim;
      const isMulti = d.isMulti;
      // 战场背景（左边3/4全屏）
      ctx.fillStyle='#3a3a5a'; ctx.fillRect(0, 0, 820, 720);
      ctx.strokeStyle='#888'; ctx.strokeRect(0, 0, 820, 720);
      // 多vs多：渲染所有单位
      if (isMulti) {
        const flipTypes = ['mage','ice','arcane','fire','musketeer','melee','barbarian','archer','cannon','siege','rocket','tesla'];
        d.game.units.forEach(u => {
          if (u.hp<=0) return;
          const ux = u.x;
          const uy = u.y;
          const sKey = typeToSprite[u.type];
          const img = sKey ? spriteImgs[sKey] : null;
          const isMy = u.side==='my';
          if (img && img.complete && img.naturalWidth > 0 && img._ready!==false) {
            ctx.save();
            ctx.translate(ux, uy);
            if (isMy) {
              if (flipTypes.includes(u.type)) ctx.scale(-2.5, 2.5);
              else ctx.scale(2.5, 2.5);
            } else {
              if (flipTypes.includes(u.type)) ctx.scale(2.5, 2.5);
              else ctx.scale(-2.5, 2.5);
            }
            ctx.drawImage(img, -15, -25, 30, 40);
            ctx.restore();
          } else {
            ctx.fillStyle = isMy ? '#4FC3F7' : '#EF5350';
            ctx.beginPath(); ctx.arc(ux, uy-10, 8, 0, Math.PI*2); ctx.fill();
            ctx.fillRect(ux-8, uy-2, 16, 25);
          }
          // 名字
          ctx.fillStyle='#fff'; ctx.font='12px sans-serif'; ctx.textAlign='center';
          ctx.fillText(UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位'), ux, uy-40);
          // 血条
          ctx.fillStyle='#333'; ctx.fillRect(ux-40, uy-35, 80, 10);
          ctx.fillStyle = isMy ? '#4CAF50' : '#F44336';
          ctx.fillRect(ux-40, uy-35, 80*Math.max(0,u.hp/u.maxHp), 10);
          ctx.fillStyle='#fff'; ctx.font='9px sans-serif';
          ctx.fillText(`${Math.max(0,Math.round(u.hp))}/${u.maxHp}`, ux, uy-27);
        });
        // 召唤物也渲染
        d.game.units.forEach(u => {
          if (u.hp<=0 || (u.type!=='golem' && u.type!=='skeleton')) return;
          const isMy = u.side==='my';
          ctx.fillStyle = u.type==='golem' ? '#B388FF' : '#BDBDBD';
          ctx.beginPath(); ctx.arc(u.x, u.y-5, 6, 0, Math.PI*2); ctx.fill();
          ctx.fillStyle='#fff'; ctx.font='10px sans-serif'; ctx.textAlign='center';
          ctx.fillText(u.type==='golem'?'傀儡':'骷髅', u.x, u.y+12);
        });
        ctx.textAlign='start';
      } else {
      // A单位（左）- 真实x坐标
      const ax = d.a.x + d.aAttackAnim*15;
      const aSKey = typeToSprite[d.typeA];
      const aImg = aSKey ? spriteImgs[aSKey] : null;
      // 需要镜像翻转的兵种（原图朝左，A方朝右需要翻转）
      const flipTypes = ['mage','ice','arcane','fire','musketeer','melee','barbarian','archer','cannon','siege','rocket','tesla'];
      if (aImg && aImg.complete && aImg.naturalWidth > 0 && aImg._ready!==false) {
        ctx.save();
        ctx.translate(ax, 360);
        // A方朝右，原图朝左的兵种需要翻转
        if (flipTypes.includes(d.typeA)) ctx.scale(-2.5, 2.5);
        else ctx.scale(2.5, 2.5);
        ctx.drawImage(aImg, -15, -25, 30, 40);
        ctx.restore();
      } else {
        ctx.fillStyle='#4FC3F7';
        ctx.beginPath(); ctx.arc(ax, 325, 8, 0, Math.PI*2); ctx.fill();
        ctx.fillRect(ax-8, 333, 16, 25);
      }
      ctx.fillStyle='#fff'; ctx.font='12px sans-serif'; ctx.textAlign='center';
      ctx.fillText(UNIT_TYPES[d.typeA].name, ax, 265);
      // A血条跟随单位（上方）
      ctx.fillStyle='#333'; ctx.fillRect(ax-50, 270, 100, 12);
      ctx.fillStyle='#4CAF50'; ctx.fillRect(ax-50, 270, 100*Math.max(0,d.a.hp/d.a.maxHp), 12);
      ctx.fillStyle='#fff'; ctx.font='10px sans-serif';
      ctx.fillText(`${Math.max(0,Math.round(d.a.hp))}/${d.a.maxHp}`, ax, 280);
      // A方召唤物（傀儡/骷髅）- 从duelGame.units读取
      d.game.units.forEach(u => {
        if (u.side !== 'my' || u.hp <= 0) return;
        if (u.type !== 'golem' && u.type !== 'skeleton') return;
        const gx = u.x;
        const gKey = typeToSprite[u.type] || u.type;
        const gImg = spriteImgs[gKey];
        if (gImg && gImg.complete && gImg.naturalWidth > 0) {
          ctx.save(); ctx.translate(gx, 360); ctx.scale(-2, 2); ctx.drawImage(gImg, -12, -20, 24, 32); ctx.restore();
        } else {
          ctx.fillStyle = u.type==='golem'?'#8B4513':'#EEE'; ctx.beginPath(); ctx.arc(gx, 340, 10, 0, Math.PI*2); ctx.fill(); ctx.fillRect(gx-10, 348, 20, 20);
        }
        const gName = u.type==='golem'?'傀儡':'骷髅';
        ctx.fillStyle='#4CAF50'; ctx.font='10px sans-serif'; ctx.textAlign='center';
        ctx.fillText(gName, gx, 310);
        ctx.fillStyle='#333'; ctx.fillRect(gx-25, 315, 50, 6);
        ctx.fillStyle='#4CAF50'; ctx.fillRect(gx-25, 315, 50*Math.max(0,u.hp/u.maxHp), 6);
      });
      // B单位（右）- 真实x坐标
      const bx = d.b.x - d.bAttackAnim*15;
      const bSKey = typeToSprite[d.typeB];
      const bImg = bSKey ? spriteImgs[bSKey] : null;
      if (bImg && bImg.complete && bImg.naturalWidth > 0 && bImg._ready!==false) {
        ctx.save();
        ctx.translate(bx, 360);
        // B方朝左，原图朝左的兵种不需要翻转，原图朝右的需要翻转
        if (flipTypes.includes(d.typeB)) ctx.scale(2.5, 2.5);
        else ctx.scale(-2.5, 2.5);
        ctx.drawImage(bImg, -15, -25, 30, 40);
        ctx.restore();
      } else {
        ctx.fillStyle='#EF5350';
        ctx.beginPath(); ctx.arc(bx, 325, 8, 0, Math.PI*2); ctx.fill();
        ctx.fillRect(bx-8, 333, 16, 25);
      }
      ctx.fillStyle='#fff'; ctx.font='12px sans-serif';
      ctx.fillText(UNIT_TYPES[d.typeB].name, bx, 440);
      // B血条跟随单位（下方）
      ctx.fillStyle='#333'; ctx.fillRect(bx-50, 420, 100, 12);
      ctx.fillStyle='#F44336'; ctx.fillRect(bx-50, 420, 100*Math.max(0,d.b.hp/d.b.maxHp), 12);
      ctx.fillStyle='#fff'; ctx.font='10px sans-serif';
      ctx.fillText(`${Math.max(0,Math.round(d.b.hp))}/${d.b.maxHp}`, bx, 430);
      // B方召唤物（傀儡/骷髅）- 从duelGame.units读取
      d.game.units.forEach(u => {
        if (u.side !== 'enemy' || u.hp <= 0) return;
        if (u.type !== 'golem' && u.type !== 'skeleton') return;
        const gx = u.x;
        const gKey = typeToSprite[u.type] || u.type;
        const gImg = spriteImgs[gKey];
        if (gImg && gImg.complete && gImg.naturalWidth > 0) {
          ctx.save(); ctx.translate(gx, 360); ctx.scale(2, 2); ctx.drawImage(gImg, -12, -20, 24, 32); ctx.restore();
        } else {
          ctx.fillStyle = u.type==='golem'?'#8B4513':'#EEE'; ctx.beginPath(); ctx.arc(gx, 340, 10, 0, Math.PI*2); ctx.fill(); ctx.fillRect(gx-10, 348, 20, 20);
        }
        const gName = u.type==='golem'?'傀儡':'骷髅';
        ctx.fillStyle='#F44336'; ctx.font='10px sans-serif'; ctx.textAlign='center';
        ctx.fillText(gName, gx, 460);
        ctx.fillStyle='#333'; ctx.fillRect(gx-25, 450, 50, 6);
        ctx.fillStyle='#F44336'; ctx.fillRect(gx-25, 450, 50*Math.max(0,u.hp/u.maxHp), 6);
      });
      // 攻击特效：用真实坐标
      if (d.aAttackAnim > 0.3) {
        const prog = 1 - d.aAttackAnim;
        const px = ax + (bx - ax) * prog;
        const py = 360;
        if (UNIT_TYPES[d.typeA].atkType === 'melee') {
          ctx.strokeStyle = '#FFD700'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(bx-10, py, 25, -Math.PI/4, Math.PI/4); ctx.stroke();
        } else if (UNIT_TYPES[d.typeA].atkType === 'pierce') {
          ctx.strokeStyle = '#FF6B6B'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(px-10, py); ctx.lineTo(px+10, py); ctx.stroke();
        } else if (UNIT_TYPES[d.typeA].atkType === 'magic') {
          ctx.fillStyle = '#FF00FF'; ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI*2); ctx.fill();
          ctx.fillStyle = 'rgba(255,0,255,0.3)'; ctx.beginPath(); ctx.arc(px, py, 12, 0, Math.PI*2); ctx.fill();
        } else if (UNIT_TYPES[d.typeA].atkType === 'siege') {
          const arch = Math.sin(prog*Math.PI)*30;
          ctx.fillStyle = '#8B4513'; ctx.beginPath(); ctx.arc(px, py-arch, 8, 0, Math.PI*2); ctx.fill();
        }
      }
      if (d.bAttackAnim > 0.3) {
        const prog = 1 - d.bAttackAnim;
        const px = bx + (ax - bx) * prog;
        const py = 360;
        if (UNIT_TYPES[d.typeB].atkType === 'melee') {
          ctx.strokeStyle = '#FFD700'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(ax+10, py, 25, Math.PI*3/4, Math.PI*5/4); ctx.stroke();
        } else if (UNIT_TYPES[d.typeB].atkType === 'pierce') {
          ctx.strokeStyle = '#FF6B6B'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(px+10, py); ctx.lineTo(px-10, py); ctx.stroke();
        } else if (UNIT_TYPES[d.typeB].atkType === 'magic') {
          ctx.fillStyle = '#00BFFF'; ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI*2); ctx.fill();
          ctx.fillStyle = 'rgba(0,191,255,0.3)'; ctx.beginPath(); ctx.arc(px, py, 12, 0, Math.PI*2); ctx.fill();
        } else if (UNIT_TYPES[d.typeB].atkType === 'siege') {
          const arch = Math.sin(prog*Math.PI)*30;
          ctx.fillStyle = '#8B4513'; ctx.beginPath(); ctx.arc(px, py-arch, 8, 0, Math.PI*2); ctx.fill();
        }
      }
      } // end else (1v1渲染)
      // 结果弹窗（底部，1v1和多vs多共用）
      if (d.done) {
        ctx.fillStyle='rgba(0,0,0,0.85)'; ctx.fillRect(120, 600, 600, 100);
        ctx.strokeStyle='#FFD700'; ctx.strokeRect(120, 600, 600, 100);
        ctx.fillStyle='#FFD700'; ctx.font='bold 20px sans-serif'; ctx.textAlign='center';
        ctx.fillText(`胜者: ${d.winner}  |  用时: ${d.time.toFixed(1)}秒`, 420, 630);
        ctx.fillStyle='#4CAF50'; ctx.fillRect(200, 645, 180, 40);
        ctx.fillStyle='#fff'; ctx.font='bold 16px sans-serif';
        ctx.fillText('再模拟一场', 290, 670);
        ctx.fillStyle='#FF9800'; ctx.fillRect(460, 645, 180, 40);
        ctx.fillStyle='#fff'; ctx.font='bold 16px sans-serif';
        ctx.fillText('重选兵种', 550, 670);
        ctx.textAlign='start';
      }
      // 日志面板（右边1/4全屏，1v1和多vs多共用）
      const logX = 820, logY = 0, logW = 380, logH = 720;
      ctx.fillStyle='rgba(0,0,0,0.85)'; ctx.fillRect(logX, logY, logW, logH);
      ctx.strokeStyle='#888'; ctx.strokeRect(logX, logY, logW, logH);
      ctx.fillStyle='#FFD700'; ctx.font='bold 14px sans-serif';
      ctx.fillText('⚔️ 战斗日志', logX+10, logY+22);
      const allLines = [];
      d.logs.forEach(log => {
        const logObj = typeof log === 'string' ? {time:'', msg:log, side:'neutral'} : log;
        let s = logObj.time ? `[${logObj.time}s] ${logObj.msg}` : logObj.msg;
        while (s.length > 32) { allLines.push({text:s.slice(0,32), side:logObj.side}); s = s.slice(32); }
        allLines.push({text:s, side:logObj.side});
      });
      const lineH = 15;
      const contentH = allLines.length * lineH;
      const visibleTop = logY + 30;
      const visibleH = logH - 50;
      if (duelLogAutoScroll) duelLogScroll = Math.max(0, contentH - visibleH);
      // 限制滚动范围，确保首行和末行都能看到
      duelLogScroll = Math.max(0, Math.min(duelLogScroll, Math.max(0, contentH - visibleH)));
      ctx.save();
      ctx.beginPath();
      ctx.rect(logX+5, visibleTop, logW-10, visibleH);
      ctx.clip();
      allLines.forEach((line, i) => {
        const ly = visibleTop + i*lineH - duelLogScroll;
        if (ly < visibleTop - lineH || ly > visibleTop + visibleH + lineH) return;
        // 按side区分颜色：我方蓝色，敌方红色，中立黄色
        if (line.side === 'my') ctx.fillStyle = '#4FC3F7';
        else if (line.side === 'enemy') ctx.fillStyle = '#EF5350';
        else if (line.text.includes('⭐') || line.text.includes('大招') || line.text.includes('释放')) ctx.fillStyle = '#FFD700';
        else ctx.fillStyle = '#CCC';
        ctx.font='12px monospace';
        ctx.fillText(line.text, logX+8, ly);
      });
      ctx.restore();
      if (contentH > visibleH) {
        const barH = Math.max(20, visibleH * visibleH / contentH);
        const barY = visibleTop + (duelLogScroll / contentH) * (visibleH - barH);
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(logX+logW-8, barY, 4, barH);
      }
      ctx.fillStyle='#666'; ctx.font='10px sans-serif';
      ctx.fillText('滚轮滚动查看历史', logX+10, logY+logH-10);
    }
    // 画兵种列表（对战中不画）—— 用统一函数getCodexButtonRect，确保与点击坐标严格一致
    if (duelPick === 2) return;
    let btnIdx2 = 0;
    for (const cat of CODEX) {
      const firstRect = getCodexButtonRect(btnIdx2);
      if (firstRect) {
        ctx.fillStyle = '#9b59b6'; ctx.font = 'bold 20px sans-serif';
        ctx.fillText(cat.cat, firstRect.x, firstRect.y - 8);
      }
      for (let i=0; i<cat.names.length; i++) {
        const rect = getCodexButtonRect(btnIdx2);
        ctx.fillStyle = '#3a3a5a';
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        ctx.fillStyle = '#ddd'; ctx.font='bold 16px sans-serif';
        ctx.fillText(cat.names[i], rect.x+8, rect.y + rect.h*0.62);
        btnIdx2++;
      }
    }
    return;
  }
  // 标题
  ctx.fillStyle = '#FFD700'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('📖 兵种图鉴', 600, 35);
  ctx.textAlign = 'start';
  // 右上角关闭按钮（放大）
  ctx.fillStyle = '#e94560';
  ctx.fillRect(1100, 10, 80, 45);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('✕', 1140, 40);
  ctx.textAlign = 'start';
  // 1v1对战按钮（放大）
  ctx.fillStyle = '#e67e22';
  ctx.fillRect(950, 10, 140, 45);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif';
  ctx.fillText(duelMode ? '返回图鉴' : '⚔️ 1v1对战', 960, 38);

  // 左半区：4类纵向排列，每类2x2网格按钮（用统一函数计算位置，确保与点击严格一致）
  let btnIdx = 0;
  for (const cat of CODEX) {
    // 分类标题
    const firstRect = getCodexButtonRect(btnIdx);
    if (firstRect) {
      ctx.fillStyle = '#9b59b6'; ctx.font = 'bold 20px sans-serif';
      ctx.fillText(cat.cat, firstRect.x, firstRect.y - 8);
    }
    for (let i=0; i<cat.names.length; i++) {
      const rect = getCodexButtonRect(btnIdx);
      if (codexSel === btnIdx) {
        ctx.fillStyle = '#FFD700';
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        ctx.fillStyle = '#000';
      } else {
        ctx.fillStyle = '#3a3a5a';
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        ctx.fillStyle = '#ddd';
      }
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(cat.names[i], rect.x+8, rect.y + rect.h*0.62);
      btnIdx++;
    }
  }

  // 右半区：详情（1v1模式不显示）
  if (!duelMode) {
  let ci = 0;
  let selCat=null, selName=null, selDesc=null, selType=null;
  for (const cat of CODEX) {
    for (let i=0; i<cat.names.length; i++) {
      if (codexSel === ci) { selCat=cat.cat; selName=cat.names[i]; selDesc=cat.desc[i]; selType=cat.types[i]; }
      ci++;
    }
  }
  if (selName) {
    // 大图（放下方左侧）
    const pKey = typeToPortrait[selType];
    const pImg = pKey ? portraitImgs[pKey] : null;
    const dx = 480, dy = 70, dw = 280, dh = 440;
    ctx.fillStyle = '#0d0d1a';
    ctx.fillRect(dx, dy, dw, dh);
    ctx.strokeStyle = '#444'; ctx.lineWidth = 2;
    ctx.strokeRect(dx, dy, dw, dh);
    if (pImg && pImg.complete && pImg.naturalWidth > 0) {
      ctx.drawImage(pImg, dx+10, dy+10, dw-20, dh-20);
    } else {
      ctx.fillStyle = '#555'; ctx.font = '16px sans-serif'; ctx.textAlign='center';
      ctx.fillText('立绘待补', dx+dw/2, dy+dh/2);
      ctx.textAlign='start';
    }
    // 文字区（放下方右侧）
    const tx = 790, ty = 80;
    ctx.fillStyle = '#FFD700'; ctx.font = 'bold 26px sans-serif';
    ctx.fillText(selName, tx, ty+10);
    ctx.fillStyle = '#9b59b6'; ctx.font = '15px sans-serif';
    ctx.fillText(`【${selCat}系】`, tx, ty+35);
    ctx.fillStyle = '#aaa'; ctx.font = '14px sans-serif';
    ctx.fillText(selDesc, tx, ty+60);
    // 技能
    const catData = CODEX.find(c => c.types.includes(selType));
    if (catData) {
      const si = catData.types.indexOf(selType);
      ctx.fillStyle = '#4CAF50'; ctx.font = 'bold 16px sans-serif';
      ctx.fillText('技能', tx, ty+95);
      const sk = catData.skills[si] || '';
      const lines = sk.split('\n');
      let sy = ty+118;
      ctx.font = '12px sans-serif';
      for (const l of lines) {
        if (!l.trim()) { sy += 8; continue; }
        ctx.fillStyle = l.startsWith('【') ? '#e94560' : '#ccc';
        ctx.fillText(l.trim(), tx, sy);
        sy += 18;
      }
    }
    // 属性
    const def = UNIT_TYPES[selType];
    if (def) {
      ctx.fillStyle = '#fff'; ctx.font = '14px sans-serif';
      ctx.fillText(`血量: ${def.hp}`, tx, ty+250);
      ctx.fillText(`攻击: ${def.atk}`, tx, ty+272);
      ctx.fillText(`攻速: ${def.atkSpeed}`, tx, ty+294);
      ctx.fillText(`射程: ${def.range}`, tx, ty+316);
      ctx.fillText(`移速: ${def.speed}`, tx, ty+338);
      ctx.fillText(`价格: ${def.cost}`, tx, ty+360);
      ctx.fillText(`攻击类型: ${def.atkType}`, tx, ty+382);
      ctx.fillText(`护甲类型: ${def.armorType}`, tx, ty+404);
      if (def.ult) {
        ctx.fillStyle = '#e94560'; ctx.font = 'bold 14px sans-serif';
        ctx.fillText(`大招: ${def.ult}`, tx, ty+435);
      }
    }
  }
  } // end !duelMode
}

function restartGame() { initGame(); }

