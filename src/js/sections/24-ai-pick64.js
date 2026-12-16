// ===== v14.64 无先验 AI 选型：权重来自自对弈数据拟合，不是人手拍脑袋 =====
// 来源：46 局纯随机自对弈（ai-sim/selfplay-out）→ 92 条"单边队伍 vs 胜负"样本
// 模型：logistic regression，特征=16 兵种在场数 + log(造价)，L2 正则，n=92 时准确率 0.707
// 系数已按"同为 logit 分"的标准保留，直接进 softmax 当权重用；经济项(LOGCOST +0.585)不进选型
// —— 它反映的是"有钱就赢"，属于结果不是选型依据，否则 AI 会拿它当选兵理由。
const AI_LEARNED = {
  melee:-0.127, archer: 0.412, mage:  0.011, cannon:-0.071,
  barbarian:-0.380, paladin: 0.467, fighter:-0.351,
  musketeer:-0.160, ranger: 0.239, crossbow: 0.153,
  arcane:-0.035, ice: 0.373, fire: 0.074,
  rocket: 0.065, tesla:-0.133, siege:-0.328
};
const AI_TEMP = 0.9; // 见下：aiRnd 用 EN_BASE_X/MY_BASE_X 做镜像一致的伪锚点   // softmax 温度：越小越贴近"数据最优"，越大越平均
const AI_EPS  = 0.15;  // 永久探索：15% 纯随机，保证任何兵种在任何时候都有出场机会，永不收敛成单一解

// v14.67d：AI 决策随机走 per-side 派生流（原来 Math.random 裸随机，开经济/转职/复活后必然把镜像打破，
// 且表现为"随机偏置"，比状态覆盖更难定位）。用伪实体 ctx 提供镜像一致的 key。
function aiCtx(side) {
  return { side, x: (side === 'enemy' ? EN_BASE_X : MY_BASE_X), y: 0, _aiCtx: true };
}
function aiRnd(side, tag) {
  if (game && game._simRes) { const c = aiCtx(side); return simRnd(c, c, tag); }
  return Math.random();
}
function aiWeightedPick(opts, side, tag) {
  if (!opts || !opts.length) return null;
  if (opts.length === 1) return opts[0];
  const w = opts.map(o => (AI_LEARNED[o.key] !== undefined ? AI_LEARNED[o.key] : 0));
  const mx = Math.max.apply(null, w);
  const ex = w.map(v => Math.exp((v - mx) / AI_TEMP));
  const sum = ex.reduce((a, b) => a + b, 0);
  const u = aiRnd(side, 'aiPick|' + (tag || 't'));
  // ε 混入：先切 15% 给"全选项等概率"，剩下 85% 按数据权重抽样
  if (u < AI_EPS) return opts[Math.floor(aiRnd(side, 'aiPickE|' + (tag || 't')) * opts.length)];
  const r = (u - AI_EPS) / (1 - AI_EPS);
  let acc = 0;
  for (let i = 0; i < opts.length; i++) { acc += ex[i] / sum; if (r <= acc) return opts[i]; }
  return opts[opts.length - 1];
}

const COUNTER_P = {
  wCounter: 0.55,   // 一阶克制：打中对面现状的权重（v14.12 验证有效，保持）
  wBalance: 0.45,   // 阵容平衡分权重（保持 v14.12 比例）
  wRobust: 0.0,     // 二阶博弈（预判对面反制）：30局配对实测等级差 -0.82→-1.66 (t=-2.38 显著变差)，过度保守反而拖慢发育，默认关闭；代码保留
  minReadable: 2,   // 敌方存活英雄≥N 才视为"可读阵容"，否则走原启发式
  mulFloor: 0.5,    // 克制倍率归一化下限
  laneCounter: 0,   // 按压力路画像：30局配对 Δ胜率+0.067 不显著、等级差-0.88、dpH+0.21，方向为负，默认关闭；代码保留
  carryBonus: 0,    // 集火加分：实测 +14 不足以改变行为选择（FOCUS_HERO 仍低于 LAST_HIT/PUSH），默认关闭
  carryWeight: 1,   // 敌方核心在护甲画像里的票数：=3 实测等级差 -0.83→-1.85 (t=-2.43 显著变差)，默认 1 即关闭
  enableDeny: 0,    // 反补开关：0=关闭（v14.69i 正式关闭；deny0 全量闸 44/44 零 diff 通过）
  denyHpPct: 0.5,   // 反补血线（DotA 同档：己方小兵 50% 以下可反补）
  denyRange: Math.round(600*GEO)    // 只有敌方英雄在这个距离内才值得反补
};
if (typeof window !== 'undefined' && window.__strat) Object.assign(COUNTER_P, window.__strat);

// 敌方存活英雄的护甲构成（unarmored/light/medium/heavy 计数）
function enemyArmorMix(side) {
  const foe = side === 'my' ? 'enemy' : 'my';
  const mix = { unarmored: 0, light: 0, medium: 0, heavy: 0 };
  let n = 0;
  const carry = enemyCarrySet(side);
  const cw = COUNTER_P.carryWeight || 1;
  for (const u of _aiSnapOf(foe)) {
    if (!u.isHero || u.side !== foe || u.hp <= 0) continue;
    const k = u.armorType || 'unarmored';
    if (!(k in mix)) continue;
    const w = (carry && u === carry) ? cw : 1;
    mix[k] += w; n += w;
  }
  return { mix, n };
}

// 某攻击类型对敌方阵容的期望伤害倍率（按人口加权）
function counterMul(atkType, mix, n) {
  if (!n) return 1.0;
  const row = ATK_MUL[atkType] || ATK_MUL.normal;
  let sum = 0;
  for (const k in mix) sum += mix[k] * (row[k] || 1.0);
  return sum / n;
}

// 归一化克制分：倍率 → 0.15~1.2 区间，避免 2.0 倍时压死平衡项
function counterScore(atkType, mix, n) {
  if (!n) return 0.5;
  const cm = counterMul(atkType, mix, n);
  return Math.max(0.1, Math.min(1.3, (cm - COUNTER_P.mulFloor) / 1.2));
}

// 敌方某一路上英雄的护甲构成（全局观：克制要落到压力最大那一路，而不是全场平均）
function enemyLaneArmorMix(side, lane) {
  const foe = side === 'my' ? 'enemy' : 'my';
  const mix = { unarmored: 0, light: 0, medium: 0, heavy: 0 };
  let n = 0;
  for (const u of _aiSnapOf(foe)) {
    if (!u.isHero || u.side !== foe || u.hp <= 0) continue;
    const l = (typeof u.lane === 'number') ? u.lane : nearestLaneByY(u.y);
    if (l !== lane) continue;
    const k = u.armorType || 'unarmored';
    if (k in mix) { mix[k]++; n++; }
  }
  return { mix, n };
}

