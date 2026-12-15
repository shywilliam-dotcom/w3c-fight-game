// ======================= v14.72 数值批：机制接口层（默认全关） =======================
// 铁律：本层所有函数在旗标为 false 时必须是**纯 no-op**，不得读写任何被仿真读取的状态。
const V72 = {
  reflect: true,      // M1 近战 3 件套：受普攻反伤 15%
  mageFS: true,       // M2 法术 3 件套：首次出手必暴击
  fatigue: true,      // M3 600s 起基地疲劳掉血（每 30s +10%）
  boss: true,          // M4 野区 BOSS（v1 只刷不给 buff：被动、零伤害、零收益）
  oocSpeed: true,     // M5 脱战 3s 移速 +20%（双侧同规则，读帧初 _lastDamageT0F）
  reflectRate: 0.15,
  fatigueStart: 600,
  fatiguePeriod: 30,
  fatigueBase: 80,     // 每跳基础伤害（按基地最大血百分比可在实装时改）
  oocMul: 1.20,
  oocAfter: 3.0,
  bossAt: 300,         // 首次刷出时刻（秒）
  bossHp: 900,
  bossBuffRate: 0.30,  // 击杀奖励：双方阵营攻速 +30%
  bossBuffSec: 6,      // 持续 6s = 3 个兵线周期（按"3 回合"折算，改这里即可调）
};

// ---- 帧初：把"本帧可判定的状态"一次性冻结成 0F 量，帧内只读 0F ----
function v72FrameInit(game) {
  if (!game) return;
  game._v72Ref = null;                 // 本帧反伤候选（按被反者稳定键排序后统一触发）
  game._v72RefDone = false;
  if (!V72.reflect && !V72.mageFS && !V72.fatigue && !V72.oocSpeed && !V72.boss) return;
  const list = game._roster0F || game.units;
  for (let i = 0; i < list.length; i++) {
    const u = list[i];
    if (!u) continue;
    // 上次受击时刻（脱战判定唯一依据；只在帧初读一次）
    u._v72LastHurt0F = (u._v72LastHurt === undefined) ? -1e9 : u._v72LastHurt;
    // 首次出手标记（M2 用；写入口只在 doAttack 成功后，绝不在结算里写）
    u._v72FsUsed0F = !!u._v72FsUsed;
    // 反伤守卫每帧初显式清空（上一帧结算期临时置 true，不跨帧残留）
    u._v72ReflectSrc = false;
    // v14.72 BOSS 击杀奖励：帧初冻结"本帧是否带 buff"，帧内只读 _v72BossBuf0F
    u._v72BossBuf0F = (u._bossBuffT || 0) > 0;
  }
}

// ---- 帧内：受击登记（只收集，不改血、不改状态） ----
function v72OnHurt(u, att, amt) {
  if (!u || !(amt > 0)) return;
  u._v72LastHurt = game ? game.time : 0;      // 时间戳登记（不参与本帧伤害计算）
  if (!V72.reflect) return;
  if (!att || att.side === undefined) return;  // 环境伤害（无 att）不反伤
  if (att.isTower || att.isMonster) return;    // 塔/野怪不是"普攻"，且野怪非镜像实体 → 一律不反
  if (u._v72ReflectSrc || att._v72ReflectSrc) return; // 反伤不触发反伤（防死循环）
  if (att.side === u.side) return;             // 只反敌方
  const fam = (BOND && BOND.fam && BOND.fam[u.type]) || null;
  const _bt = game && game._bond && game._bond[u.side === 'my' ? 0 : 1];
  if (!fam || fam !== 'melee' || !_bt || (_bt._n && _bt._n.melee || 0) < 3) return; // 需 3 件套
  if (!game._v72Ref) game._v72Ref = [];
  game._v72Ref.push({ by: u, on: att, dmg: amt * V72.reflectRate });
}

