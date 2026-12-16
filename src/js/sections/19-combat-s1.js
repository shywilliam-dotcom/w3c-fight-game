// ===== v14.65 S1：顺序无关结算（批初快照 → 收集意图 → 按目标汇总 → 统一应用 → 批末判死 → 触发进下一批）=====
// 开关：game._simRes（SIM_RES.on 为默认值）。关掉即退回 v14.64 的"逐条即时扣血"。
const SIM_RES = { on: true, log: false };
// 镜像不变键：地图 180° 点对称，(x,y) ↔ (WORLD_W-x, WORLD_H-y)，两侧同型单位得到同一个键
// v14.67k：镜像不变身份。英雄=祭坛槽位号（两侧第 k 个槽位同号），小兵=出兵序号（两侧第 k 个兵同号）。
// 该字符串是 RNG 键的一部分，必须跨局换位后仍逐字相同——由 assertMirrorId 每帧守着。
function mirrorIdOf(u) {
  if (!u) return 'x';
  if (u.isHero) return 'h' + (u._slotKey === undefined ? -1 : u._slotKey);
  if (u.type === 'minion') return 'm' + (u._mk === undefined ? ('y' + Math.round(u.yOff || 0)) : u._mk);
  if (u.side === undefined && u.key !== undefined) return 'c' + u.key;   // 野区营地本身（不是野怪）
  if (u.isMonster) return 'g' + (u.campRef ? (u.campRef.key !== undefined ? u.campRef.key : (Math.round(u.campRef.x) + 'x' + Math.round(u.campRef.y))) : ('h' + Math.round(u.homeX || 0)));
  if (!u.type) return 't' + (u._tid || (u.isBase ? 'B' : ('L' + u.lane)));   // 塔（type 为 undefined）
  return 'x';
}
// v14.67k 长期守卫：帧初对每个单位检查"镜像位置上的那个单位 id 是否相同"。
// 只在 game._mirIdCheck 开启时跑（simtest 用 MIRRORID=1 打开），正常游玩零开销。
// 不通过 → MIRRORID_BAD，该局标 INVALID_RUN，与 MARKPEND_BAD 同级。
// v14.67k：候选并列时的稳定次序。距离/血量完全相等时，用镜像不变键做二级比较，
// 否则"谁先被数组遍历到"就决定谁挨打（实测 jit100 下两个 paladin 距离同为 31.402 → 侧偏）。
function tieKeyOf(o) {
  if (!o) return '~';
  return (o.type || o.kind || 'T') + '#' + (o.lane === undefined ? -1 : o.lane) + '#' + mirrorIdOf(o);
}
function tieWins(o, best) {
  return !best || tieKeyOf(o) < tieKeyOf(best);
}
// v14.67k-3：并列判定必须「双向对称容差」。精确相等不是镜像不变量——
// 我方算 hypot(a-b)、敌方算 hypot((W-a)-(W-b))，末位可能不同，
// 于是「并列」只在一侧成立，tie-break 只在一侧生效，直接破缺。
const D_EPS = 1e-4;    // 世界宽 7560，1e-4px 远小于任何有意义的位置差
const HP_EPS = 1e-6;   // 血量是整数与浮点混算，1e-6 足够区分真并列
function cmpEps(a, b, eps) { return (a < b - eps) ? -1 : ((a > b + eps) ? 1 : 0); }
// 距离更优？并列时用 tieKey 决胜；best 为空一律取
function betterByDist(d, o, bestD, best) {
  const c = cmpEps(d, bestD, D_EPS);
  if (c < 0) return true;
  if (c > 0) return false;
  return !best || tieKeyOf(o) < tieKeyOf(best);
}
// 血量更低更优？并列时用 tieKey；hp 必须读帧初（hpDec），不能读实时 o.hp
// v14.67k-5：dx 并列（dx===0）时不能用 `dx>0?1:-1`（恒取 -1，镜像局里变成
// 一侧前进一侧后退）。并列时按 side 前进方向决胜，这是镜像不变量。
function dirSignX(u, dx) { return dx > 0 ? 1 : (dx < 0 ? -1 : (u.side === 'my' ? 1 : -1)); }
function betterByHp(o, best) {
  if (!best) return true;
  const c = cmpEps(hpDec(o), hpDec(best), HP_EPS);
  if (c < 0) return true;
  if (c > 0) return false;
  return tieKeyOf(o) < tieKeyOf(best);
}