// 我方最需要补人的一路：lanePowerDiff 最低（己方劣势最重）
function pressureLane(side) {
  let worst = 0, worstV = Infinity;
  for (const lane of [0, 1, 2]) {
    const d = lanePowerDiff(side, lane);
    if (d < worstV) { worstV = d; worst = lane; }
  }
  return worst;
}

// 我方护甲构成（= 对面读到的"我的弱点画像"）
function allyArmorMix(side) {
  const mix = { unarmored: 0, light: 0, medium: 0, heavy: 0 };
  let n = 0;
  for (const u of _aiSnapOf(side)) {
    if (!u.isHero || u.side !== side || u.hp <= 0) continue;
    const k = u.armorType || 'unarmored';
    if (k in mix) { mix[k]++; n++; }
  }
  return { mix, n };
}

// 对面下一手最可能选的攻型：即"对我当前护甲构成收益最大"的那一种。
// 这是二阶博弈的核心——不是猜概率，而是假设对面和我一样理性，会走最优反制。
function enemyLikelyAtk(side) {
  const me = allyArmorMix(side);
  if (!me.n) return null;
  let best = 'melee', bestV = -1;
  for (const at of ['melee', 'pierce', 'magic', 'siege']) {
    const v = counterMul(at, me.mix, me.n);
    if (v > bestV) { bestV = v; best = at; }
  }
  return best;
}

// 我这个候选兵种"被对面下一手克得有多狠"：倍率越低越安全，返回 0~1（1=最安全）
function robustScore(myArmor, foeAtk) {
  if (!foeAtk) return 0.6;
  const row = ATK_MUL[foeAtk] || ATK_MUL.normal;
  const mul = row[myArmor] || 1.0;
  return Math.max(0, Math.min(1, 1 - (mul - 0.5) / 1.5));
}

function lanePowerDiff(side, lane) {
  let ally = 0, foe = 0;
  game.units.forEach(u => {
    if (u.hp <= 0) return;
    const l = (typeof u.lane === 'number') ? u.lane : nearestLaneByY(u.y);
    if (l !== lane) return;
    const d = UNIT_TYPES[u.type] || {};
    const pw = (u.maxHp || 100) * ((d.atk || 8) * (d.atkSpeed || 1));
    if (u.side === side) ally += pw; else foe += pw;
  });
  // 塔血量差（丢塔 = 该路被判负）；塔的 lane 字段全是 0，只能用 y 反推
  let towerDelta = 0;
  game.towers.forEach(t => {
    if (!t.alive || t.isBase) return;
    if (nearestLaneByY(t.y) !== lane) return;
    const w = 1 - t.hp / t.maxHp;
    towerDelta += (t.side === side ? -w : w);
  });
  return (ally - foe) / Math.max(1, ally + foe) + towerDelta * 0.5;
}

// 双方英雄存活兵力（含血量权重），用于"能不能打这一波"的判定
function heroForceStat(side) {
  let n = 0, pw = 0, foeN = 0, foePw = 0;
  game.units.forEach(u => {
    if (!u.isHero || u.hp <= 0) return;
    const d = UNIT_TYPES[u.type] || {};
    const p = (u.maxHp || 100) * ((d.atk || 8) * (d.atkSpeed || 1)) * (u.hp / u.maxHp);
    if (u.side === side) { n++; pw += p; } else { foeN++; foePw += p; }
  });
  return { n, pw: Math.round(pw), foeN, foePw: Math.round(foePw) };
}

function evalStrategy(side) {
  const p = [lanePowerDiff(side, 0), lanePowerDiff(side, 1), lanePowerDiff(side, 2)];
  let best = 0, worst = 0;
  for (let i = 1; i < 3; i++) {
    if (p[i] > p[best]) best = i;
    if (p[i] < p[worst]) worst = i;
  }
  const avg = (p[0] + p[1] + p[2]) / 3;
  let mode = 'BALANCED';
  if (avg < STRAT_P.consolidate) mode = 'CONSOLIDATE';                                        // 全局劣势 → 收缩止损
  else if (p[worst] < STRAT_P.tradeWeak && p[best] > STRAT_P.tradeGood) mode = 'TRADE';       // 一路崩一路能打 → 弃坏打优
  else if (p[best] > STRAT_P.focus) mode = 'FOCUS';                                            // 一路优势 → 集中击穿
  return { mode, focusLane: best, weakLane: worst, p: p.map(v => +v.toFixed(2)), t: game.time };
}

function updateStrategy(dt) {
  game._strategyTimer = (game._strategyTimer || 0) - dt;
  if (game._strategyTimer > 0) return;
  game._strategyTimer = STRATEGY_INTERVAL;
  game.strategy = game.strategy || {};
  for (const side of ['my', 'enemy']) {
    const cand = evalStrategy(side);
    const force = heroForceStat(side);
    let cur = game.strategy[side];
    if (!cur) {
      cur = game.strategy[side] = {
        mode: cand.mode, baseMode: cand.mode, focusLane: cand.focusLane,
        weakLane: cand.weakLane, p: cand.p, t: game.time, hold: 0, regroupUntil: 0,
      };
      aiStat(side, 'strat_' + cand.mode);
      continue;
    }
    // —— 模式切换。迟滞默认关闭：24 局实测开启后决策变钝（平局 29%→37.5%、时长 +40s）
    if (!STRAT_P.hysteresis) {
      if (cand.mode !== cur.baseMode) { cur.baseMode = cand.mode; cur.since = game.time; aiStat(side, 'strat_' + cand.mode); }
    } else if (cand.mode === cur.baseMode) {
      cur.pending = null;
    } else if (cur.pending === cand.mode) {
      cur.baseMode = cand.mode; cur.pending = null; cur.since = game.time; aiStat(side, 'strat_' + cand.mode);
    } else {
      cur.pending = cand.mode;
    }
    // v14.7.1: 「收缩→集结反打」(REGROUP) 实测有害（平局率 29%→50%、dpH 0.47→0.63），已移除。
    // 只保留迟滞，让模式不被 12s 硬切来回抖。
    cur.mode = cur.baseMode;
    cur.focusLane = cand.focusLane;
    cur.weakLane = cand.weakLane;
    cur.p = cand.p;
    cur.t = game.time;
    cur.force = { n: force.n, foeN: force.foeN, pw: force.pw, foePw: force.foePw };
  }
}