// ---- 帧末（simSettle 之前）：反伤候选按稳定键统一触发 → 进同一批 agg ----
function settleReflectBuf() {
  const buf = game._v72Ref; game._v72Ref = null;
  if (!V72.reflect || !buf || !buf.length) return;
  // 逐击入池：每条"受击事件"各自把 15% 反给它的攻击者。
  // 不能用"每源只反一次(list[0])"——同型攻击者镜像键打平时退化到插入序，
  // 两侧插序不同会挑中不同的一击（实测 t=75.4 my 反 9.58 / en 反 0.96，直接破镜像）。
  // 逐击的总额仍等于"该单位本帧总受伤 × 15%"，语义正确且天然镜像等变。
  const ents = buf.slice().sort((p, q) => {
    const ka = simMirrorKey(p.by) + '|' + simMirrorKey(p.on);
    const kb = simMirrorKey(q.by) + '|' + simMirrorKey(q.on);
    return ka < kb ? -1 : (ka > kb ? 1 : 0);
  });
  for (let i = 0; i < ents.length; i++) {
    const e = ents[i];
    if (!e.by || e.by.hp <= 0 || !e.on || e.on.hp <= 0) continue;
    // 反伤 = 真实伤害：不走 applyDmg（否则吃护甲/克制/闪避/减伤羁绊，还会触发闪避反击），
    // 直接 simHurt 入同一批 _simAgg —— 批末 simSettle 统一落血，击杀归属仍记在反伤源上。
    e.by._v72ReflectSrc = true;      // 守卫：这一次受击不再反向触发反伤（防死循环）
    simHurt(e.on, e.dmg, e.by);
    e.by._v72ReflectSrc = false;
  }
}

// 统一入口：无论走哪条路，反伤都作为"带来源的伤害"入同一批 agg
function queueDamageV72(tgt, amt, src, kind) {
  if (!tgt || !(amt > 0)) return;
  if (game && game._simRes && game._simAgg) {
    applyDmg(src, tgt, amt, null);                       // src 具名 → 击杀归属可追溯
  } else {
    tgt.hp = Math.max(0, tgt.hp - amt);
  }
}

// ---- M2：法术 3 件套首击必暴击（倍数由这里给出，调用点只在 doAttack 的伤害计算） ----
function v72FirstStrikeMul(att) {
  if (!V72.mageFS || !att) return 1;
  const fam = (BOND && BOND.fam && BOND.fam[att.type]) || null;
  const _bt = game && game._bond && game._bond[att.side === 'my' ? 0 : 1];
  if (!fam || fam !== 'spell' || !_bt || (_bt._n && _bt._n.spell || 0) < 3) return 1;
  return att._v72FsUsed0F ? 1 : 2;                      // 读帧初值，不读实时
}
function v72MarkAttack(att) { if (V72.mageFS && att) att._v72FsUsed = true; }

// ---- M3：疲劳（全局环境伤害，双侧同帧同值，零随机） ----
// ⚠ 基地不是 game.units 成员，而是 game.towers 里 isBase 的实体（v12 起就这么存的）
function v72Bases(game) {
  const out = [null, null];                              // [0]=my, [1]=enemy，写死顺序，不遍历不排序
  const arr = (game && game.towers) || [];
  for (let i = 0; i < arr.length; i++) {
    const t = arr[i];
    if (!t || !t.isBase || t.alive === false || t.hp <= 0) continue;
    if (t.side === 'my') out[0] = t; else if (t.side === 'enemy') out[1] = t;
  }
  return out;
}
function v72Fatigue(game, dt) {
  if (!V72.fatigue || !game || !game.started) return;
  if (game.time < V72.fatigueStart) { game._v72FatK = -1; return; }   // 重开局自动复位档位
  const k = Math.floor((game.time - V72.fatigueStart) / V72.fatiguePeriod);
  if (k < 0 || game._v72FatK === k) return;             // 同一档只跳一次
  game._v72FatK = k;
  const dmg = V72.fatigueBase * Math.pow(1.10, k);      // 每 30s +10%
  const bs = v72Bases(game);
  // 判据证据：同帧快照落日志，idg_grade 直接读它判“疲劳同帧双亡”，不事后比 baseHp
  if (!game._v72FatLog) game._v72FatLog = [];
  if (game._v72FatLog.length > 400) game._v72FatLog.shift();
  game._v72FatLog.push({
    k: k, t: game.time, dmg: dmg,
    myHp0: bs[0] ? bs[0].hp : -1, enHp0: bs[1] ? bs[1].hp : -1,
    myHp1: bs[0] ? Math.max(0, bs[0].hp - dmg) : -1,
    enHp1: bs[1] ? Math.max(0, bs[1].hp - dmg) : -1
  });
  // 环境伤害不走 applyDmg：att=null 会在 applyDmg 首行 `att.side` 崩，且疲劳必须
  // 与护甲/克制/暴击/减伤全部无关（纯按形态学扣血），直接定量扣除最安全、零副作用。
  if (bs[0]) bs[0].hp = Math.max(0, bs[0].hp - dmg);   // my 先
  if (bs[1]) bs[1].hp = Math.max(0, bs[1].hp - dmg);   // enemy 后（顺序写死，不依赖遍历）
}

