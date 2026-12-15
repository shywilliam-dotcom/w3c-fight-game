// ============ 兵种（魔兽攻防相克） =====// atkType: normal(普通) / pierce(穿刺) / magic(魔法) / siege(攻城)
// armorType: unarmored(无甲小兵) / fort(城甲塔/基地)
// 攻防相克表（魔兽争霸3原版）
// armorType: unarmored(无甲) / light(轻甲) / medium(中甲) / heavy(重甲) / fort(城甲)
// atkType: normal / pierce / magic / siege / chaos(混乱=无视一切)
const ATK_MUL = {
  // v14.4: 补 melee 行——此前 UNIT_TYPES 里近战 atkType='melee'，ATK_MUL 没有该键，
  // 导致所有近战单位相克倍率恒为 1.0（相克表对近战完全失效）。
  // 取值对齐 normal，但城甲保留 1.0（近战是推塔主力，不做攻城惩罚）
  melee:  { unarmored:1.0, light:1.5, medium:1.0, heavy:1.0, fort:1.0 },
  normal: { unarmored:1.0, light:1.5, medium:1.0, heavy:1.0, fort:0.5 },
  pierce: { unarmored:1.5, light:0.75, medium:1.0, heavy:1.0, fort:0.35 },
  magic:  { unarmored:1.25, light:0.75, medium:1.0, heavy:2.0, fort:0.35 },
  siege:  { unarmored:1.5, light:0.5, medium:1.0, heavy:1.0, fort:1.5 },
  chaos:  { unarmored:1.0, light:1.0, medium:1.0, heavy:1.0, fort:1.0 }
};