// —— aiStateQueue（v14.74a）：帧内决策写入先入批，帧末按稳定键统一提交 ——
// 跨单位一律读帧初快照（_aiState0F/_aiTarget0F）；本单位本帧使用自己的待提交值。
// __D3OFF 仅用于差异归因实验（comp-sim 注入），正常游玩/闸默认不设。
function d3Off(k) {
  const f = globalThis.__D3OFF;
  return !!(f && (',' + f + ',').indexOf(',' + k + ',') >= 0);
}
function aiStateNow(u) {
  if (!u) return undefined;
  if (d3Off('ai')) return u._aiState;
  if (u._aiStatePend !== undefined) return u._aiStatePend;
  return (u._aiState0F === undefined) ? u._aiState : u._aiState0F;
}
function aiTargetNow(u) {
  if (!u) return null;
  if (d3Off('ai')) return u._aiTarget;
  if (u._aiTargetPendSet) return u._aiTargetPend;
  return (u._aiTarget0F === undefined) ? u._aiTarget : u._aiTarget0F;
}
function aiSetState(u, st, timer) {
  if (d3Off('ai')) { u._aiState = st; u._aiStateTimer = timer; return; }
  u._aiStatePend = st; u._aiStateTimerPend = timer;
}
function aiSetTarget(u, t) {
  if (d3Off('ai')) { u._aiTarget = t; return; }
  u._aiTargetPend = t; u._aiTargetPendSet = true;
}
function aiSetRetargetTimer(u, v) {
  if (d3Off('ai')) { u._aiRetargetTimer = v; return; }
  u._aiRetargetTimerPend = v;
}
function commitAiStateQueue() {
  if (d3Off('ai')) return;
  const rows = [];
  for (const u of game.units) {
    if (u && (u._aiStatePend !== undefined || u._aiTargetPendSet || u._aiRetargetTimerPend !== undefined)) rows.push(u);
  }
  rows.sort((a, b) => {
    const ka = simMirrorKey(a), kb = simMirrorKey(b);
    return ka < kb ? -1 : (ka > kb ? 1 : 0);
  });
  rows.forEach(u => {
    if (u._aiStatePend !== undefined) u._aiState = u._aiStatePend;
    if (u._aiStateTimerPend !== undefined) u._aiStateTimer = u._aiStateTimerPend;
    if (u._aiTargetPendSet) u._aiTarget = u._aiTargetPend;
    if (u._aiRetargetTimerPend !== undefined) u._aiRetargetTimer = u._aiRetargetTimerPend;
  });
}

// 思维：打分→迟滞选行为→重定位目标
function heroAIThink(u, dt) {
  const ctx = aiContext(u);
  const scores = behaviorScores(u, ctx);
  let best='ADVANCE', bestS=-1;
  for (const k in scores) if (scores[k]>bestS){ bestS=scores[k]; best=k; }
  // 回城读条锁死：读条进行中强制保持回城行为，避免被打就切走反复取消
  if (u._recallTime !== undefined && u._recallTime > 0 && u._recallTime < AI_PARAMS.recallTime) {
    best = 'RETREAT_BASE';
  }
  // aiStateQueue：迟滞读帧初快照，写入只入批，帧末统一提交
  const curState = d3Off('ai') ? u._aiState : ((u._aiState0F === undefined) ? u._aiState : u._aiState0F);
  const curTimer = d3Off('ai') ? (u._aiStateTimer || 0) : ((u._aiStateTimer0F === undefined) ? (u._aiStateTimer || 0) : (u._aiStateTimer0F || 0));
  // 迟滞：保持当前行为，除非新行为明显更强
  if (curState && curTimer > 0 && scores[best] <= (scores[curState]||0) + AI_PARAMS.hysteresisMargin) {
    best = curState;
  }
  if (game._mvTrace && u.type==='musketeer' && game.time > 184.4 && game.time < 185.3) {
    console.error('AITHINK', +game.time.toFixed(1), u.side, 'sk=' + simMirrorKey(u),
      'hp=' + Math.round(u.hp) + '/hp0=' + Math.round(u._hp0F===undefined?u.hp:u._hp0F) + '/pct=' + (u.hp/u.maxHp).toFixed(3),
      'enHeroes=' + ctx.enemyHeroes.length + '[' + ctx.enemyHeroes.map(e=>simMirrorKey(e.o)+'@hp'+Math.round(e.o.hp)+'/hp0'+Math.round(e.o._hp0F===undefined?e.o.hp:e.o._hp0F)).join(',') + ']',
      'aggro=' + ctx.aggro, 'sRet=' + Math.round(scores.RETREAT_BASE||0), 'sFoc=' + Math.round(scores.FOCUS_HERO||0),
      'best=' + best, 'bestS=' + Math.round(bestS), 'cur=' + (u._aiState||'-'), 'stT=' + (+(u._aiStateTimer||0).toFixed(2)));
  }
  if (game._mvTrace && u.type==='paladin' && game.time > 195.85 && game.time < 196.35) {
    const kv = [];
    for (const k in scores) kv.push(k + '=' + Math.round(scores[k]));
    const eh = ctx.enemyHeroes.map(e => 'ref' + (e.o._ref||-1) + '/' + (e.o.type||'?') + ':' + (e.o._aiState||'-') + '(0F:' + (e.o._aiState0F||'-') + ')' + ':' + Math.round(e.o.hp) + '/' + Math.round(e.o._hp0F===undefined?e.o.hp:e.o._hp0F));
    const ah = ctx.allyHeroes.map(e => 'ref' + (e.o._ref||-1) + '/' + (e.o.type||'?') + ':' + (e.o._aiState||'-'));
    console.error('THINKPT', +game.time.toFixed(1), u.side, 'slot=' + (u._slotKey===undefined?'-':u._slotKey), 'ref=' + (u._ref||-1),
      'orderIdx=' + game.units.indexOf(u), 'st=' + (u._aiState||'-') + ' stT=' + (+(u._aiStateTimer||0).toFixed(2)) + ' stT0F=' + (+(u._aiStateTimer0F||0).toFixed(2)),
      'best=' + best + '(' + Math.round(bestS) + ')', 'hyst=' + (u._aiState && (u._aiStateTimer||0)>0 && scores[best] <= (scores[u._aiState]||0) + AI_PARAMS.hysteresisMargin),
      'hp=' + Math.round(u.hp) + '/hp0=' + Math.round(u._hp0F===undefined?u.hp:u._hp0F) + ' pct=' + (u.hp/u.maxHp).toFixed(3) + ' aggro=' + ctx.aggro,
      'scores=[' + kv.join(',') + ']', 'enH=[' + eh.join(' | ') + ']', 'alH=[' + ah.join(' | ') + ']',
      'lastStateChg=' + (game._lastStateChg || '-'));
  }
  if (best !== curState) {
    game._lastStateChg = (u.side||'?') + '#' + (u._ref||-1) + '@' + game.time.toFixed(1);
    aiSetState(u, best, (best==='JUNGLE') ? Math.max(AI_PARAMS.behaviorHoldSec, 10) : AI_PARAMS.behaviorHoldSec);
    const sk = behStatKey(best);
    if (sk) aiStat(u.side, sk);
    // gank 子事件埋点
    if (best==='FOCUS_HERO' && bestS>=75) aiStat(u.side,'gank');
  } else {
    aiSetState(u, curState, Math.max(0, curTimer - dt));
  }
  // 每0.5秒重评目标（读帧初计时器，写入入批）
  const rt0 = d3Off('ai') ? (u._aiRetargetTimer || 0) : ((u._aiRetargetTimer0F === undefined) ? (u._aiRetargetTimer || 0) : u._aiRetargetTimer0F);
  const rtNext = (rt0 || 0) - dt;
  if (rtNext <= 0 || !(d3Off('ai') ? u._aiTarget : u._aiTarget0F)) {
    aiSetRetargetTimer(u, AI_PARAMS.retargetInterval);
    // v14.42 修：目标必须按"迟滞之后真正执行的行为"来挑
    const _rt0 = rt0;
    aiSetTarget(u, chooseTarget(u, ctx, (aiStateNow(u) || best)));
    if (game && globalThis.__MVP && u.type === 'rocket' && game.time > 235.0 && game.time < 238.6) {
      const _t = aiTargetNow(u);
      console.error('MVPT', +game.time.toFixed(2), u.side, 'beh=' + (u._aiState || best), 'rt0=' + (+_rt0).toFixed(3),
        'tgt=' + (_t ? (_t.type || 'T') + '@' + _t.x.toFixed(1) + ',' + (_t.y === undefined ? '-' : _t.y.toFixed(1)) + '/hp' + Math.round(_t.hp) : 'null'));
    }
    if (game._mvTrace && (u.type === 'ranger' || u.type === 'crossbow' || u.type === 'ice')
        && game.time > 160 && game.time < 176) {
      const t = aiTargetNow(u);
      console.error('AIT', +game.time.toFixed(1), u.side, u.type + '#' + (u.lane === undefined ? -1 : u.lane),
        'state=' + (u._aiState || '-'), 'stT=' + (+(u._aiStateTimer || 0).toFixed(2)),
        'rt0=' + (+_rt0).toFixed(2), 'rtNow=' + (+(u._aiRetargetTimer || 0).toFixed(2)),
        'tgt=' + (t ? (t.type || t.kind || 'tower') + '#' + (t.lane === undefined ? -1 : t.lane) + '@' + Math.round(t.side === 'enemy' ? 7560 - t.x : t.x) : 'null'),
        'poolHero=' + (ctx.enemyHeroes ? ctx.enemyHeroes.length : -1), 'poolEn=' + (ctx.myEnemies ? ctx.myEnemies.length : -1),
        'poolMin=' + (ctx.enemyMinions ? ctx.enemyMinions.length : -1), 'myMin=' + (ctx.allyMinions ? ctx.allyMinions.length : -1),
        'hp=' + Math.round(u.hp));
      if (u.type === 'ranger' && game.time > 172.2 && game.time < 172.55) {
        const list = (arr) => arr.map(e => (e.o.type || e.o.kind || 'tower') + '#' + (e.o.lane === undefined ? -1 : e.o.lane) + '@' + Math.round(e.o.side === 'enemy' ? 7560 - e.o.x : e.o.x) + '/hp' + Math.round(e.o.hp) + '/d' + Math.round(e.d) + '/sc' + Math.round(scoreTarget(u, e.o, u._aiState || best))).join(' , ');
        console.error('POOL', +game.time.toFixed(1), u.side, 'heroes=[' + list(ctx.enemyHeroes) + ']');
      }
    }
  } else {
    aiSetRetargetTimer(u, rtNext);
  }
  u._aiCtx = ctx;
}

