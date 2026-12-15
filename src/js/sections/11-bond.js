// ==================== v14.69i S1 羁绊（静态烘焙 · 2/3 件套） ====================
// 铁律：只读基底 _b*，只写 u.atk/range/atkSpeed/splashRange；不碰 atkBuff / maxHp；
//       全部在 updateUnits 帧初（_roster0F 快照之后、_simAgg 之前）整侧重算，两侧同帧。
// 口径：本引擎 12 兵种全部经 spawnHero 出生（isHero=true），故"是否计入"只由 BOND.fam 白名单决定
//       —— 召唤物/小兵/野怪/塔的 type 不在表内，天然排除；applyHero:0 可切回"英雄豁免"口径。
const BOND = Object.freeze({
  enable: 1,
  applyHero: 1,
  cap: 0.30,
  fam: Object.freeze({
    barbarian:'melee', paladin:'melee', fighter:'melee',
    musketeer:'ranged', ranger:'ranged', crossbow:'ranged',
    arcane:'spell', ice:'spell', fire:'spell',
    rocket:'siege', tesla:'siege', siege:'siege'
  }),
  // [2 件套, 3 件套]，3 件套包含 2 件套（线性相加）
  tier: Object.freeze({
    melee:  [ {k:'meleeTaken', v:0.06}, {k:'meleeDmg',    v:0.06} ],
    ranged: [ {k:'rAtkInt',    v:0.05}, {k:'rRange',      v:0.04} ],
    spell:  [ {k:'spellDmg',   v:0.06}, {k:'spellAtkInt', v:0.06} ],
    siege:  [ {k:'siegeBld',   v:0.08}, {k:'siegeSplash', v:0.05} ]
  }),
  prio: ['melee','ranged','spell','siege']    // 截断优先级：高 → 低
});
function bondEligible(u) {
  return !!u && !!BOND.fam[u.type] && (BOND.applyHero ? true : !u.isHero);
}
function bondZero() { return { meleeDmg:0, meleeTaken:0, rAtkInt:0, rRange:0, spellDmg:0, spellAtkInt:0, siegeBld:0, siegeSplash:0 }; }
// 按 distinct 兵种计数（同兵种买多个只算 1 件）
function bondTable(side, roster) {
  const seen = { melee:null, ranged:null, spell:null, siege:null };
  const list = roster || game.units;
  for (const u of list) {
    if (!u || u.side !== side || !(u.hp > 0) || !bondEligible(u)) continue;
    const f = BOND.fam[u.type];
    if (!seen[f]) seen[f] = new Set();
    seen[f].add(u.type);
  }
  const got = [];
  for (const f of BOND.prio) {
    const n = seen[f] ? seen[f].size : 0;
    if (n >= 2) got.push({ f:f, k:BOND.tier[f][0].k, v:BOND.tier[f][0].v });
    if (n >= 3) got.push({ f:f, k:BOND.tier[f][1].k, v:BOND.tier[f][1].v });
  }
  // 总上限 30%：超了就按"低优先级族整体丢弃"降级（显式、确定、不依赖遍历序）
  const famSum = {};
  for (const g of got) famSum[g.f] = (famSum[g.f] || 0) + g.v;
  const dropped = {};
  let sum = 0;
  for (const g of got) sum += g.v;
  for (let i = BOND.prio.length - 1; i >= 0 && sum > BOND.cap + 1e-12; i--) {
    const f = BOND.prio[i];
    if (!famSum[f] || dropped[f]) continue;
    dropped[f] = true; sum -= famSum[f];
  }
  const out = bondZero();
  for (const g of got) if (!dropped[g.f]) out[g.k] += g.v;
  out._n = { melee: seen.melee?seen.melee.size:0, ranged: seen.ranged?seen.ranged.size:0,
             spell: seen.spell?seen.spell.size:0, siege: seen.siege?seen.siege.size:0 };
  out._sum = 0; for (const k in out) if (k[0] !== '_') out._sum += out[k];
  return out;
}
// 基底冻结：单位诞生/转职/升级后调用（此后 recompute 只从基底乘）
function bondBindBase(u) {
  if (!BOND.enable || !bondEligible(u)) return;
  u._bAtk = u.atk; u._bRange = u.range; u._bAtkSpeed = u.atkSpeed; u._bSplashR = (u.splashRange || 0);
}
// 单个单位从基底重算（幂等：连调 3 次结果不变）
function recomputeBond(u, b) {
  if (!BOND.enable || !bondEligible(u)) return;
  const f = BOND.fam[u.type];
  if (u._bAtk === undefined) bondBindBase(u);
  u.atk = u._bAtk; u.range = u._bRange; u.atkSpeed = u._bAtkSpeed; u.splashRange = u._bSplashR;
  if (f === 'melee') { if (b.meleeDmg) u.atk = u._bAtk * (1 + b.meleeDmg); }
  else if (f === 'ranged') {
    if (b.rAtkInt) u.atkSpeed = u._bAtkSpeed / (1 - b.rAtkInt);   // 攻速间隔 −5% ⇒ atkSpeed ÷ 0.95
    if (b.rRange) u.range = u._bRange * (1 + b.rRange);
  }
  else if (f === 'spell') {
    if (b.spellDmg) u.atk = u._bAtk * (1 + b.spellDmg);
    if (b.spellAtkInt) u.atkSpeed = u._bAtkSpeed / (1 - b.spellAtkInt);
  }
  else if (f === 'siege') { if (b.siegeSplash) u.splashRange = u._bSplashR * (1 + b.siegeSplash); }
}
function bondBindAndApply(u) {
  bondBindBase(u);
  if (BOND.enable && bondEligible(u) && u._bAtk !== undefined) recomputeBond(u, bondOf(u.side));
}
function bondOf(side) {
  const t = game._bond;
  if (!t) return bondZero();
  return side === 'my' ? t[0] : t[1];
}