function assertMirrorId() {
  if (!game._mirIdCheck) return;
  const live = [];
  for (const u of game.units) if (!u._dead && !(u.hp <= 0)) live.push(u);
  const bucket = new Map();
  const bx = (u) => Math.round((u.side === 'enemy' ? (WORLD_W - u.x) : u.x) * 2) / 2;
  const kOf = (u) => (u.type || 'T') + '|' + Math.round(u.y * 2) + '|' + Math.round(bx(u) * 2);
  for (const u of live) if (u.side === 'enemy') {
    const k = kOf(u);
    const cur = bucket.get(k);
    if (cur) { cur.amb = true; cur.list.push(u); } else bucket.set(k, { u, amb: false, list: [u] });
  }
  let bad = 0;
  for (const u of live) {
    if (u.side !== 'my') continue;
    if (u._pending || !isTargetable0F(u)) continue;  // 出生帧单位尚无对峙方，跳过（由 markPending 守卫负责）
    const hit = bucket.get(kOf(u));
    if (!hit) continue;                               // 本就不对称的阵容（A vs B），无镜像配对不算违规
    if (hit.amb) continue;                            // 同型单位在 0.5px 内重叠 → 位置配对歧义，不判违规
    const m = hit.u;
    const a = mirrorIdOf(u), b = mirrorIdOf(m);
    if (a !== b) {
      bad++;
      if (bad <= 5) console.error('MIRRORID_BAD', u.type, 'my=' + a, 'enemy=' + b, 'x=' + Math.round(u.x), 'y=' + Math.round(u.y));
    }
  }
  if (bad) game._markBad = (game._markBad || 0) + 1;
}