// 走位：按行为决定期望位置并移动
// v14.65s：溅射/范围伤害候选集——先收集、按帧初距离 + 镜像键排序、排除主目标、取前 N。
// 原实现边遍历 game.units 边计数：数组是"先全 my 再全 en"，不镜像，同一几何下两侧命中集合不同。
function splashCandidates(att, center, radius, cap, excludeCenter) {
  const cx = (center._x0F === undefined ? center.x : center._x0F);
  const cy = (center._y0F === undefined ? center.y : center._y0F);
  const list = []; let idxMy = 0, idxEn = 0;
  for (const o of game.units) {
    const sideIdx = (o.side === 'enemy') ? (idxEn++) : (idxMy++);
    if (o === att || !(o.hp > 0)) continue;
    if (o.lane !== att.lane || o.side === att.side) continue;
    if (excludeCenter && o === center) continue;
    const ox = (o._x0F === undefined ? o.x : o._x0F);
    const oy = (o._y0F === undefined ? o.y : o._y0F);
    const d = Math.hypot(ox - cx, oy - cy);
    if (!(d < radius)) continue;
    list.push({ o, d, sideIdx, key: simMirrorKey(o), hpSnap: o.hp });
  }
  list.sort((a, b) => {
    if (a.d !== b.d) return a.d - b.d;
    if (a.key !== b.key) return a.key < b.key ? -1 : 1;
    return a.sideIdx - b.sideIdx;
  });
  if (game && game._splT) game._splT.push({ t: game.time, att, center, radius, cap, pool: list.map(x => ({ o: x.o, d: +x.d.toFixed(3), key: x.key, sideIdx: x.sideIdx })), picked: list.slice(0, cap).map(x => x.o) });
  return list.slice(0, cap);
}
function applySplashList(att, list, amt, def, tag) {
  let n = 0;

  list.sort((a, b) => { const ka = simMirrorKey(a.o), kb = simMirrorKey(b.o); return ka < kb ? -1 : (ka > kb ? 1 : 0); });
  for (const c of list) {
    if (game._mvTrace && Math.abs(c.o.hp - c.hpSnap) > 1e-6)
      console.error('SPLASH_HPCHG', +game.time.toFixed(1), tag, 'u=' + c.o.side + '#' + (c.o.type || '?'),
        'snap=' + Math.round(c.hpSnap), 'now=' + Math.round(c.o.hp));
    applyDmg(att, c.o, amt, def);
    n++;
  }
  return n;
}
// v14.65q：执行期 hp 只读观察位（不改行为）。记录"执行期读到本帧被改过的 hp"的次数，
// 为将来是否把执行期 hp 也切成帧初快照提供证据。
function exechpTrap(u, tag) {
  if (!game || !game._mvTrace || u._hp0F === undefined) return;
  const d = u.hp - u._hp0F;
  if (!game._execHpCnt) game._execHpCnt = Object.create(null);
  const k = (u.side || '?') + '|' + tag;
  game._execHpCnt[k] = (game._execHpCnt[k] || 0) + 1;
  if (Math.abs(d) <= 0.01) return;
  const kd = 'diff|' + k;
  if (game._execHpCnt[kd]) return;
  game._execHpCnt[kd] = 1;
  console.error('EXECHP', +game.time.toFixed(1), tag, u.side + '#' + (u.type || u.kind || '?'),
    'hp=' + Math.round(u.hp), 'hp0=' + Math.round(u._hp0F), 'delta=' + Math.round(d));
}