// 每个兵种：skill1 + skill2（随等级+10%/级），ult（6级大招）
// ult: whirlwind(近战系) / piercing(弓手系) / blizzard(法师系) / barrage(攻城系)
const UNIT_TYPES = {
  melee:    { name:'刀盾手', armor:4, shape:'circle', size:10, hp:700, atk:10, atkSpeed:1.0, range:15, speed:70, cost:95, color:'#4CAF50', atkType:'melee', armorType:'heavy', ult:null,
    skill1:{k:'reflectPierce',v:0.20}, skill2:{k:'reflectMagic',v:10}, skill3:{k:'doubleAttack',v:0.15}, desc:'反射20%穿刺+反射魔法(CD10s)+15%攻击2次' },
  archer:   { name:'弓手', armor:2, shape:'triangle', size:9, hp:240, atk:7, atkSpeed:0.9, range:140, speed:70, cost:80, color:'#FF9800', atkType:'pierce', armorType:'light', ult:null,
    skill1:{k:'poison',v:0.20}, skill2:{k:'backJump',v:200}, desc:'20%毒箭+敌人近身时后跳200并定身目标' },
  mage:     { name:'法师', armor:0, shape:'diamond', size:9, hp:280, atk:16, atkSpeed:0.7, range:135, speed:65, cost:95, color:'#9C27B0', atkType:'magic', armorType:'unarmored', ult:null,
    skill1:{k:'healAlly',v:0.03}, skill2:null, desc:'纯平A+攻击时100%给附近血量最低友方回3%血' },
  cannon:   { name:'攻城车', armor:0, shape:'square', size:11, hp:600, atk:88, atkSpeed:0.35, range:170, speed:50, cost:270, color:'#F44336', atkType:'siege', armorType:'unarmored', ult:null,
    skill1:{k:'splashRange',v:40}, skill2:{k:'knockback',v:0.10}, desc:'溅射+10%概率击退主要目标' },

  // 近战升级（大招=旋风斩）
  barbarian:{ name:'斧头野蛮人', armor:3, shape:'circle', size:13, hp:550, atk:18, atkSpeed:0.9, range:15, speed:70, cost:105, color:'#8B4513', atkType:'melee', armorType:'heavy', ult:'whirlwind',
    skill1:{k:'aoe',v:4}, skill2:{k:'execute',v:0.05}, skill3:{k:'parryArcher',v:0.30}, desc:'击杀后狂暴3秒(攻速+70%、移速+25%、回10%血)+群伤2目标+斩杀5%血+30%招架弓手 | 大招旋风斩:每秒120%攻击范围伤害持续6秒CD60s（早期强）' },
  paladin:  { name:'圣骑士', armor:8, shape:'circle', size:11, hp:500, atk:12, atkSpeed:1.0, range:15, speed:70, cost:100, color:'#FFD700', atkType:'melee', armorType:'heavy', ult:'holyUlt',
    skill1:{k:'holyHeal',v:1}, skill2:null, skill3:{k:'strikeStun',v:0.10}, desc:'低血回血25%CD15s+高护甲+10%攻击晕1秒+死亡给最低血友方回满血 | 大招回血100%CD60s（中期强）' },
  fighter:  { name:'格斗家', armor:1, shape:'circle', size:10, hp:400, atk:20, atkSpeed:1.3, range:15, speed:80, cost:115, color:'#FF6B9D', atkType:'melee', armorType:'medium', ult:'dodgeUlt',
    skill1:{k:'dodge',v:0.15}, skill2:{k:'charge',v:200}, desc:'40%封顶的物理闪避(每级+5%,法术/攻城不可闪)+闪避后贴身反击CD1s+瞬影步冲锋CD5s | 大招躲闪后无敌2秒+周围120范围100%伤害CD25s（后期强）' },

  // 弓手升级（大招=穿透箭）
  musketeer:{ name:'火枪手', armor:3, shape:'triangle', size:9, hp:200, atk:10, atkSpeed:0.9, range:150, speed:70, cost:108, color:'#B8860B', atkType:'pierce', armorType:'medium', ult:'pierceShot',
    skill1:{k:'instantKill',v:0.03}, skill2:{k:'splash',v:0.25}, desc:'3%即死(固定概率,不吃等级)+25%溅射 | 大招穿透射击:直线400内5个单位CD35s（中期强）' },
  ranger:   { name:'游侠', armor:2, shape:'triangle', size:9, hp:220, atk:11, atkSpeed:1.0, range:220, speed:70, cost:130, color:'#228B22', atkType:'pierce', armorType:'light', ult:'arrowRain',
    skill1:{k:'poison',v:0.25}, skill2:{k:'longRange',v:1}, desc:'25%毒箭(最多叠4层)+超远射程 | 大招箭雨：150范围4波×120%伤害，CD40s（初期强）' },
  crossbow: { name:'破甲弩手', armor:2, shape:'triangle', size:9, hp:200, atk:10, atkSpeed:0.5, range:145, speed:70, cost:95, color:'#4682B4', atkType:'pierce', armorType:'light', ult:'rapidFire',
    skill1:{k:'doubleStrike',v:0.20}, skill2:{k:'focusFire',v:0.06}, skill3:{k:'armorReduce',v:0.5}, desc:'20%连锁连击+专注射击+护甲撕裂(每次-0.5护甲最多50层)（后期强）' },

  // 法师升级（大招=暴风雪）
  arcane:   { name:'奥法', armor:2, shape:'diamond', size:9, hp:200, atk:18, atkSpeed:0.6, range:135, speed:65, cost:135, color:'#FF00FF', atkType:'magic', armorType:'medium', ult:'arcaneBlink',
    skill1:{k:'polymorph',v:0.10}, skill2:{k:'shieldWall',v:0.40}, skill3:{k:'summonGolem',v:15}, desc:'10%变羊+群体护盾40%血(CD15s)+召唤傀儡(CD15s)+贴身时魔法/法杖交替攻击 | 大招濒死传送回基地回20%血CD60s（初期强）' },
  ice:      { name:'冰法', armor:0, shape:'diamond', size:10, hp:250, atk:10, atkSpeed:0.6, range:135, speed:65, cost:118, color:'#00BFFF', atkType:'magic', armorType:'unarmored', ult:'blizzardNova',
    skill1:{k:'shieldAlly',v:0.15}, skill2:{k:'vulnerable',v:0.33}, desc:'友方冰霜护盾减伤15%+近战攻击者减速20%攻速降20%+33%概率易伤（中期强）' },
  fire:     { name:'暗火法', armor:0, shape:'diamond', size:9, hp:200, atk:15, atkSpeed:0.6, range:135, speed:65, cost:128, color:'#9C27B0', atkType:'magic', armorType:'unarmored', ult:'fireBlast',
    skill1:{k:'summonSkeleton',v:5}, skill2:{k:'burnStack',v:1}, desc:'每5秒召唤骷髅+dot叠加（后期强）' },

  // 攻城车升级（大招=弹幕）
  rocket:   { name:'火箭炮', armor:0, shape:'square', size:11, hp:350, atk:100, atkSpeed:0.3, range:220, speed:50, cost:250, color:'#DC143C', atkType:'siege', armorType:'unarmored', ult:'rocketBarrage',
    skill1:{k:'splashRange',v:150}, skill2:{k:'splash',v:0.25}, desc:'大范围溅射150+25%概率溅射 | 大招:每3倍攻击间隔发射1枚火箭全屏随机打击1个目标造成120%伤害(不占攻击CD)（中期强）' },
  tesla:    { name:'特斯拉', armor:0, shape:'square', size:11, hp:360, atk:100, atkSpeed:0.3, range:190, speed:50, cost:265, color:'#00FFFF', atkType:'magic', armorType:'unarmored', ult:'stunBlast',
    skill1:{k:'chainLightning',v:8}, skill2:{k:'electricField',v:20}, desc:'连锁闪电8目标每单位15%概率晕1秒+电圈50范围20/s | 大招:下3次攻击必晕2秒并丢失目标CD40s（后期强）' },
  siege:    { name:'攻城炮', armor:3, shape:'square', size:13, hp:400, atk:100, atkSpeed:0.35, range:170, speed:50, cost:285, color:'#8B0000', atkType:'siege', armorType:'heavy', ult:'airSlug',
    skill1:{k:'buildingDamage',v:3}, skill2:{k:'splashRange',v:50}, desc:'对塔3倍+溅射 | 大招:下2次攻击200%伤害+击飞+丢失目标CD40s（早期强）' },
  minion:   { name:'小兵', armor:0, shape:'circle', size:8, hp:150, atk:8, atkSpeed:1.0, range:15, speed:70, cost:20, color:'#AAAAAA', atkType:'normal', armorType:'unarmored', ult:null,
    skill1:null, skill2:null, desc:'基地自动刷新的无技能小兵' }
};