// v14.68t：伤害批末级 tie-break —— 只由镜像不变字段派生（att/tgt 键 + 伤害量 + 有无 rawDmg），不含数组序
function _dmgTieHash(e) {
  const k = (e.att ? simMirrorKey(e.att) : '?') + '|' + (e.tgt ? simMirrorKey(e.tgt) : '?') + '|' +
            ((e.rawDmg === undefined) ? 'D' : ('Q' + Math.round(e.rawDmg * 1000)));
  let h = 0;
  for (let i = 0; i < k.length; i++) { h = (h * 31 + k.charCodeAt(i)) | 0; }
  return h;
}
function simMirrorKey(u) {
  if (!u || u.x === undefined || u.x === null) return 'X';
  // 本游戏是「左右镜像」（水平翻转）：(x,y) ↔ (WORLD_W-x, y)，y 与 lane 都不翻转
  // v14.66m：帧初坐标 + 5px 粗桶——1px 取整在 x=*.5 浮点边界会把镜像两侧劈成两把键
  const _px = (u._x0F === undefined ? u.x : u._x0F), _py = (u._y0F === undefined ? u.y : u._y0F);
  const rx = (u.side === 'enemy') ? Math.round((WORLD_W - _px) / 5) * 5 : Math.round(_px / 5) * 5;
  const ry = Math.round(_py / 5) * 5;
  // 加入与创建顺序无关的稳定身份字段，避免同位置多单位键碰撞造成的排序不稳定
  const kind = (u.kind || u.type || 'tower');
  const lane = (u.lane === undefined || u.lane === null) ? -1 : u.lane;
  const role = u.isHero ? 'H' : (u.type === 'minion' ? 'M' : 'U');
  // v14.66n：桶只做"同区段"，桶内用帧初精确坐标做二级决胜（桶边界撞键时不劈、不混）
  const pxP = Math.round(((u.side === 'enemy') ? (WORLD_W - _px) : _px) * 1000), pyP = Math.round(_py * 1000); // 帧初精确值，也已镜像
  // v14.67k：镜像不变身份进键。同槽位堆叠的同型单位（maxHp 与帧初坐标全同）此前会撞键，
  // simRnd 的 n 计数器于是按"调用顺序"分配随机值，把攻击遍历顺序泄进随机数（实测 99.8s 闪避翻转）。
  // 英雄用 _slotKey（祭坛槽位号，镜像一致），小兵用 _mk（出兵序号，镜像一致）。
  return kind + '#' + lane + '#' + role + '#' + Math.round(u.maxHp || 0) + '@' + rx + ',' + ry + '~' + pxP + ',' + pyP + '|id=' + mirrorIdOf(u);
}
// v14.69i：无坐标镜像身份键——供"哈希派生决策/随机"使用。
// 原实现用 simMirrorKey（含 5px 桶 + 千分位精确坐标）做哈希种子，坐标落在桶边界/
// 千分位边界时 1e-13 的浮点差会把镜像两侧劈成两把键 → 同帧同几何选出不同目标/不同随机值
// （R11/012j0@412：火箭突袭 ri my=0.6456 / en=0.8334 → 打不同目标）。
function simSeedKey(u) {
  if (!u) return 'X';
  const kind = (u.kind || u.type || 'tower');
  const lane = (u.lane === undefined || u.lane === null) ? -1 : u.lane;
  const role = u.isHero ? 'H' : (u.type === 'minion' ? 'M' : 'U');
  return kind + '#' + lane + '#' + role + '#' + Math.round(u.maxHp || 0) + '#' + mirrorIdOf(u);
}
// 排序用键：只用"镜像必然相等"的字段（坐标会有亚像素/抖动漂移，不能进排序键）
function simRankKey(t) {
  const kind = (t.kind || t.type || 'tower');
  const lane = (t.lane === undefined || t.lane === null) ? -1 : t.lane;
  const role = t.isHero ? 2 : (t.type === 'minion' ? 1 : 3);
  // 血量不入选（打击过程中会变，进排序键会让两侧顺序漂移）；位置按 15px 分桶做稳定区分
  // 建筑位置是静态的（镜像精确），拿来区分同路同型的三座塔；英雄位置会随时间漂移，不能进键
  const isBuilding = !t.isHero && t.type === undefined;
  let bx = '';
  if (isBuilding) {
    const rx = (t.side === 'enemy' && t.x !== undefined) ? (WORLD_W - t.x) : (t.x || 0);
    bx = '|' + Math.round(rx);
  }
  return role + '|' + kind + '|' + lane + '|' + (t.maxHp || 0) + bx;
}
// v14.65b 目标选择全序：基础分降序 → 镜像不变距离升序 → 稳定键升序 → 键派生随机
// v14.65p：决策期一律读帧初血量（_hp0F）。帧内治疗/回血是逐单位直写 hp，
// 后面的单位会读到"已回血"的值 → 两侧战绩表不同。决策只允许看帧初世界。
function hpDec(o) { if (!o) return 0; return (o._hp0F === undefined ? o.hp : o._hp0F); }
function selKeyOf(t) {
  if (!t) return 'X';
  return simRankKey(t) + '@' + Math.round(((t.hp || 0) / (t.maxHp || t.hp || 1)) * 1000);
}
function selBetter(u, a, b, fa, fb) {
  // v14.68v：分数比较必须带 epsilon。fa/fb 是浮点求和，两个"数学上完全等距/同分"的候选
  // 会因坐标镜像后的末位舍入差 ~1e-12 被判成"不等"，于是绕过距离/稳定键兜底，
  // 同一帧两侧各自朝噪声方向取反（812.8s：my 取 lane2 兵、enemy 取 lane0 兵）→ 镜像破缺。
  // 1e-9 远高于浮点噪声(实测 ~1e-12)、远低于任何有意义的分数差(参数最小刻度 0.01 量级)。
  if (Math.abs(fa - fb) > 1e-9) return fa > fb;
  const da = (a && a.x !== undefined && u.x !== undefined) ? Math.hypot(a.x - u.x, a.y - u.y) : 0;
  const db = (b && b.x !== undefined && u.x !== undefined) ? Math.hypot(b.x - u.x, b.y - u.y) : 0;
  if (Math.abs(da - db) > 0.01) return da < db;
  const ka = selKeyOf(a), kb = selKeyOf(b);
  if (ka === kb && game && game._mvTrace && game.time > 195.8 && game.time < 196.6) {
    console.error('KEYCLASH', +game.time.toFixed(1), 'u=' + simMirrorKey(u),
      'a=' + simMirrorKey(a) + ' rank=' + simRankKey(a) + ' x=' + Math.round(a.x) + ' hp=' + Math.round(a.hp),
      'b=' + simMirrorKey(b) + ' rank=' + simRankKey(b) + ' x=' + Math.round(b.x) + ' hp=' + Math.round(b.hp),
      'sameObj=' + (a === b));
  }
  if (ka !== kb) return ka < kb;
  const sa = simHash('sel|' + simSeedKey(u) + '|' + ka);
  const sb = simHash('sel|' + simSeedKey(u) + '|' + kb);
  return sa > sb;
}
function selPickBest(u, list, scoreFn) {
  let best = null, bs = -Infinity;
  for (const t of list) {
    if (!t) continue;
    const s = scoreFn(t);
    if (!best || selBetter(u, t, best, s, bs)) { best = t; bs = s; }
  }
  return { t: best, s: bs };
}
function simHash(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
// 键派生随机：不消耗全局 Math.random，不依赖数组顺序 / 创建 id
function simRnd(att, tgt, tag) {
  if (!game || !game._simRes) return Math.random();
  // 派生 key 绝不含 side（含 side 会让镜像两侧拿到不同随机值）
  const key = tag + '|' + simSeedKey(att) + '|' + simSeedKey(tgt);
  const sd = (att && att.side === 'enemy') ? 'enemy' : 'my';
  // v14.65e：计数器必须按 side 分开——派生 key 两侧完全相同，若共用计数器，
  // 后调用的那一侧必然拿到 n+1（实测 171.3 chain0：my n=1 v=0.91 / en n=2 v=0.13），
  // 随机值就劈叉了。按 side 各自从 1 开始计数，镜像两侧同 n → 同值。
  if (!game._simRngCnt) game._simRngCnt = Object.create(null);
  const ck = sd + '|' + key;
  const n = (game._simRngCnt[ck] = (game._simRngCnt[ck] || 0) + 1);
  // 对拍用（同样按 side 累加，用于核对两侧调用次数是否一致）
  if (!game._simRngBySide) game._simRngBySide = { my: Object.create(null), enemy: Object.create(null) };
  game._simRngBySide[sd][key] = (game._simRngBySide[sd][key] || 0) + 1;
  const _v = (simHash(key + '|' + (game._simTick || 0) + '|' + n) % 1000003) / 1000003;
  if (game._mvTrace && game.time > 175.4 && game.time < 175.7 && key.indexOf('crossbow') >= 0)
    console.error('RND', +game.time.toFixed(1), sd, tag, 'n=' + n, 'v=' + _v.toFixed(4), key.slice(0, 90));
  return _v;
}
// v14.65 对称：移动也走"收集意图 → 统一应用"，否则先处理的一侧先挪位置，另一侧按新位置决策
// v14.65k：绝对位置写入（瞬移回城等）也进帧末统一提交，避免"谁先遍历谁先瞬移"被同帧aiContext看到
function mvSet(u, x, y) {
  if (!game || !game._simRes) { u.x = x; u.y = y; return; }
  if (!game._mvSet) game._mvSet = new Map();
  game._mvSet.set(u, { x, y });
  if (game._mvTrace) { u._mvSetFlag = true; u._mvSetTo = x + ',' + y; }
}
function mvAdd(u, dx, dy) {
  if (game && globalThis.__MVP && (u.type === 'rocket' || u.type === 'skeleton') && ((game.time > 237.30 && game.time < 237.55) || (u.type === 'skeleton' && game.time > 236.55 && game.time < 236.75))) {
    const st = (new Error().stack || '').split('\n')[2] || '';
    const at = (st.match(/at ([^ ]+)/) || [])[1] || '?';
    console.error('MVP', +game.time.toFixed(2), u.side, 'x=' + u.x.toFixed(2), 'y=' + u.y.toFixed(2), 'dx=' + dx.toFixed(4), 'dy=' + dy.toFixed(4), 'at=' + at.replace(/[^A-Za-z0-9_:.]/g, ''));
  }
  if (!game || !game._simRes) { u.x += dx; u.y += dy; return; }
  if (!game._mvBuf) game._mvBuf = new Map();
  if (game._mvTrace) { u._mvSumX = (u._mvSumX || 0) + dx; u._mvSumY = (u._mvSumY || 0) + dy; }
  const b = game._mvBuf.get(u) || { x: 0, y: 0 };
  b.x += dx; b.y += dy;
  if (game._mvTrace) {
    const ln = (new Error().stack || '').split('\n')[2] || '';
    const at = (ln.match(/at ([^ ]+)/) || [])[1] || '?';
    (game._mvLog = game._mvLog || []).push({ side: u.side, type: u.type, dx: +dx.toFixed(2), dy: +dy.toFixed(2), at: Math.min(1,1) ? at.slice(0, 60) : '' });
    if (u.type === 'ice' || u.type === 'musketeer') {
      console.error('ICEADD', 'T=' + u.type, +game.time.toFixed(1), u.side + '#L' + (u.lane === undefined ? -1 : u.lane),
        'hpNow=' + Math.round(u.hp), 'hp0=' + Math.round(u._bhHp0Now || 0),
        'bh=' + (u._bhTagNow || '?'), 'dt=' + (+(u._bhDtNow || 0).toFixed(3)),
        'gx=' + Math.round(u._bhGxNow || 0), 'gy=' + Math.round(u._bhGyNow || 0), 'x0=' + Math.round(u._bhXNow || 0),
        'mv=' + dx.toFixed(2) + '/' + dy.toFixed(2), 'st=' + (u._aiState || '-'),
        'slow=' + (+((u.st && u.st.slow) || 0).toFixed(2)), 'spd=' + (+(u._bhSpdNow || 0).toFixed(1)));
    }
    if (u.type === 'paladin' && game.time > (game._mvpWinA || 81.0) && game.time < (game._mvpWinB || 82.5)) {
      const l2 = (new Error().stack || '').split('\n').slice(2, 5).join('|').replace(/\s+/g, ' ');
      console.error('MVPCALL', +game.time.toFixed(1), u.side + '#' + u.type + 'r' + (u._ref || -1), 'dx=' + (+dx.toFixed(2)) + ' dy=' + (+dy.toFixed(2)), 'stk=' + l2.slice(0, 190));
    }
    if (u.type === 'rocket' || u.type === 'ice' || u.type === 'musketeer') console.error('MVADD', 'sk=' + simMirrorKey(u), 'at=' + at, +game.time.toFixed(1), u.side, +dx.toFixed(2), +dy.toFixed(2), 'hp=' + Math.round(u.hp), 'ai=' + (u._aiState || '-'), 'stk=' + ((new Error().stack || '').split('\n').slice(2, 4).join('|').replace(/\s+/g, ' ')).slice(0, 130));
  }
  game._mvBuf.set(u, b);
}
function mvCommit() {
  if (!game || !game._simRes || !game._mvBuf) return;
  const rows = [];
  game._mvBuf.forEach((b, u) => {
    if (!b.x && !b.y) return;
    rows.push({ u, b, k: (typeof selKeyOf === 'function' ? selKeyOf(u) : '') });
  });
  if (game._mvTrace) (game._mvCommitLog = game._mvCommitLog || []).push(rows.map(r => r.u.side + ':' + (r.u.type || '?') + ':' + Math.round(r.b.x)));
  // 稳定键排序后应用：应用顺序与创建顺序无关，两侧镜像顺序一致
  rows.sort((p, q) => (p.k < q.k ? -1 : p.k > q.k ? 1 : 0));
  // v14.65d 镜像断言：同一镜相对的两侧位移归一后必须等量（dx 取反、dy 同向）
  if (game._mvTrace) {
    const pair = new Map();
    rows.forEach(r => {
      if (!r.u || !r.u.side) return;
      const k = (typeof simMirrorKey === 'function' ? simMirrorKey(r.u) : '');
      const ndx = (r.u.side === 'enemy' ? -r.b.x : r.b.x), ndy = r.b.y;
      const cur = pair.get(k) || { dx: [], dy: [], n: 0 };
      cur.dx.push(ndx); cur.dy.push(ndy); cur.n++;
      pair.set(k, cur);
    });
    pair.forEach((v, k) => {
      if (v.n === 2) {
        const ddx = v.dx[0] - v.dx[1], ddy = v.dy[0] - v.dy[1];
        if (Math.abs(ddx) > 1e-6 || Math.abs(ddy) > 1e-6) console.error('MVASYM', +game.time.toFixed(1), k, 'ddx=' + ddx.toFixed(3), 'ddy=' + ddy.toFixed(3));
      }
    });
  }
  for (const r of rows) {
    if (!r.u || r.u.hp === undefined || r.u.hp <= 0) continue;
    r.u.x += r.b.x; r.u.y += r.b.y;
    if (typeof clampUnitPos === 'function') clampUnitPos(r.u);
  }
  if (game._mvSet && game._mvSet.size) {
    const sets = [...game._mvSet.entries()].sort((a, b) => {
      const ka = (typeof simMirrorKey === 'function' ? simMirrorKey(a[0]) : ''), kb = (typeof simMirrorKey === 'function' ? simMirrorKey(b[0]) : '');
      return ka < kb ? -1 : (ka > kb ? 1 : 0);
    });
    for (const [u, p] of sets) {
      if (!u || u.hp === undefined || u.hp <= 0) continue;
      if (game._mvTrace) console.error('MVSET', +game.time.toFixed(1), u.side + '#' + u.type, 'sk=' + simMirrorKey(u), 'to=' + Math.round(p.x) + ',' + Math.round(p.y));
      u.x = p.x; u.y = p.y;
      if (typeof clampUnitPos === 'function') clampUnitPos(u);
    }
    game._mvSet.clear();
  }
  game._mvBuf.clear();
}
// 伤害只入账不落血：收集阶段所有读取的 hp 都是"批初快照"
function mchInit() { if (game && game._mchOn) game._mch = { chase: {}, fight: {}, ovk: {}, out: {} }; }
function simHurt(u, amt, att) {
  if (typeof v72OnHurt === 'function') v72OnHurt(u, att, amt);   // v14.72 只登记时间戳/反伤候选
  if (!u || !(amt > 0)) return;
  if (!isTargetable0F(u)) return;   // v14.67i 出生帧保护（DOT/直调路径）
  if (game && game._mvTrace && u.isHero && game.time > (game._hpWinA || 162.0) && game.time < (game._hpWinB || 162.4))
    console.error('HEROHURT', +game.time.toFixed(1), 'tgt=' + u.side + '#' + u.type + 'r' + (u._ref || -1),
      'hp' + Math.round(u.hp) + '/hp0' + Math.round(u._hp0F === undefined ? u.hp : u._hp0F), 'dmg=' + Math.round(amt),
      'from=' + (att ? (att.side + '#' + (att.type || att.kind || 'T') + 'r' + (att._ref || -1)) : 'null'), 'collect=' + !!game._simCollect);
  if (game && game._mvTrace && u.isHero && att && !att.isHero && game.time > 162.1 && game.time < 162.5)
    console.error('SCMATK', +game.time.toFixed(1), 'tgt=' + u.side + '#' + u.type + 'r' + (u._ref || -1),
      'hp' + Math.round(u.hp) + '/hp0' + Math.round(u._hp0F === undefined ? u.hp : u._hp0F), 'dmg=' + Math.round(amt),
      'from=' + att.side + '#' + att.type + 'r' + (att._ref || -1));
  if (game && game._mvTrace && u.type === 'rocket' && game.time > 50.7 && game.time < 51.4)
    console.error('HURT', +game.time.toFixed(1), u.side, '$' + Math.round(amt), 'from=' + (att ? (att.side + ':' + (att.type || att.kind || 'tower') + '@' + Math.round(att.x)) : 'null'), 'collect=' + !!game._simCollect);
  if (!(game && game._simRes && game._simCollect)) { u.hp -= amt; return; }
  if (game._dmgT) game._dmgT.push({ t: +game.time.toFixed(2), tgt: u, att: att || null, amt: +amt.toFixed(2) });
  let rec = game._simAgg.get(u);
  if (!rec) { rec = { dmg: 0, attDmg: new Map(), topAtt: null, topDmg: 0 }; game._simAgg.set(u, rec); }
  rec.dmg += amt;
  if (att) {
    const a = (rec.attDmg.get(att) || 0) + amt;
    rec.attDmg.set(att, a);
    if (a > rec.topDmg || (a === rec.topDmg && simHash(simSeedKey(att)) > simHash(simSeedKey(rec.topAtt)))) {
      rec.topDmg = a; rec.topAtt = att;
    }
  }
}
function simShieldGrant(tgt, amt) {
  if (!(game && game._simRes && game._simCollect)) { tgt.shield = Math.max(tgt.shield || 0, amt); return; }
  if (!game._simShield) game._simShield = new Map();
  game._simShield.set(tgt, Math.max(game._simShield.get(tgt) || 0, amt)); // 取 max
}
// —— v14.67b：即时伤害统一入队（电磁场/旋风/爆炸/火箭/溅射），消灭绕过批次的乱序来源 ——
function queueDmg(att, tgt, amt, def, force) {
  if (!isTargetable0F(tgt)) return;   // v14.67i 出生帧保护
  if (game && game._dmgBatch && (force || !att._batchResolving)) {
    game._dmgBatch.push({ att, tgt, def, rawDmg: amt, effIdx: game._dmgBatch.length });
    return;
  }
  applyDmg(att, tgt, amt, def);
}
// 按镜像键排序后逐个入队（同一天平的两侧得到同一顺序）
function queueDmgList(att, list, amtFn, def, force) {
  const arr = list.slice().sort((a, b) => { const ka = simMirrorKey(a), kb = simMirrorKey(b); return ka < kb ? -1 : (ka > kb ? 1 : 0); });
  arr.forEach(o => queueDmg(att, o, amtFn(o), def, force));
}
// —— statusQueue v1.2（v14.67e）：状态覆盖写入入批，帧末一次写；合并语义=与帧初取 max ——
function simStateSet(u, field, val) {
  if (!(game && game._simRes && game._simCollect)) { u.st[field] = Math.max(u.st[field] || 0, val); return; }
  if (!game._simStSet) game._simStSet = new Map();
  let rec = game._simStSet.get(u); if (!rec) { rec = Object.create(null); game._simStSet.set(u, rec); }
  rec[field] = Math.max(rec[field] || 0, val);
}
function simIceBlock(u, v) { simStateSet(u, 'iceBlock', v || 1); }
function simStun(u, v) { if (u && u.st) simStateSet(u, 'stun', v); } // 合并语义：取 max（更长的控制覆盖更短的）
// —— statusQueue v1.1（v14.67b）：护甲撕裂批内汇总 ——
function simArmorTear(tgt, amt) {
  if (!(game && game._simRes && game._simCollect)) { tgt.flatArmor = Math.max(-25, (tgt.flatArmor || 0) - amt); return; }
  if (!game._simTear) game._simTear = new Map();
  game._simTear.set(tgt, (game._simTear.get(tgt) || 0) + amt); // 多来源求和，下限按总和在写入时夹 -25
}
function simTearOf(tgt) { return (game && game._simTear && game._simTear.get(tgt)) ? game._simTear.get(tgt) : 0; }
// —— timerQueue（v14.74a）：帧内只登记到期事件，批末按稳定键提交；到期恢复与 statusQueue 同批 ——
function timerQueueEvent(u, ev) {
  if (!(game && game._simRes && u)) return false;
  if (!game._timerEv) game._timerEv = new Map();
  const rec = game._timerEv.get(u) || Object.create(null);
  rec[ev] = true;
  game._timerEv.set(u, rec);
  return true;
}
// 计时器数值写入（如护甲撕裂重置为 5s）：帧内取 max 入批，批末一次写
function timerQueueSet(u, field, val) {
  if (!(game && game._simRes && u && u.st)) { if (u && u.st) u.st[field] = Math.max(u.st[field] || 0, val); return; }
  if (!game._timerSet) game._timerSet = new Map();
  const rec = game._timerSet.get(u) || Object.create(null);
  rec[field] = Math.max(rec[field] || 0, val);
  game._timerSet.set(u, rec);
}
function commitTimerEvents() {
  const ev = game._timerEv; game._timerEv = null;
  const tset = game._timerSet; game._timerSet = null;
  const rows = [];
  if (ev) ev.forEach((rec, u) => { if (u) rows.push([u, rec, null]); });
  if (tset) tset.forEach((rec, u) => {
    if (!u) return;
    const hit = rows.find(r => r[0] === u);
    if (hit) hit[2] = rec; else rows.push([u, null, rec]);
  });
  if (!rows.length) return;
  rows.sort((a, b) => {
    const ka = selKeyOf(a[0]), kb = selKeyOf(b[0]);
    return ka < kb ? -1 : (ka > kb ? 1 : 0);
  });
  rows.forEach(([u, rec, set]) => {
    if (set) for (const f of Object.keys(set)) u.st[f] = Math.max(u.st[f] || 0, set[f]);
    if (!rec) return;
    // 护甲撕裂到期：恢复基础护甲，同时通知 statusQueue 本帧 tear 不再叠加
    if (rec.armor) { u.flatArmor = u.baseArmor || 0; u._armorExpiredF = true; }
  });
}
// —— 反击批内结算（v14.67b）：候选先收集，帧末按"被反击者稳定键 → 攻击者镜像键最小"统一触发 ——
function settleCounterBuf() {
  const buf = game._cntBuf; game._cntBuf = null;
  if (!buf || !buf.length) return;
  const byMap = new Map();
  buf.forEach(e => { const a = byMap.get(e.by) || []; a.push(e); byMap.set(e.by, a); });
  const rows = []; byMap.forEach((list, by) => rows.push([by, list]));
  rows.sort((p, q) => { const ka = selKeyOf(p[0]), kb = selKeyOf(q[0]); return ka < kb ? -1 : (ka > kb ? 1 : 0); });
  const _cntS = game._cntT ? game._cntT : null;
  if (_cntS) game._cntT.push({ ph: 'S0', t: game.time, rows: rows.map(([by, list]) => ({ by, n: list.length, ons: list.map(x => [x.on, x._ord]) })) });
  rows.forEach(([by, list]) => {
    const _rec = _cntS ? { ph: 'S1', t: game.time, by, n: list.length, ons: list.map(x => [x.on, x._ord]),
      cd0: +stF0(by, 'counterCD').toFixed(3), cdLive: +((by.counterCD || 0)).toFixed(3),
      byHp0: +stF0(by, 'hp').toFixed(2), byHpLive: +by.hp.toFixed(2), sortedFirst: null, fired: false, reason: '' } : null;
    if (_rec) game._cntT.push(_rec);
    if (!by || by.hp <= 0) { if (_rec) _rec.reason = 'byDeadLive'; return; }
    if (stF0(by, 'counterCD') > 0) { if (_rec) _rec.reason = 'cd0>0'; return; }
    list.sort((p, q) => { const ka = simMirrorKey(p.on), kb = simMirrorKey(q.on); return ka < kb ? -1 : (ka > kb ? 1 : 0); });
    const e = list[0];                                 // 取攻击者镜像键最小者，而非遍历到的第一个
    if (_rec) _rec.sortedFirst = e.on;
    if (!e.on || e.on.hp <= 0) { if (_rec) _rec.reason = 'onDeadLive'; return; }
    if (_rec) _rec.fired = true;
    by.counterCD = 1;                                  // 计时器写入
    e.on._beingCountered = true;                       // 同栈守卫：抑制被反击者闪避
    spawnProj(by, e.on, '#FF6B9D');
    applyDmg(by, e.on, e.dmg, e.def);                  // 嵌套伤害走 simHurt 入账，不直接改 hp
    e.on._beingCountered = false;
  });
}
// 批末：汇总扣血 → 判死 → 触发进下一批（狂暴/击杀收益在这里统一结算）
function simSettle() {
  const agg = game._simAgg; game._simAgg = null;
  // v14.74a：timerQueue 到期事件先于伤害落账（批末唯一提交点）
  commitTimerEvents();
  if (!agg) return;
  const died = [];
  const rows = [];
  agg.forEach((rec, u) => rows.push([u, rec]));
  rows.sort((a, b) => {
    const ka = (typeof selKeyOf === 'function' ? selKeyOf(a[0]) : ''), kb = (typeof selKeyOf === 'function' ? selKeyOf(b[0]) : '');
    return ka < kb ? -1 : (ka > kb ? 1 : 0);
  });
  rows.forEach(([u, rec]) => {
    if (!u || u.hp === undefined) return;
    const _dp = game._dmgS ? { t: +game.time.toFixed(2), tgt: u, dmg: +rec.dmg.toFixed(2), hp0: +u.hp.toFixed(2),
      atts: rec.attDmg ? [...rec.attDmg.entries()].map(([a, v]) => [a, +v.toFixed(2)]) : [], hp1: null } : null;
    if (_dp) game._dmgS.push(_dp);
    let dmg = rec.dmg;
    if (game._mvTrace && game.time > (game._atkA||106.2) && game.time < (game._atkB||106.4) && u.isHero) {
      const src = rec.attDmg ? [...rec.attDmg.entries()].map(([a,v]) => (a?(a.side+'#'+(a._ref===undefined?'-':a._ref)+'/'+(a.type||'?')):'?')+':'+Math.round(v)).join(',') : '-';
      console.error('SETTLE', +game.time.toFixed(2), (u.side||'?') + '#' + (u._ref===undefined?'-':u._ref) + '/' + (u.type||'?'),
        'dmg=' + (+rec.dmg.toFixed(1)) + ' hb=' + Math.round(u.hp), 'src=[' + src + ']', 'top=' + (rec.topAtt ? (rec.topAtt.side+'#'+(rec.topAtt._ref===undefined?'-':rec.topAtt._ref)+'/'+(rec.topAtt.type||'?')) : '-'));
    }
  // statusQueue v1：护盾统一结算（帧初 shield 与本帧授予取 max，先吸收再写回）
    if (u.shield !== undefined) {
      const _grant = (game._simShield && game._simShield.get(u)) || 0;
      const _sh0 = Math.max(stF0(u, 'shield'), _grant);
      let _shLeft = _sh0;
      if (_sh0 > 0 && dmg > 0) { const ab = Math.min(_sh0, dmg); dmg -= ab; _shLeft = _sh0 - ab; }
      u.shield = _shLeft;
    }
    if (dmg > 0) {
      if (game._mch && u.hp < dmg) {   // v14.67j 机制指标：过量伤害（按攻击者类型记）
        const k0 = (rec.topAtt && rec.topAtt.type) || 'tower';
        game._mch.ovk[k0] = (game._mch.ovk[k0] || 0) + (dmg - u.hp);
      }
      u.hp -= dmg;
      if (rec.topAtt) u._lastHitBy = rec.topAtt;
      if (u.x !== undefined && u.y !== undefined) {
        u._hitFlash = 0.12;
        if (dmg > 0.5) addDamageNum(u.x, u.y - 30, dmg, false, false, (rec.topAtt && rec.topAtt.side==='my') ? '#FFD54F' : '#FF8A80');
      }
    }
    if (_dp) _dp.hp1 = +u.hp.toFixed(2);
    if (u.hp <= 0 && u.alive !== false) { if (game._mchTrace && u._deathT === undefined) u._deathT = +game.time.toFixed(2); died.push([u, rec.topAtt]); }
  });
  // statusQueue v1.2：状态覆盖写入批末一次写（与帧初取 max，再由计时器自然递减）
  const stq = game._simStSet;
  if (stq && stq.size) {
    const srows = []; stq.forEach((q, u2) => { if (u2 && u2.st) srows.push([u2, q]); });
    srows.sort((a, b) => { const ka = selKeyOf(a[0]), kb = selKeyOf(b[0]); return ka < kb ? -1 : (ka > kb ? 1 : 0); });
    srows.forEach(([u2, q]) => {
      if (q.iceBlock !== undefined) u2.st.iceBlock = Math.max(stF0(u2, 'iceBlock'), q.iceBlock);
      if (q.stun !== undefined) u2.st.stun = Math.max(stF0(u2, 'stun'), q.stun);
      // v14.74a：statusQueue 扩到控场类覆盖写入，统一 max 合并
      if (q.slow !== undefined) u2.st.slow = Math.max(u2.st.slow || 0, q.slow);
      if (q.vulnerable !== undefined) u2.st.vulnerable = Math.max(u2.st.vulnerable || 0, q.vulnerable);
      if (q.polymorphed !== undefined) u2.st.polymorphed = Math.max(u2.st.polymorphed || 0, q.polymorphed);
    });
  }
  // v14.67b：护甲撕裂批末一次写入（帧初基值 + 本帧求和，总和下限 -25）
  const tear = game._simTear;
  if (tear && tear.size) {
    const trows = []; tear.forEach((amt, u) => { if (u && u.flatArmor !== undefined && !u._armorExpiredF) trows.push([u, amt]); });
    trows.sort((a, b) => { const ka = selKeyOf(a[0]), kb = selKeyOf(b[0]); return ka < kb ? -1 : (ka > kb ? 1 : 0); });
    trows.forEach(([u, amt]) => { u.flatArmor = Math.max(-25, stF0(u, 'flatArmor') - amt); });
  }
  if (game._mvTrace) {
    agg.forEach((rec, u) => {
      if (u && u.type === 'rocket' && game.time > 50.7 && game.time < 51.4) {
        const parts = []; if (rec.attDmg) rec.attDmg.forEach((v, a) => parts.push((a.side || '?') + ':' + (a.type || a.kind || '?') + '@' + Math.round(a.x) + '=' + Math.round(v)));
        console.error('SETTLE', +game.time.toFixed(1), u.side, 'dmg=' + Math.round(rec.dmg), 'parts=[' + parts.join(',') + ']');
      }
    });
  }
  for (let i = 0; i < died.length; i++) {
    const u = died[i][0], att = died[i][1];
    AudioKit.play('kill');
    if (att && att.hp > 0) barbarianRampage(att);
    if (att) onKillUnit(att, u);
  }
  // v14.69i：反补统计批末统一收口（同帧有跨阵营击杀者则让位，收益归跨阵营方）
  agg.forEach((rec, u) => {
    if (u && u._killDenyAtt) {
      if (!u._killSettled) aiStat(u.side, 'deny');
      u._killDenyAtt = null;
    }
  });
}