function applyHeroBehavior(u, dt, moveSpeed) {
  const beh = aiStateNow(u) || 'ADVANCE';
  const ownBaseX = u.side==='my' ? MY_BASE_X : EN_BASE_X;
  const melee = isMeleeUnit(u);
  let gx = u.x, gy = getRoadY(u.lane, u.x), spd = moveSpeed;
  let bhTag = 'init';
  const _bhHp0 = u.hp, _bhX0 = u.x, _bhY0 = u.y, _bhDt = dt;

  if (beh==='RETREAT_BASE') {
    // v13.13 回城：非必要不回（费经济费时间）；一旦判定该回就果断回（战死更亏）。
    // 流程：先跑到安全位置(脱离敌方英雄威胁/塔射程) → 安全处读条5s → 完成瞬移回基地+扣费。
    // 受击打断 → 先跑远再读条（被打断还原地硬读=傻，先跑）。
    const baseX = ownBaseX, baseY = LANE_Y[1];
    const distToBase = Math.hypot(u.x-baseX, u.y-baseY);
    if (distToBase < AI_PARAMS.baseRegenRange) {
      // 已在回血圈：直接回血，不扣费
      exechpTrap(u, 'selfhp_stat');
      if (u.hp < u.maxHp && !u._returnHealLogged) { u._returnHealLogged = true; aiStat(u.side,'returnHeal'); }
      if (u.hp >= u.maxHp) u._returnHealLogged = false;
      bhTag='retreat_inBase'; gx = u.x; gy = u.y;
      u._recallPhase = undefined; u._recallTime = undefined;
    } else if (distToBase > AI_PARAMS.recallMinDist && recallAffordable(u)) {   // v14.69i：付不起回城费不读条，走回去
      // 远距离 → 跑→安全→读条5s→瞬移+扣费
      let recallThreatNear = false;
      for (const o of roster0F()) {   // v14.68y：帧初名单（原 game.units 活数组）
        if (!o.isHero || o.side===u.side || o.hp<=0) continue;
        if (Math.hypot(o.x-u.x,o.y-u.y) < AI_PARAMS.recallThreatDist) { recallThreatNear = true; break; }
      }
      const inEnemyTower = towerThreatAt(u, u.x, u.y) > 0;
      const safeToChannel = !recallThreatNear && !inEnemyTower;
      const recallCost = AI_PARAMS.recallCostBase + (u.level||1) * AI_PARAMS.recallCostPerLevel; // 该回就回，不看经济拮据
      if (!safeToChannel) {
        // 不安全 → 先跑（往基地方向脱离威胁），被打断也强制先跑0.8s
        u._recallPhase = 'run'; u._recallTime = undefined;
        u._recallRunT = Math.max(u._recallRunT||0, 0.8);
      } else if (u._recallPhase==='run' && (u._recallRunT||0) > 0) {
        // 刚被打断/脱离威胁，先跑完再读条
        u._recallRunT -= dt;
      } else {
        // 安全且跑完 → 读条
        if (u._recallPhase!=='channel') { u._recallPhase='channel'; u._recallTime=AI_PARAMS.recallTime; u._recallHp=u.hp; u._recallRunT=0; }
        // 受击打断：被打就中断读条先跑远（先跑啊）
        exechpTrap(u, 'recall_interrupt');
        if (u.hp < u._recallHp) { u._recallPhase='run'; u._recallTime=undefined; u._recallRunT=0.8; }
        else {
          u._recallTime -= dt;
          bhTag='recall_channel'; gx = u.x; gy = u.y; // 已安全，原地读条
          if (u._recallTime <= 0) {
            // 读条完成：瞬移回基地回血圈 + 扣回城费（保命成本）
            mvSet(u, baseX + (u.side==='my' ? 90 : -90), baseY);
            gx = u.x; gy = u.y;
            // v14.69i：只入队，不即时写钱包；帧末按镜像键统一结算
            game._recallDebits = game._recallDebits || [];
            game._recallDebits.push({ k: simSeedKey(u), side: u.side, cost: recallCostOf(u), player: (u._playerControlled && u.side==='my') ? 1 : 0 });
            u._recallPhase = undefined; u._recallTime = undefined; u._recallRunT = 0; u._returnHealLogged = false;
          }
        }
      }
      // 处于 run（逃跑找安全）阶段：向己方基地方向跑，脱离威胁后再进入读条
      if (u._recallPhase==='run') {
        bhTag='recall_run'; gx = baseX + (u.side==='my' ? 90 : -90);
        gy = baseY;
        spd = moveSpeed * 1.2; // 逃跑速度
      }
    } else {
      // 近距离（>回血圈但≤recallMinDist）：直接走回基地（省钱但花时间），不读条不扣费
      gx = baseX + (u.side==='my' ? 90 : -90);
      gy = baseY;
      spd = moveSpeed * 1.3;
      u._recallPhase = undefined; u._recallTime = undefined;
    }
  } else {
    const tgt = aiTargetNow(u);
    if (tgt) {
      const standoff = melee ? 15 : u.range*0.85;
      const dirTo = (tgt.x - u.x) >= 0 ? 1 : -1;
      bhTag='focus_standoff'; gx = tgt.x - dirTo*standoff;
      gy = (tgt.type===undefined) ? getRoadY(u.lane, u.x) : tgt.y;
      if (game._mvTrace) { u._gx0 = gx; u._gy0 = gy; u._gxDir = dirTo; u._gxTgtX = tgt.x; u._gxTgtX0F = (tgt._x0F === undefined ? tgt.x : tgt._x0F); u._gxMelee = melee; u._gxStandoff = standoff; u._gxHpPct = u.hp/u.maxHp; u._gxThreatUX = towerThreatAt(u, u.x, u.y); }
      // 远程hit&run：被近战贴脸就后撤
      if (!melee) {
        let threat=null, td=Infinity;
        // v14.68x：改读帧初名单（§47 / v14.67i 纪律）。旧值读活数组 game.units：帧内 spawn
        // （骨架/召唤物）会让先处理的单位和后处理的单位看到不同名单，R2/012j0 @86.8 即为
        // my 侧最近敌 256.23（>243 阈值，keep standoff）而 enemy 侧读到新刷骨架 241.23（<243，
        // 转 focus_hitrun），两侧 gx 分叉 → dxm=-31.696 / dy=+7.303。
        roster0F().forEach(o => { if(o.side!==u.side&&o.hp>0){const d=Math.hypot(o.x-u.x,o.y-u.y); if(d<td){td=d;threat=o;}} });
        if (threat && td < u.range*0.6) { gx = u.x - dirTo*40; bhTag='focus_hitrun'; }
      }
      // 进塔射程：仅当低血才回撤（有兵线时 commit 推塔，避免塔前永远退缩）
      exechpTrap(u, 'tower_backoff');
      const hpPctNow = u.hp/u.maxHp;
      if (game._mvTrace) { u._gxThreatDefGx = towerThreatAt(u, gx, gy); u._gxThreatDef = u._gxThreatDefGx; }
      if (towerThreatAt(u, gx, gy) > 0 && hpPctNow < AI_PARAMS.towerBackoffHpPct
          && !(tgt.isHero && hpPctNow < AI_PARAMS.executeHeroPct)) {
        bhTag='focus_towerBackoff'; gx = u.x - dirTo*30;
        spd = moveSpeed * AI_PARAMS.towerDiveBackSpeedMul;
        if (game._mvTrace) { u._gx1 = gx; u._gxThreatDef = u._gxThreatDefGx; }
      }
      // DEFEND：v14.24 回防时正常朝目标走（原来只挪 20 像素，等于站着不动，压根清不掉兵）
      // 有塔威胁时下面的塔安全规则仍会拦；这里只放开"回防途中的移动"
      if (beh==='DEFEND' && towerThreatAt(u, gx, gy) <= 0) gx = u.x + dirTo*Math.min(u.range*0.8, Math.abs(gx-u.x));
      if (game._mvTrace) { u._gx2 = gx; }
    } else {
      // 无目标：跟随兵线缓慢推进
      // v14.6 战略调兵：非焦点/非弃守路的英雄在 FOCUS/TRADE 下朝焦点路移动（走野区走廊）
      let aimLane = u.lane;
      const stNow = game.strategy && game.strategy[u.side];
      if (stNow && (stNow.mode === 'FOCUS' || stNow.mode === 'TRADE')
          && u.lane !== stNow.focusLane && u.lane !== stNow.weakLane) {
        aimLane = stNow.focusLane;   // 走野区走廊跨路集结
      }
      bhTag='noTarget_lanePush'; gx = u.x + u.dir*spd*dt*0.6;
      gy = getRoadY(aimLane, gx);
    }
  }
  // 重构B：塔安全规则（进/出门限迟滞：进门≥3兵，出门=兵清0且敌方英雄≥我方）
  {
    const ownSideDir = u.side==='my' ? -1 : 1; // 朝向己方基地
    const minionsInTower = waveInEnemyTowerRange(u);
    const hpNow = u.hp/u.maxHp;
    const executing = (aiTargetNow(u) && aiTargetNow(u).isHero && hpNow < AI_PARAMS.executeHeroPct);
    const inTower = towerThreatAt(u, u.x, u.y) > 0;
    const targetInTower = towerThreatAt(u, gx, gy) > 0;
    // 附近英雄数量对比（900内）
    let allyH=0, enemyH=0;
    roster0F().forEach(o=>{   // v14.68y：帧初名单（原 game.units 活数组）
      if(!o.isHero||o.hp<=0) return;
      const d=Math.hypot(o.x-u.x,o.y-u.y); if(d>900) return;
      if(o.side===u.side) allyH++; else enemyH++;
    });
    const outnumbered = enemyH >= allyH;
    // 进门：≥3兵才允许进入塔射程
    const entryOk = minionsInTower >= AI_PARAMS.diveEntryMinions;
    // 出门：只有兵线清到≤exitMinions 且 敌方英雄≥我方 才撤（迟滞，避免兵线从3掉到2就撤）
    const mustExit = (minionsInTower <= AI_PARAMS.diveExitMinions && outnumbered);
    if (game._mvTrace) { u._gxIn = inTower; u._gxTgtIn = targetInTower; u._gxMinT = minionsInTower; u._gxEntryOk = entryOk; u._gxMustExit = mustExit; u._gxExec = executing; u._gxHpNow2 = hpNow; u._gxAlly = allyH; u._gxEnemy = enemyH; }
    if (!entryOk && !executing && !inTower) {
      // 还没进塔：阻止无兵线时进入
      if (targetInTower) { gx = u.x + ownSideDir*1; spd = moveSpeed*0.5; }
    } else if (inTower && (mustExit || hpNow < AI_PARAMS.towerBackoffHpPct) && !executing) {
      // 在塔内：兵线清空+敌方以多打少，或自身低血，才撤出
      gx = u.x + ownSideDir * moveSpeed * AI_PARAMS.towerDiveBackSpeedMul * dt * 60;
      spd = moveSpeed * AI_PARAMS.towerDiveBackSpeedMul;
      gy = getRoadY(u.lane, gx);
    }
    // 远程英雄在塔下站位：塔打最近单位，远程必须站在己方小兵身后输出
    // 近战英雄射程短，不应用此后撤逻辑（贴脸输出是近战的本职）
    if (inTower && !executing && !melee) {
      const eSide2 = u.side==='my'?'enemy':'my';
      let nt=null, nd=Infinity;
      game.towers.forEach(t => {
        if (t.side!==eSide2 || !t.alive) return;
        const d = Math.hypot(t.x-u.x, t.y-u.y);
        if (d < t.range && d < nd) { nd=d; nt=t; }
      });
      if (nt) {
        let minionD = Infinity;
        roster0F().forEach(o => {   // v14.68y：帧初名单（原 game.units 活数组）
          if (o.side!==u.side || o.type!=='minion' || o.hp<=0) return;
          const d = Math.hypot(o.x-nt.x, o.y-nt.y);
          if (d < minionD) minionD = d;
        });
        // 远程英雄比最近小兵更靠近塔 → 小幅后撤到小兵身后
        if (nd < minionD - 20) {
          gx = u.x + ownSideDir * moveSpeed * 1.3 * dt * 60;
          spd = moveSpeed * 1.3;
          gy = getRoadY(u.lane, gx);
        }
      }
    }
  }
  // 非回城行为时取消回城状态（行为切走即中断回城/逃跑）
  if (beh!=='RETREAT_BASE') { u._recallTime = undefined; u._recallHp = undefined; u._recallPhase = undefined; u._recallRunT = 0; }
  // v14.55 野蛮人「找兵」：身边没敌人就主动去最近的敌方小兵堆，别跟着塔位空转
  if (u.type==='barbarian' && beh!=='RETREAT_BASE') {
    let nearEnemy=Infinity;
    for (const o of roster0F()) {   // v14.68y：帧初名单（原 game.units 活数组）
      if (o.side===u.side || o.hp<=0 || o.isTower) continue;
      const d=Math.hypot(o.x-u.x,o.y-u.y);
      if (d<nearEnemy) nearEnemy=d;
    }
    if (nearEnemy > 300) {
      let best=null, bd=Infinity;
      for (const o of roster0F()) {   // v14.68y：帧初名单（原 game.units 活数组）
        if (o.side===u.side || o.hp<=0 || o.type!=='minion') continue;
        const d=Math.hypot(o.x-u.x,o.y-u.y);
        if (d<bd && d<1600) { bd=d; best=o; }
      }
      if (best) { gx=best.x; gy=best.y; spd=Math.max(spd, moveSpeed*1.1); }
    }
  }
  if (game._mvTrace && u.type === 'rocket' && game.time > 50.8 && game.time < 51.3)
    console.error('BEH', +game.time.toFixed(1), u.side, 'beh=' + beh, 'hp=' + Math.round(u.hp), 'max=' + Math.round(u.maxHp), 'low=' + (u.hp < u.maxHp * 0.35), 'gx=' + Math.round(gx), 'x=' + Math.round(u.x), 'state=' + (u._aiState || '-'), 'recall=' + (u._recallTime === undefined ? '-' : Math.round(u._recallTime)));
  if (game._mvTrace && u.type === 'ice') {
    u._bhTagNow = bhTag; u._bhDtNow = _bhDt; u._bhGxNow = gx; u._bhGyNow = gy;
    u._bhXNow = _bhX0; u._bhYNow = _bhY0; u._bhHp0Now = _bhHp0; u._bhSpdNow = spd;
  }
  // 朝期望位置移动
  const dx = gx-u.x, dy = gy-u.y;
  const dist = Math.hypot(dx,dy);
  if (game._mvTrace && u.isHero && u.type === 'paladin') {
    u._gxFinal = gx;
    if (game.time > (game._gxvWinA || 81.5) && game.time < (game._gxvWinB || 82.0)) {
      console.error('GXVAL', +game.time.toFixed(2), u.side + '#' + u.type + 'r' + (u._ref || -1),
        'tag=' + (bhTag || '-'),
        'gx0=' + Math.round(u._gx0 || 0) + ' gx1=' + Math.round(u._gx1 || 0) + ' gx2=' + Math.round(u._gx2 || 0) + ' gxFin=' + Math.round(gx),
        'dir=' + (u._gxDir || 0) + ' standoff=' + (+(u._gxStandoff || 0).toFixed(0)) + ' melee=' + (u._gxMelee ? 1 : 0),
        'tgtX=' + Math.round(u._gxTgtX || 0) + '/x0F=' + Math.round(u._gxTgtX0F || 0),
        'thrU=' + (u._gxThreatUX || 0) + ' thrDef=' + (u._gxThreatDefGx === undefined ? '-' : u._gxThreatDefGx),
        'in=' + (u._gxIn ? 1 : 0) + ' tgtIn=' + (u._gxTgtIn ? 1 : 0) + ' minT=' + (u._gxMinT === undefined ? '-' : u._gxMinT) +
        ' entryOk=' + (u._gxEntryOk ? 1 : 0) + ' mustExit=' + (u._gxMustExit ? 1 : 0) + ' exec=' + (u._gxExec ? 1 : 0) +
        ' hpPct=' + (+(u._gxHpPct || 0).toFixed(3)) + ' ally=' + (u._gxAlly || 0) + ' en=' + (u._gxEnemy || 0),
        'hp=' + Math.round(u.hp) + '/' + Math.round(u.maxHp), 'x=' + Math.round(u.x));
    }
  }
  if (dist > 3) {
    const step = spd*dt;
    if (game && globalThis.__MVP && (u.type === 'rocket' || u.type === 'skeleton') && ((game.time > 237.30 && game.time < 237.55) || (u.type === 'skeleton' && game.time > 236.55 && game.time < 236.75))) {
      console.error('MVPB', +game.time.toFixed(2), u.side, 'beh=' + beh, 'tag=' + bhTag, 'gx=' + gx.toFixed(3), 'gy=' + gy.toFixed(3),
        'ux=' + u.x.toFixed(3), 'uy=' + u.y.toFixed(3), 'spd=' + spd.toFixed(2), 'dist=' + dist.toFixed(3));
    }
    if (game._mvTrace) { u._dbgSpd = spd; u._dbgMS = moveSpeed; u._dbgBeh = beh; u._dbgGx = gx; u._dbgDist = dist; u._dbgTag = bhTag; }
    mvAdd(u, (dx/dist)*Math.min(step,dist), (dy/dist)*Math.min(step,dist)*0.8);
    u.animState = 'walk';
  } else {
    u.animState = 'idle';
  }
}