const UPGRADE_PATHS = {
  melee: [{key:'barbarian',name:'斧头野蛮人'},{key:'paladin',name:'圣骑士'},{key:'fighter',name:'格斗家'}],
  archer:[{key:'musketeer',name:'火枪手'},{key:'ranger',name:'游侠'},{key:'crossbow',name:'破甲弩手'}],
  mage:  [{key:'arcane',name:'奥法'},{key:'ice',name:'冰法'},{key:'fire',name:'火法'}],
  cannon:[{key:'rocket',name:'火箭炮'},{key:'tesla',name:'特斯拉'},{key:'siege',name:'攻城炮'}]
};

// v14.61 链式转职：高级兵可再转同路线另一支（每条命最多 2 次）
const ADV_TO_ROUTE = {
  barbarian:'melee', paladin:'melee', fighter:'melee',
  musketeer:'archer', ranger:'archer', crossbow:'archer',
  arcane:'mage', ice:'mage', fire:'mage',
  rocket:'cannon', tesla:'cannon', siege:'cannon'
};
const SPLASH_MAX_EXTRA = 3;   // v14.62 溅射目标上限（与 aoe 同口径：额外最多 3 个），防止小兵越多伤害越爆炸
const MAX_TRANSFORMS = 2;        // 基础→高级→同路线另一支
const TRANSFORM_2ND_LEVEL = 5;   // 第二次转职需 Lv6（避免早期连转滚雪球）
const HERO_SLOT_LEVEL = 6;       // v14.61 名额成长：英雄满 6 级即 +1（原 10 级，实测无人达到→名额永久锁 4）
function transformRouteOf(type) {
  if (UPGRADE_PATHS[type]) return type;
  return ADV_TO_ROUTE[type] || null;
}
function transformOptionsFor(u, firstMinLv) {
  const route = transformRouteOf(u && u.type);
  if (!route) return null;
  const used = (u.transformCount || 0);
  if (used >= MAX_TRANSFORMS) return null;
  if ((u.level || 1) < (used === 0 ? firstMinLv : TRANSFORM_2ND_LEVEL)) return null;
  const branches = UPGRADE_PATHS[route];
  return used === 0 ? branches : branches.filter(p => p.key !== u.type);
}