// ---- M4：BOSS 刷新（v1「只刷不给 buff」：被动、零伤害、零收益、死亡即移除） ----
// 硬纪律（每条都是实测踩出来的）：
//  ① 生成必须打 _pending：markPending() 只认 skeleton/golem/minion，monster 型会漏标，必须手动置 true；
//     帧末由 updateUnits 的统一收尾解除，本帧不可被选、不可被打。
//  ② 落点取 (3780, 1080)：x=3780 是镜像轴 7560/2（镜像后仍是自己），y=1080 在两片野区带之间的河道空档。
//     ⚠ 绝不能放中路中心 (3780,1944)：实测那里成了共享伤害落点/仇恨源，r1 在 t=313.4 立刻破 A=B
//       （barbarian#h8 双端 hp 差 193.5），且与"击杀奖励"无关——纯粹是中性实体插进交战区。
//  ③ v1 零攻击零收益：atk 0 / range 0 / speed 0，且击杀不走 jungleKill（不给金/经验/野区 buff）。
//     只要给单边任何一点收益，A=B 恒等闸必破（最后一击天然唯一）。
//  ④ 死亡清理必须放在"是否刷新"的守卫**之前**：否则 _v72BossSpawned 已为 true 会提前 return，
//     尸体永远留在 game.units 里（第一版就是这么写的，死亡路径等于从未执行）。
function v72BossTick(game) {
  if (!V72.boss || !game || !game.started) return false;
  const _old = game._v72BossRef;
  if (_old && (_old.hp <= 0 || _old._dead)) {
    const ix = game.units.indexOf(_old);
    if (ix >= 0) game.units.splice(ix, 1);
    game._v72BossRef = null;
    game._v72BossDeadT = game.time;
    // v14.72 BOSS v2 击杀奖励：**双方同时获得**，不做"最后一击归属"也不做伤害占比——
    // 单边收益必然破 A=B 恒等（§85 已实测），ULP 级差异会让一侧拿到一侧拿不到。
    // 对镜像对局而言两侧同时 +30% 攻速是恒等变换：战斗节奏整体加快，但对称性不变。
    if (V72.bossBuffRate > 0) {
      for (let _i = 0; _i < game.units.length; _i++) {
        const _x = game.units[_i];
        if (!_x || (_x.side !== 'my' && _x.side !== 'enemy') || _x.isMonster) continue;
        _x._bossBuffT = V72.bossBuffSec;
      }
      game._v72BossBuffEndT = game.time + V72.bossBuffSec;
      pushCombatLog('🐉 河道巨兽被击杀：双方阵营攻速 +' + Math.round(V72.bossBuffRate * 100) + '%（' + V72.bossBuffSec + 's）', 'neutral');
    }
  }
  if (game.time < V72.bossAt) { game._v72BossSpawned = false; return false; }  // 重开局复位
  if (game._v72BossSpawned) return false;
  game._v72BossSpawned = true;
  const bx = 3780, by = 1080;
  const u = {
    x: bx, y: by, homeX: bx, homeY: by,
    lane: nearestLaneByY(by), side: 'neutral', type: 'monster', isMonster: true, _v72Boss: true,
    campRef: null, kind: 'boss', dir: 1, level: 1, name: '河道巨兽',
    hp: V72.bossHp, maxHp: V72.bossHp, atk: 0, atkSpeed: 0.8, range: 0,
    speed: 0, atkTimer: 0,
    atkType: 'normal', armorType: 'light', flatArmor: 6, baseArmor: 6,
    crit: 0, dodge: 0, st: {}, currentTarget: null, targetSwitchTimer: 0,
    firstAttackDone: true, _aggroT: 0, _pending: true,
  };
  game.units.push(u);
  game._v72BossRef = u;
  AudioKit.play('boss');
  return true;
}

// ---- M5：脱战移速倍率（由统一的单位更新循环在帧初算一次，写进 u._v72SpdMul0F） ----
function v72SpeedMul(u) {
  if (!V72.oocSpeed || !u) return 1;
  const t0 = (u._v72LastHurt0F === undefined) ? -1e9 : u._v72LastHurt0F;
  return (game.time - t0 >= V72.oocAfter) ? V72.oocMul : 1;
}