// v14.65f 状态计时器统一帧初递减（原实现混在逐单位循环里：先遍历到的单位先衰减，
// 后面的单位在构造 aiContext 时读到的还是旧值 → 候选池按数组顺序"少一个刚解冻的英雄"）
// 现在帧初按 stableKey 排序统一递减，所有决策读同一份帧初状态。
function tickStatusTimers(u, dt) {
  if (!u || !u.st || u.isMonster) return;
  if (u.st.polymorphed>0) u.st.polymorphed-=dt;
  if (u.st.burn>0) { u.st.burn-=dt; simHurt(u, u.st.burnDps*dt, u.st.burnBy || null); }
  if (u.st.poison>0) {
    u.st.poison-=dt;
    u.st.poisonTick = (u.st.poisonTick||0) - dt;
    if (u.st.poisonTick<=0) {
      u.st.poisonTick = 1;
      simHurt(u, u.st.poisonDps*(u.st.poisonStacks||1), u.st.poisonBy || null);
    }
    if (u.st.poison<=0) u.st.poisonStacks=0;
  }
  if (u.st.iceBlock>0) { u.st.iceBlock-=dt; if(u.st.iceBlock<=0) u.st.iceBlockCD=10; }
  else if (u.iceBlock) { if(u.st.iceBlockCD>0){u.st.iceBlockCD-=dt; if(u.st.iceBlockCD<=0){u.st.iceBlock=2;u.hp=u.maxHp;}} }
  if (u.st.stun>0) u.st.stun-=dt;
  if (u.st.vulnerable>0) u.st.vulnerable-=dt;
  if (u.st.slow>0) u.st.slow-=dt;
  if (u.st.armorReduceT && u.st.armorReduceT>0) {
    u.st.armorReduceT -= dt;
    if (u.st.armorReduceT <= 0) {
      // v14.74a：到期恢复归 timerQueue，批末提交；statusQueue 同批跳过本帧 tear
      if (typeof d3Off === 'function' && d3Off('timer')) u.flatArmor = u.baseArmor || 0;
      else if (typeof timerQueueEvent !== 'function' || !timerQueueEvent(u,'armor')) u.flatArmor = u.baseArmor || 0;
    }
  }
  if (u.rampageCD && u.rampageCD>0) u.rampageCD-=dt;
  if (u.counterCD && u.counterCD>0) u.counterCD-=dt;
  if (u.atkBuffT && u.atkBuffT>0) u.atkBuffT-=dt;
  if (u.atkSpdBuffT && u.atkSpdBuffT>0) u.atkSpdBuffT-=dt;
  if (u._bossBuffT && u._bossBuffT>0) u._bossBuffT-=dt;   // v14.72 BOSS 奖励计时
}

// 位置约束（道路中心/基地跨路/边界）
function clampUnitPos(u) {
  if (u._duel) return;   // v14.47 决斗面板单位在擂台自由移动，不锁路道
  const EDGE = Math.round(30 * GEO);
  if (u.x<EDGE) u.x=EDGE;
  if (u.x>WORLD_W-EDGE) u.x=WORLD_W-EDGE;
  const baseX = u.side==='my'?MY_BASE_X:EN_BASE_X;
  const nearBase = Math.abs(u.x-baseX) < 700 * GEO;
  if (!nearBase) {
    // v14.4 野区走廊：英雄可在路间野区穿行（追敌/支援隔壁路），兵线与召唤物仍锁单路
    const WILD_PAD = Math.round(60 * GEO);   // 野区走廊上下余量
    const ROAD_PAD = Math.round(55 * GEO);   // 单路锁定的左右余量
    if (u.isHero && inWildBand(u.x)) {
      if (u.y < LANE_Y[0]-WILD_PAD) u.y = LANE_Y[0]-WILD_PAD;
      if (u.y > LANE_Y[2]+WILD_PAD) u.y = LANE_Y[2]+WILD_PAD;
      u.lane = nearestLaneByY(u.y);
    } else {
      const lc = getRoadY(u.lane,u.x);
      if (u.y<lc-ROAD_PAD) u.y=lc-ROAD_PAD;
      if (u.y>lc+ROAD_PAD) u.y=lc+ROAD_PAD;
    }
  } else {
    if (u.y<Math.round(100*GEO)) u.y=Math.round(100*GEO);
    if (u.y>WORLD_H-Math.round(100*GEO)) u.y=WORLD_H-Math.round(100*GEO);
  }
}

// 大招释放策略门控：团战扎堆 / 残血英雄 / 英雄目标
function ultCastWarranted(u, tgt) {
  if (!tgt) return false;
  const isHero = !!tgt.isHero;
  const pct = tgt.hp/tgt.maxHp;
  let cluster = 0;
  game.units.forEach(o => { if (o.side!==u.side && o.hp>0 && Math.hypot(o.x-tgt.x,o.y-tgt.y)<AI_PARAMS.ultClusterRange) cluster++; });
  if (isHero && pct < AI_PARAMS.ultExecuteHeroPct) return true;  // 残血斩杀
  if (cluster >= AI_PARAMS.ultMinCluster) return true;          // 团战AOE
  if (isHero) return true;                                      // 优先以英雄为目标
  return false;                                                 // 不对单个小兵浪费大招
}

// 受控英雄主入口：think → 走位/攻击
function heroAIUpdate(u, dt, moveSpeed, atkSpd) {
  const def = UNIT_TYPES[u.type] || { color:'#fff' };
  heroAIThink(u, dt);
  // v14.14：AI 目标已被打死 → 本帧丢掉这个目标，让 AI 重新决策（避免对尸体挥刀）
  const _tgtNow = aiTargetNow(u);
  if (_tgtNow && ((_tgtNow.hp !== undefined && _tgtNow.hp <= 0) || _tgtNow.alive === false)) {
    aiSetTarget(u, null);
    u.currentTarget = null;
  }
  const tgt = aiTargetNow(u);
  u.atkTimer -= dt;
  if (u.animState==='attack'||u.animState==='cast') {
    u._animT=(u._animT||0)+dt;
    if (u._animT>0.25){ u.animState='walk'; u._animT=0; }
  }
  if (tgt && tgt!==u.currentTarget) { u.currentTarget=tgt; u.targetSwitchTimer=0.5; }
  if (!tgt) u.currentTarget=null;
  const tgtDist = tgt ? Math.hypot(tgt.x-u.x, tgt.y-u.y) : Infinity;
  const tgtRange = u.range + (tgt && tgt.type===undefined?20:0) + (u.type==='barbarian'?18:0);
  // v14.53 野蛮人攻击移动：主目标还在射程外时，先砍贴身的敌人（近战重甲不该从兵堆里穿过去）
  let _t = tgt, _tD = tgtDist, _tR = tgtRange;
  if (u.type==='barbarian' && tgt && _tD > _tR) {
    let near=null, nd=Infinity, ndq=Infinity;
    for (const o of game.units) {
      if (o.side===u.side || o.hp<=0 || o.isTower) continue;
      const d = Math.hypot(o.x-u.x, o.y-u.y);
      // v14.68r：距离比较先量化到 1e-4。同一数学距离在镜像坐标 (WORLD_W-x) 上算出来会差 1 ULP
      // （实测两侧 d-nd 分别 -0.000000000 / +0.000000000，同值反号），`d<nd` 于是只在单侧成立，
      // 等距并列各自挑一个 → R4/021j50 230.8 那个 46.824 HP 差就是这一口。
      const dq = Math.round(d * 1e4) / 1e4;
      if (d<=_tR && (!near || dq < ndq - 1e-9 || (Math.abs(dq - ndq) <= 1e-9 && selBetter(u, o, near, -dq, -ndq)))) { nd=d; ndq=dq; near=o; }
    }
    if (near) { _t = near; _tD = nd; }
  }
  if (_t && _tD<=_tR) {
    if (!u.firstAttackDone) { u.firstAttackDone=true; u.atkTimer=Math.min(u.atkTimer,0.3); }
    if (u.targetSwitchTimer<=0 && u.atkTimer<=0 && (u.whirlwindActive||0)<=0 && (u.arrowRainWaves||0)<=0) {
      if (u.burnStack && tgt.st) {
        tgt.st.burnStacks=(tgt.st.burnStacks||0)+1;
        tgt.st.burnDps=Math.max(tgt.st.burnDps||0, 5*tgt.st.burnStacks);
        tgt.st.burn=3;
      }
      if (game._mvTrace && (u.type==='paladin'||u.type==='fighter') && game.time > (game._stvA||106.15) && game.time < (game._stvB||106.35)) {
        console.error('ATKGO', +game.time.toFixed(2), u.side + '#' + u.type + 'r' + (u._ref===undefined?'-':u._ref),
          'firedOn=' + (_t ? ((_t.side||'?') + '#' + (_t._ref===undefined?'-':_t._ref) + '/' + (_t.type||'T')) : 'null'),
          'aiTgt=' + (u._aiTarget ? ((u._aiTarget.side||'?') + '#' + (u._aiTarget._ref===undefined?'-':u._aiTarget._ref)) : 'null'),
          'same=' + (_t === u._aiTarget ? 1 : 0), 'd=' + (+(_tD||0).toFixed(1)) + ' R=' + (+(_tR||0).toFixed(1)),
          'x0F=' + Math.round(u._x0F===undefined?u.x:u._x0F) + ' dx0F=' + Math.round((_t?(_t._x0F===undefined?_t.x:_t._x0F):0) - (u._x0F===undefined?u.x:u._x0F)));
      }
      doAttack(u,_t,def);
      u.atkTimer=1/atkSpd;
      u.animState = u.atkType==='magic' ? 'cast' : 'attack';
    }
  } else {
    applyHeroBehavior(u, dt, moveSpeed);
  }
  clampUnitPos(u);
}

