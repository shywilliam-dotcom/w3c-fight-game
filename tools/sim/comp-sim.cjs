#!/usr/bin/env node
/*
 * comp-sim.js — 「经济无限」终局对拍（C 方案：团战 + 推塔混合）
 *
 * 场景定义：双方各 12 个满配英雄（Lv10 + 已转职 2 次），无小兵、无经济（AI 金币恒为 0），
 *          直接在同一张地图上打团 + 推塔。
 * 胜负：拆掉对方基地 OR 对方 12 人全灭（关闭复活）。超时判平。
 *
 * 用法:
 *   node ai-sim/comp-sim.js <html> --n=60 --cap=300 --out=comp-ft.json
 *   node ai-sim/comp-sim.js <html> --smoke
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const OUT_ROOT = process.env.COMP_OUT_ROOT || 'ai-sim';
function outPathOf(rel){ fs.mkdirSync(OUT_ROOT,{recursive:true}); return path.join(OUT_ROOT, rel); }

const args = process.argv.slice(2);
const htmlPath = args.find(a => /\.html?$/i.test(a)) || 'tower-defense-demo.html';
const N = +(args.find(a => a.startsWith('--n=')) || '').split('=')[1] || 60;
const CAP = +(args.find(a => a.startsWith('--cap=')) || '').split('=')[1] || 300;
const OUT = (args.find(a => a.startsWith('--out=')) || '').split('=')[1] || 'comp-ft.json';
const SEED0 = +(args.find(a => a.startsWith('--seed=')) || '').split('=')[1] || 1;
const SMOKE = args.includes('--smoke');
const COMPARG2 = (args.find(a => a.startsWith('--comp=')) || '').split('=')[1];
const COMPB = (args.find(a => a.startsWith('--compb=')) || '').split('=')[1];
const MATRIX = +(args.find(a => a.startsWith('--matrix=')) || '').split('=')[1] || 0;
const REPS = +(args.find(a => a.startsWith('--reps=')) || '').split('=')[1] || 3;
const LMAPARG = (args.find(a => a.startsWith('--lanemap=')) || '').split('=')[1];
const MIRID = args.includes('--miridcheck');            // 帧内自镜像比对（仅 A=B 恒等局有效）
// HP2188（第七刀探针，只读）：逐帧抓 ice 英雄的 hp/shield/状态，两侧对齐，首个 dhp!=0 的帧
// 打印该帧全部 _dmgT 事件 + 前 11 帧环。门控：HP2188=h11 / h11,h9 / all
const HP2188 = process.env.HP2188 || null;
const HP2188_KEYS = HP2188 ? String(HP2188).split(',') : null;            // 帧内自镜像比对（仅 A=B 恒等局有效）
const MID_XTOL = +((args.find(a => a.startsWith('--midxtol=')) || '--midxtol=0.02').split('=')[1]);
const MID_HTOL = +((args.find(a => a.startsWith('--midhtol=')) || '--midhtol=0.1').split('=')[1]);
const LMAP = LMAPARG ? LMAPARG.split(',').map(Number) : null;   // R1 场景置换：把 placed%3 映射成另一条路
const JIT = +((args.find(a => a.startsWith('--jit=')) || '').split('=')[1] || 0); // R2 出生点抖动（双侧同值，镜像安全）
const WAVES = args.includes('--waves');
const TP = args.includes('--tprobe');
const FRAMEOUT = (args.find(a => a.startsWith('--frameout=')) || '').split('=')[1];
const UTRACE = (args.find(a => a.startsWith('--unittrace=')) || '').split('=')[1];   // from,to 秒
const [UT_FROM, UT_TO] = UTRACE ? UTRACE.split(',').map(Number) : [0, 0];
const XTRACE = (args.find(a => a.startsWith('--xtrace=')) || '').split('=')[1];
const [XT_FROM, XT_TO] = XTRACE ? XTRACE.split(',').map(Number) : [0, 0];
const DPROBE = (args.find(a => a.startsWith('--dmgprobe=')) || '').split('=')[1];
const [DP_FROM, DP_TO] = DPROBE ? DPROBE.split(',').map(Number) : [0, 0];
const UIDASSERT = args.includes('--uidassert');
const W_ = 7560;   // 塔前门限探针：首触塔/首进塔射程/首拆塔
const FIXCOMP = COMPARG2 ? COMPARG2.split(',') : null;

function makeCtx() {
  return new Proxy({}, {
    get(t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient')
        return () => ({ addColorStop: () => {} });
      if (k === 'createPattern') return () => null;
      return () => ({});
    }
  });
}
function makeEl() {
  return { style: {}, textContent: '', innerHTML: '', onclick: null, width: 1200, height: 720,
    addEventListener: () => {}, getContext: () => makeCtx(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 720 }), toDataURL: () => 'data:,' };
}
function buildSandbox() {
  const canvasEl = makeEl(); const docEls = {};
  const sb = { console, setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: () => {},
    document: { getElementById: (id) => { if (id === 'gameCanvas') return canvasEl; if (!docEls[id]) docEls[id] = makeEl(); return docEls[id]; },
      addEventListener: () => {}, createElement: () => makeEl(), body: { insertAdjacentHTML: () => {}, appendChild: () => {} } },
    window: {}, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    Image: function () { this.onload = null; this.onerror = null; this.complete = false; this.naturalWidth = 100; this.naturalHeight = 100; },
  };
  sb.window = sb; sb.innerWidth = 1200; sb.innerHeight = 720; sb.addEventListener = () => {};
  return sb;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function extractScript(h) {
  const re = /<script[^]*?>([\s\S]*?)<\/script>/g; const p = []; let m;
  while ((m = re.exec(h)) !== null) p.push(m[1]);
  return p.join('\n;\n');
}

const SRC = extractScript(fs.readFileSync(htmlPath, 'utf8'));

// 终局候选兵种（全部为已转职的二级兵）
const FINAL = ['barbarian','paladin','fighter','musketeer','ranger','crossbow','arcane','ice','fire','rocket','tesla','siege'];
const ROLE_OF = k => k==='barbarian'||k==='paladin'||k==='fighter' ? 'tank'
  : (k==='rocket'||k==='tesla'||k==='siege') ? 'siege'
  : (k==='ice'||k==='arcane') ? 'ctrl' : 'dps';

function sampleComp(rnd) {
  // 结构化采样：必带 1 前排 + 1 拆塔，单兵种最多 3 个，其余随机
  const comp = [];
  const pick = () => FINAL[Math.floor(rnd() * FINAL.length)];
  while (comp.length < 12) {
    let t = pick();
    if (comp.filter(x => x === t).length >= 3) continue;
    comp.push(t);
  }
  if (!comp.some(t => ROLE_OF(t) === 'tank')) comp[0] = 'paladin';
  if (!comp.some(t => ROLE_OF(t) === 'siege')) comp[11] = 'siege';
  return comp;
}

function runOne(compA, compB, seed) {
  const sb = buildSandbox();
  sb.__rnd = mulberry32(seed);
  if (process.env.MVP) sb.__MVP = true;
  if (process.env.CDIFF) sb.__CDIFF = process.env.CDIFF.split(',').map(Number);
  if (process.env.WWD) sb.__WWD = true;
  if (process.env.ATK78) sb.__ATK78 = process.env.ATK78.split(',').map(Number);
  if (process.env.MV812) sb.__MV812 = process.env.MV812.split(',').map(Number);
  if (process.env.ARM) sb.__ARM = process.env.ARM.split(',').map(Number);
  if (process.env.HP2188STK) sb.__HP2188STK = String(process.env.HP2188STK).split(',').map(Number);
  if (process.env.DAON) sb.__DAON = true;
  if (process.env.UUON) sb.__UUON = true;
  if (process.env.DAF) sb.__DAF = true;
  if (process.env.QON) sb.__QON = true;
  if (process.env.S21) sb.__S21 = true;
  if (process.env.APL) sb.__APL = true;
  if (process.env.BATCHD) sb.__BATCHD = process.env.BATCHD.split(',').map(Number);
  if (process.env.SSDIFF) sb.__SSDIFF = process.env.SSDIFF.split(',').map(Number);
  if (process.env.D3OFF) sb.__D3OFF = String(process.env.D3OFF);
  // §53.3 / §55：uid「创建时刻按镜像不变量分配」（side:type#k，k=本侧该类型第 k 次创建）。
  // 旧法 lazy 编号按首次观测顺序递增 ⇒ AB(enemy) 与 BA(my) 同一部队 N 不同 ⇒ mirror-diff 静默跳过。
  const UID = new WeakMap(); const uidN = Object.create(null); const uidList = [];
  const assignUid = (u) => {
    if (!u || typeof u !== 'object' || UID.has(u)) return;
    const k = (u.side || '?') + ':' + (u.type || u.kind || 'T');
    uidN[k] = (uidN[k] || 0) + 1;
    UID.set(u, k + '#' + uidN[k]); uidList.push(u);
  };
  sb.__uidAssign = assignUid;
  const ctx = vm.createContext(sb);
  vm.runInContext('Math.random = __rnd;', ctx, { filename: 'seed.js' });
  vm.runInContext(SRC + `
;globalThis.__api = { get game(){return game;}, initGame:initGame, update:update,
  spawnHero:spawnHero, mchInit:mchInit, get UNIT_TYPES(){return UNIT_TYPES;}, get LANE_Y(){return LANE_Y;} };`, ctx, { filename: 'game.js' });
  const api = sb.__api;
  // 数组每帧会被 game.units = filter(...) 换新，实例级 patch 会被冲掉 ⇒ 在上下文里包 Array.prototype.push，
  // 只对「带 side 且带 type/kind/isHero」的单位对象挂号，其余 push 原样放行。
  vm.runInContext(`;(function(){ const raw = Array.prototype.push;
    Array.prototype.push = function (...its) {
      for (const u of its) {
        if (u && typeof u === 'object' && u.side && (u.type || u.kind || u.isHero)) {
          try { __uidAssign(u); } catch (e) {}
        }
      }
      return raw.apply(this, its);
    };
  })();`, ctx, { filename: 'uid.js' });

  api.initGame();
  const game = api.game;

  // 关掉小兵、关掉经济、关掉复活与买兵
  if (!WAVES) vm.runInContext(`
    spawnMinion = function(){};
    aiPickRevive = function(){ return null; };
    aiPickBasicType = function(){ return null; };
    aiPickTransform = function(){ return null; };
  `, ctx, { filename: 'freeze.js' });

  game.started = true; game._watchMode = true; game.prepTime = 0;
  // v14.66n：与 simtest strict 对齐——营地/野怪不镜像，镜像局必须关掉，否则测成"打野路线差异"
  game.camps = [];
  game.units = game.units.filter(u => !u.isMonster);
  if (args.includes('--hashorder')) game._hashFixed = true;
  if (args.includes('--revfixed')) game._revFixed = true;
  if (args.includes('--altfixed')) game._altFixed = true;
  if (!WAVES) { game.aiGold.my = 0; game.aiGold.enemy = 0; }
  if (args.includes('--mch')) { game._mchOn = true; api.mchInit(); }
  if (args.includes('--dumpunits')) game._mchTrace = true;

  const LANE_Y = api.LANE_Y;
  let _hp0sum = 0;   // 实际开局总血量（含等级/转职缩放），用于设计值 vs 实际值核对
  for (const [side, comp] of (args.includes('--revspawn') ? [['enemy', compB], ['my', compA]] : [['my', compA], ['enemy', compB]])) {
    const altars = game.altars.filter(a => a.side === side);
    let placed = 0;
    for (const altar of altars) {
      for (let si = 0; si < altar.slots.length && placed < comp.length; si++) {
        const slot = altar.slots[si];
        slot.unlocked = true;
        slot.state = 'dead';
        slot.unitType = comp[placed];
        slot.heroLevel = 10;
        slot.transformCount = 2;
        slot.lane = LMAP ? LMAP[placed % 3] : (placed % 3);
        const u = api.spawnHero(altar, si);
        if (u) {
          u.level = 10; u.expToNext = 1e9;
          const off = 90 + (placed % 4) * 25; // v14.66n：与 simtest 同式（原式敌方 -90+25k 不镜像）
          u.y = LANE_Y[slot.lane]; u.x = altar.x + (side === 'my' ? (off + JIT) : -(off + JIT));
        }
        placed++;
      }
      if (placed >= comp.length) break;
    }
  }
  // --notowers：纯英雄对拍（去掉所有非基地塔，只留基地作胜负判定）
  // 理由：comp-sim 关掉了小兵，而英雄 AI 的进/出塔门限以「兵线数」为条件；
  //       无小兵 ⇒ mustExit 恒真 + 塔前死区，两军永远打不到一起（见 docs 第 24 节）。
  if (args.includes('--notowers')) {
    let killed = 0;
    for (const t of game.towers) { if (!t.isBase && t.alive) { t.alive = false; t.hp = 0; killed++; } }
    game._noTowerSim = killed;
  }
  _hp0sum = game.units.filter(u => u.isHero && u.hp > 0).reduce((a, u) => a + (u.maxHp || u.hp), 0);
  sb.__REALGAME = game;   // 真实局对象标记：干跑 pass 拿到的是 d.game，判等即暴露
  if (process.env.MVA) game._mvTrace = true;
  if (process.env.MVF) sb.__MVF = true;   // 打开内置 MVASYM/MVSET/MVADD 诊断（只读）

  // ---- HP2188 探针（只读；不参与任何选择/结算） ----
  const _h2188_prev = new Map(); const _h2188_ring = []; const _h2188_flag = new Set();
  const _h2188_side = (u) => (u.isHero && u.type === 'ice') ? ('h' + (u._slotKey === undefined ? 'x' : u._slotKey)) : null;
  const _h2188_pass = (s) => HP2188_KEYS && (HP2188_KEYS.indexOf('all') >= 0 || HP2188_KEYS.indexOf(s) >= 0);
  const _h2188_nm = (o) => (o ? ((o.side || '?') + ':' + (o.type || 'T') + '@' + (o.isHero ? ('h' + (o._slotKey === undefined ? 'x' : o._slotKey)) : (o.type === 'minion' ? ('m' + (o._mk === undefined ? 'x' : o._mk)) : (o.type || 'T')))) : 'null');
  const hp2188Pre = () => {
    _h2188_prev.clear();
    for (const u of game.units) { const s = _h2188_side(u); if (!s || !_h2188_pass(s)) continue;
      _h2188_prev.set(u.side + ':' + s, { hp: u.hp, sh: u.shield || 0 }); }
  };
  const hp2188Post = () => {
    const ev = (game._dmgT || []).map(e => ({ tgt: _h2188_nm(e.tgt), att: _h2188_nm(e.att), amt: e.amt }));
    const rows = [];
    for (const u of game.units) { const s = _h2188_side(u); if (!s || !_h2188_pass(s)) continue;
      const k = u.side + ':' + s, p0 = _h2188_prev.get(k) || { hp: u.hp, sh: 0 };
      const st = u.st ? ['iceBlock','burn','poison','vulnerable','stun','slow'].map(f => f + '=' + (+(u.st[f] || 0)).toFixed(2)).join(' ') : '-';
      rows.push({ k, s, u, hp: u.hp, sh: u.shield || 0, d: u.hp - p0.hp, ds: (u.shield || 0) - p0.sh, st }); }
    const asp = (x) => x && (x.dev !== undefined ? +x.dev.toFixed(6) : x);
    const t = +game.time.toFixed(2);
    _h2188_ring.push({ t, hp: rows.map(r => [r.k, +r.hp.toFixed(4), +r.d.toFixed(4), +r.sh.toFixed(2)]),
                       ev: ev.filter(e => /@h/.test(e.tgt) || /@h/.test(e.att)) });
    if (_h2188_ring.length > 12) _h2188_ring.shift();
    const by = new Map();
    for (const r of rows) { const sd = r.k.split(':')[0]; const o = by.get(r.s) || {}; o[sd] = r; by.set(r.s, o); }
    for (const [s, o] of by) {
      const a = o.my, b = o.enemy; if (!a || !b) continue;
      const dh = a.hp - b.hp;
      if (Math.abs(dh) > 1e-6 && !_h2188_flag.has(s)) {
        _h2188_flag.add(s);
        console.log('H2188_HIT t=' + t + ' slot=' + s + ' dhp=' + dh.toFixed(6) +
                    ' dThisFrame my=' + a.d.toFixed(4) + ' en=' + b.d.toFixed(4));
        const _fu = (r) => { const u = r.u; if (!u) return { hp: +r.hp.toFixed(4) };
          return { hp: +u.hp.toFixed(4), d: +r.d.toFixed(4), atk: +(u.atk || 0).toFixed(3), dbl: u.doubleAttack || 0, dblS: u.doubleStrike || 0,
                   crit: u.crit || u.critChance || 0, spd: +(u.atkSpeed || 0).toFixed(3), atkT: +(u._atkTimer === undefined ? -1 : u._atkTimer).toFixed(3),
                   range: u.range, buff: +(u.atkBuff || 0).toFixed(3), st: r.st }; };
        console.log('H2188_NOW ' + JSON.stringify({ my: _fu(a), en: _fu(b) }));
        const _dup = game.units.length - new Set(game.units).size;
        console.log('H2188_DUP units=' + game.units.length + ' dup=' + _dup);
        console.log('H2188_MK544 ' + JSON.stringify(game.units.filter(o => o._mk === 544)
          .map(o => ({ side: o.side, type: o.type, x: +o.x.toFixed(1), y: +o.y.toFixed(1), hp: +o.hp.toFixed(1), lane: o.lane }))));
        console.log('H2188_H9 ' + JSON.stringify(game.units.filter(o => o.type === 'ice' && o.isHero && o._slotKey === 9)
          .map(o => ({ side: o.side, x: +o.x.toFixed(1), y: +o.y.toFixed(1), hp: +o.hp.toFixed(1), lane: o.lane }))));
        console.log('H2188_EV ' + JSON.stringify(ev.filter(e => (e.tgt || '').endsWith('@' + s) || (e.att || '').endsWith('@' + s))));
        for (const rr of _h2188_ring) console.log('H2188_RING ' + JSON.stringify(rr));
        if (process.env.HP2188_STOP) { game.gameOver = true; break; }
      }
    }
  };

  const DT = 0.1; let frames = 0;
  let wipeSide = null, wipeT = null, miridFirst = null;
  if (args.includes('--tpdbg')) console.error('T0', JSON.stringify(game.towers.filter(x=>!x.isBase).map(x=>({s:x.side,al:x.alive,hp:Math.round(x.hp),mx:Math.round(x.maxHp),x:Math.round(x.x),y:Math.round(x.y),r:Math.round(x.range)}))));
  const fLines = [];
  let uidBadLogged = false, uidOkLogged = false;
  const uidOf = (u) => { if (UID.has(u)) return UID.get(u);
      assignUid(u); return UID.get(u) + '!'; };   // '!' = 创建时漏挂，属异常，见 xtrace
  const snap = () => {
    const g = game;
    const mk = (sd) => {
      const hs = g.units.filter(u => u.isHero && u.side === sd);
      const tb = g.towers.find(t => t.side === sd && t.isBase);
      return {
        hp: Math.round(hs.reduce((a, u) => a + Math.max(0, u.hp), 0)),
        alive: hs.filter(u => u.hp > 0).length,
        tower: g.towers.filter(t => t.side === sd && !t.isBase && t.alive).length,
        base: Math.round(Math.max(0, tb ? tb.hp : 0)),
        gold: Math.round(g.aiGold[sd] || 0),
        superLv: Object.values((g.superBuff && g.superBuff[sd]) || {}).reduce((a, b) => a + b, 0),
        rev: hs.filter(u => u.hp <= 0).length,
      };
    };
    return { t: +g.time.toFixed(1), my: mk('my'), en: mk('enemy') };
  };
  const tp = { eHit:null, mHit:null, eHero:null, mHero:null, eMin:null, mMin:null, eDown:null, mDown:null, eDown3:null, eDown6:null, eDown10:null, mDown3:null, mDown6:null, mDown10:null };
  const d2 = (u, w) => { const dx = u.x - w.x, dy = u.y - w.y; return dx*dx + dy*dy; };
  const startTowers = {
    my: game.towers.filter(t => t.side === 'my').length,
    enemy: game.towers.filter(t => t.side === 'enemy').length,
  };
  while (!game.gameOver && game.time < CAP) {
    if (!WAVES) { game.aiGold.my = 0; game.aiGold.enemy = 0; }
    for (const u of game.units) if (u.type === 'minion' || u.isHero) uidOf(u);
    const dpOn = !!(DPROBE && game.time >= DP_FROM - 1e-6 && game.time <= DP_TO + 1e-6);
    if (dpOn) { game._dmgT = []; game._dmgS = []; game._splT = []; game._mtT = []; game._cntT = []; }
    if (HP2188) { game._dmgT = game._dmgT || []; game._dmgT.length = 0; hp2188Pre(); }
    let x0map = null;
    if (XTRACE && game.time >= XT_FROM - 1e-6 && game.time <= XT_TO + 1e-6) {
      x0map = new Map();
      for (const u of game.units) if ((u.type === 'minion' || u.isHero || u.type === 'skeleton' || u.type === 'golem') && u.hp > 0) x0map.set(u, u.x);
    }
    if (process.env.IDAUDIT && game.time >= +(process.env.IDAUDIT)) {
      const bad = game.units.filter(u => u.hp > 0 && ((u.isHero && u._slotKey === undefined) || (u.type === 'minion' && u._mk === undefined)));
      if (bad.length) console.log('IDAUDIT t=' + game.time.toFixed(1), bad.map(u => u.side + ':' + u.type + (u.isHero ? '(hero)' : '') + ' sk=' + u._slotKey + ' mk=' + u._mk).join(' | '));
      process.env.IDAUDIT = '99999';
    }
    api.update(DT);
    if (HP2188) hp2188Post();
    if (MIRID && compA && compB && compA.join(',') === compB.join(',')) {
      const t = +game.time.toFixed(2);
      const by = new Map();                                  // k(type#k) -> {my:u, en:u}
      for (const u of uidList) {
        const s0 = UID.get(u); if (!s0 || s0.indexOf('!') >= 0) continue;
        if (u.type === 'monster' || u.type === 'camp' || u.isMonster) continue;   // 野怪/营地本就非镜像（camps=[] 后仍有残怪）
        // v14.68p：配对键必须是**镜像不变身份**（祭坛槽位/出兵序/主人+召唤序），
        // 不能用 uid 后缀——它是每侧创建计数器，两侧出兵先后不互为镜像（k 键实测 t=32.5 即分歧）。
        const ty = (u.type || u.kind || 'T');
        let idv;
        if (u.isHero) idv = 'h' + (u._slotKey === undefined ? -1 : u._slotKey);
        else if (u.type === 'minion') idv = 'm' + (u._mk === undefined ? -1 : u._mk);
        else if (u.type === 'skeleton' || u.type === 'golem') idv = 's' + (u.master ? ((u._slotKey === undefined ? (u.master._slotKey === undefined ? 'x' : u.master._slotKey) : u._slotKey)) : 'x') + '#' + (u._sm === undefined ? -1 : u._sm);
        else idv = undefined;
        if (idv === undefined) continue;
        const k = ty + '#' + idv;
        const rec = by.get(k) || {}; rec[u.side === 'my' ? 'my' : 'en'] = u; by.set(k, rec);
      }
      let hit = null;
      if (process.env.MIDDBG && frames % 200 === 0) console.log('MIDPAIRS t=' + game.time.toFixed(1) + ' n=' + by.size + ' uid=' + uidList.length);
      for (const [k, rec] of by) {
        const a = rec.my, b = rec.en;
        const aAlive = !!(a && a.hp > 0), bAlive = !!(b && b.hp > 0);
        if (!a || !b) { hit = { k, why: 'missing', a: !!a, b: !!b }; break; }
        if (aAlive !== bAlive) { hit = { k, why: 'alive', myAlive: aAlive, enAlive: bAlive, hp: [+a.hp.toFixed(2), +b.hp.toFixed(2)] }; break; }
        if (!aAlive) continue;
        const dxm = (a.x + b.x) - 7560, dhp = a.hp - b.hp, dy = a.y - b.y;
        if (Math.abs(dxm) > MID_XTOL || Math.abs(dhp) > MID_HTOL || Math.abs(dy) > MID_XTOL) {
          hit = { k, why: 'state', dxm: +dxm.toFixed(3), dhp: +dhp.toFixed(3), dy: +dy.toFixed(3),
                  my: { x: +a.x.toFixed(2), hp: +a.hp.toFixed(2) }, en: { x: +b.x.toFixed(2), hp: +b.hp.toFixed(2) } };
          break;
        }
      }
      if (hit) {
        const rec = { t, comp: compA.slice(0, 40), ...hit };
        console.log('MIRID_FIRST ' + JSON.stringify(rec));
        miridFirst = rec; game.gameOver = true; break;
      }
    }
    if (dpOn) {
      // 名字必须带**镜像不变身份**：uid 是每侧创建序，两侧不同兵也可能同号（曾把破缺读错）
      const idv = (o) => (o ? (o.isHero ? ('h' + (o._slotKey === undefined ? 'x' : o._slotKey))
        : (o.type === 'minion' ? ('m' + (o._mk === undefined ? 'x' : o._mk))
        : (o.isMonster ? ('g' + (o.campRef ? o.campRef.key : 'x')) : (o.type || 'T')))) : '?');
      const nm = (o) => (o ? ((o.side || '?') + ':' + (o.type || o.kind || 'T') + '@' + idv(o)) : 'null');
      const t = +game.time.toFixed(2);
      const pos = (o) => (o && o.x !== undefined ? [Math.round(o.x), Math.round(o.y)] : null);
      for (const e of (game._dmgT || [])) fLines.push({ dp: 'H', t, tgt: nm(e.tgt), tpos: pos(e.tgt), att: nm(e.att), apos: pos(e.att), amt: e.amt, ai: e.ai, dAi: e.dAi, dTg: e.dTg, ct: e.ct, rng: e.rng, inr: e.inr });
      for (const e of (game._dmgS || [])) fLines.push({ dp: 'S', t, tgt: nm(e.tgt), tpos: pos(e.tgt), dmg: e.dmg, hp0: e.hp0, hp1: e.hp1, atts: e.atts.map(([a, v]) => [nm(a), v]) });
      for (const e of (game._splT || [])) fLines.push({ dp: 'C', t: +e.t.toFixed(2), att: nm(e.att), center: nm(e.center), rad: e.radius, cap: e.cap,
        pool: e.pool.map(x => [nm(x.o), x.d, x.key, x.sideIdx]), picked: e.picked.map(nm) });
      for (const e of (game._mtT || [])) fLines.push({ dp: 'M', t: +e.t.toFixed(2), att: nm(e.att), tgt: nm(e.tgt), tgtInCand: e.isTgtInCand, nT: e.nTargets,
        kept: e.kept.map(nm), rej: e.rej.map(r => [nm(r.o), r.lane, r.side, r.hpLive, r.hp0F, r.pend, r.x, r.x0F, r.d]) });
      for (const e of (game._cntT || [])) {
        if (e.ph === 'A') fLines.push({ dp: 'CA', t: +e.t.toFixed(2), by: nm(e.by), on: nm(e.on), dist: e.dist, reach: e.reach,
          dupOn: e.dupOn, dupBy: e.dupBy, cd0: e.cd0, cdLive: e.cdLive, dc0: e.dc0, dcLive: e.dcLive, roll: e.roll, thr: e.thr, inContact: e.inContact, order: e.order, admitted: e.admitted, mkBy: e.mkBy, mkOn: e.mkOn });
        else if (e.ph === 'S0') fLines.push({ dp: 'CS0', t: +e.t.toFixed(2), nRows: e.rows.length, rows: e.rows.map(r => [nm(r.by), r.n, r.ons.map(o => [nm(o[0]), o[1]])]) });
        else fLines.push({ dp: 'CS1', t: +e.t.toFixed(2), by: nm(e.by), n: e.n, ons: e.ons.map(o => [nm(o[0]), o[1]]),
          cd0: e.cd0, cdLive: e.cdLive, byHp0: e.byHp0, byHpLive: e.byHpLive, first: nm(e.sortedFirst), fired: e.fired, reason: e.reason });
      }
      game._dmgT = null; game._dmgS = null; game._splT = null; game._mtT = null; game._cntT = null;
    }
    if (x0map) {
      const t = +game.time.toFixed(1);
      for (const u of game.units) {
        if (!((u.type === 'minion' || u.isHero || u.type === 'skeleton' || u.type === 'golem') && u.hp > 0)) continue;
        const x0 = x0map.get(u);
        if (x0 === undefined) continue;
        fLines.push({ xt: t, uid: uidOf(u), s: u.side, t: u.type, sk: (u._slotKey === undefined ? null : u._slotKey), yo: Math.round(u.yOff || 0), hp: +u.hp.toFixed(2), x0: +x0.toFixed(3), x1: +u.x.toFixed(3), dx: +(u.x - x0).toFixed(3), y: Math.round(u.y) });
      }
    }
    if (UIDASSERT) {
      const key = (u) => (u.isHero ? 'H' + (u._slotKey === undefined ? -1 : u._slotKey) : (u.type === 'minion' ? 'M' + u.lane + ':' + Math.round(u.yOff || 0) : 'U' + (u.kind || u.type)));
      const my = new Map(), en = new Map();
      for (const u of game.units) {
        if (!(u.hp > 0)) continue;
        if (u.isHero || u.type === 'minion') { (u.side === 'my' ? my : en).set(key(u) + '/' + u.type, u); }
      }
      let bad = 0, firstBad = null, pairs = 0;
      for (const [k, u] of my) {
        const o = en.get(k); if (!o) continue; pairs++;
        const dx = Math.abs((W_ - u.x) - o.x), dy = Math.abs(u.y - o.y);
        if (dx > 0.02 || dy > 0.02) { bad++; if (!firstBad) firstBad = { t: +game.time.toFixed(1), k, dx: +dx.toFixed(3), dy: +dy.toFixed(3) }; }
      }
      if (bad && !uidBadLogged) { uidBadLogged = true; console.error('UIDASSERT_BAD', JSON.stringify(firstBad), 'count=' + bad, 'pairs=' + pairs);
        const dump = (m) => [...m.entries()].filter(([k]) => k.startsWith('H')).map(([k, u]) => k + '@' + Math.round(u.x) + ',' + Math.round(u.y)).join(' | ');
        console.error('MY_H', dump(my)); console.error('EN_H', dump(en)); }
      else if (!bad && !uidOkLogged) { uidOkLogged = true; console.error('UIDASSERT_OK pairs=' + pairs); }
    }
    frames++;
    if (FRAMEOUT && frames % 20 === 0) fLines.push(snap());
    if (UTRACE && game.time >= UT_FROM && game.time <= UT_TO) {
      fLines.push({ u: +game.time.toFixed(1), list: game.units.filter(x => x.hp > 0).map(x => ({ s: x.side, t: x.type, hp: +x.hp.toFixed(2), x: Math.round(x.x), y: Math.round(x.y), lv: x.level })) });
    }
    if (args.includes('--tpdbg') && Math.abs(game.time - Math.round(game.time)) < 0.06 && Math.round(game.time) % 10 === 0) {
      const enT = game.towers.filter(x => x.side === 'enemy' && !x.isBase && x.alive);
      const mins = game.units.filter(u => u.type === 'minion' && u.hp > 0);
      const near = mins.length ? Math.min(...mins.map(u => Math.min(...enT.map(w => Math.hypot(u.x-w.x, u.y-w.y)))) ) : -1;
      const dmgT = enT.map(w => Math.round(w.maxHp - w.hp));
      if (Math.round(game.time) === 0) console.error('T0', JSON.stringify(game.towers.filter(x=>!x.isBase).map(x=>({s:x.side,al:x.alive,hp:Math.round(x.hp),mx:Math.round(x.maxHp),x:Math.round(x.x),y:Math.round(x.y)}))));
      let best = null, bd = 1e9;
      for (const u of mins) for (const w of enT) { const d = Math.hypot(u.x-w.x,u.y-w.y); if (d < bd) { bd = d; best = {s:u.side, x:Math.round(u.x), y:Math.round(u.y), tx:Math.round(w.x), ty:Math.round(w.y)}; } }
      console.error('DBG', game.time.toFixed(0), 'minions', mins.length, 'enTowers', enT.length, 'nearest', Math.round(bd), JSON.stringify(best), 'towerDmg', dmgT.slice(0,3), 'deadTowers', game.towers.filter(x=>x.side==='enemy'&&!x.isBase&&!x.alive).length);
    }
    if (TP) {
      const t = +game.time.toFixed(1);
      const enT = game.towers.filter(x => x.side === 'enemy' && !x.isBase && x.alive);
      const myT = game.towers.filter(x => x.side === 'my' && !x.isBase && x.alive);
      if (tp.eHit === null) for (const w of enT) if (w.hp <= w.maxHp - 1) { tp.eHit = t; break; }   // 容 1 点：避免浮点 hp=2999.9999 误报
      if (tp.mHit === null) for (const w of myT) if (w.hp < w.maxHp) { tp.mHit = t; break; }
      if (tp.eDown === null && game.towers.some(x => x.side === 'enemy' && !x.isBase && !x.alive)) tp.eDown = t;
      if (tp.mDown === null && game.towers.some(x => x.side === 'my' && !x.isBase && !x.alive)) tp.mDown = t;
      const eDead = game.towers.filter(x => x.side === 'enemy' && !x.isBase && !x.alive).length;
      const mDead = game.towers.filter(x => x.side === 'my' && !x.isBase && !x.alive).length;
      if (tp.eDown3 === null && eDead >= 3) tp.eDown3 = t;
      if (tp.eDown6 === null && eDead >= 6) tp.eDown6 = t;
      if (tp.eDown10 === null && eDead >= 10) tp.eDown10 = t;
      if (tp.mDown3 === null && mDead >= 3) tp.mDown3 = t;
      if (tp.mDown6 === null && mDead >= 6) tp.mDown6 = t;
      if (tp.mDown10 === null && mDead >= 10) tp.mDown10 = t;
      const units = game.units;
      for (const u of units) {
        if (!(u.hp > 0)) continue;
        if (tp.eHero === null && u.side === 'my' && u.isHero) {
          for (const w of enT) if (d2(u, w) < w.range * w.range) { tp.eHero = t; break; }
        }
        if (tp.mHero === null && u.side === 'enemy' && u.isHero) {
          for (const w of myT) if (d2(u, w) < w.range * w.range) { tp.mHero = t; break; }
        }
        if (tp.eMin === null && u.side === 'my' && u.type === 'minion') {
          for (const w of enT) if (d2(u, w) < w.range * w.range) { tp.eMin = t; break; }
        }
        if (tp.mMin === null && u.side === 'enemy' && u.type === 'minion') {
          for (const w of myT) if (d2(u, w) < w.range * w.range) { tp.mMin = t; break; }
        }
      }
    }
    if (!wipeSide) {
      const a = game.units.filter(u => u.isHero && u.side === 'my' && u.hp > 0).length;
      const b = game.units.filter(u => u.isHero && u.side === 'enemy' && u.hp > 0).length;
      if (a === 0 || b === 0) { wipeSide = (a === 0 && b === 0) ? 'draw' : (a === 0 ? 'enemy' : 'my'); wipeT = +game.time.toFixed(1); }
    }
  }

  const myBase = game.towers.find(t => t.isBase && t.side === 'my');
  const enBase = game.towers.find(t => t.isBase && t.side === 'enemy');
  // 超时未分胜负：用「拆掉的塔 + 基地掉血」折算战力差，给出可用的强弱信号而不是纯平局
  let margin = 0;
  if (!game.gameOver && !wipeSide) {
    const myT = game.towers.filter(t => t.side === 'enemy' && !t.alive).length;   // 我方拆掉的敌方塔
    const enT = game.towers.filter(t => t.side === 'my' && !t.alive).length;
    const enBaseHp = enBase ? Math.max(0, enBase.hp) : 0, myBaseHp = myBase ? Math.max(0, myBase.hp) : 0;
    const enFrac = enBase ? enBaseHp / (enBase.maxHp || 1) : 1;
    const myFrac = myBase ? myBaseHp / (myBase.maxHp || 1) : 1;
    margin = (myT - enT) + 3 * ((1 - enFrac) - (1 - myFrac));
  }
  // 镜像局的两侧可能同帧清零（双亡 / 双基地同帧打爆），此时必须判 draw 而不是被帧序抢先的一侧
  const bothBaseDown = !!(myBase && enBase && myBase.hp <= 0 && enBase.hp <= 0);
  const decisive = wipeSide === 'draw' ? 'draw'
                 : (game.gameOver && bothBaseDown) ? 'draw'
                 : game.gameOver ? (game.gameOverWin ? 'my' : 'enemy')
                 : (wipeSide || (margin > 0.05 ? 'my' : margin < -0.05 ? 'enemy' : 'draw'));
  if (args.includes('--dumpunits')) {
    console.error('TRACE', JSON.stringify(game.units.filter(u=>u.isHero).map(u=>({s:u.side,t:u.type,hp:Math.round(u.hp),
      firstFire:u._firstFireT, firstIn:u._firstInRangeT, death:u._deathT, minD:u._minD}))));
    const byT = {};
    game.units.filter(u=>u.isHero).forEach(u=>{
      const k=(u.side||'?')+':'+(u.type||'?');
      const o=byT[k]||(byT[k]={n:0,alive:0,hp0:0,dmg:0});
      o.n++; if(u.hp>0)o.alive++; o.hp0+=Math.round(u.maxHp||0);
    });
    if (game._mch) for (const [t,v] of Object.entries(game._mch.out)) byT['OUT:'+t]={n:0,alive:0,hp0:0,dmg:Math.round(v)};
    if (game._mch) for (const [t,v] of Object.entries(game._mch.chase)) { const k='CHASE:'+t; byT[k]={n:0,alive:0,hp0:0,dmg:Math.round(v)}; }
    console.error('DUMPUNITS', JSON.stringify(byT));
  }
  if (FRAMEOUT) require('fs').writeFileSync(FRAMEOUT, fLines.map(x => JSON.stringify(x)).join('\n'));
  const invalid = (game._markBad || 0) > 0;   // 打标失败：该局对拍前提不成立，统计时剔除
  return {
    invalid, markBad: game._markBad || 0,
    seed, winner: decisive, margin: +margin.toFixed(2), duration: +game.time.toFixed(1), frames,
    capHit: !game.gameOver && !wipeSide && game.time >= CAP,
    tp: TP ? tp : undefined,
    byWipe: !game.gameOver && !!wipeSide, wipeT,
    towersDown: {
      my: game.towers.filter(t => t.side === 'my' && !t.alive).length,
      enemy: game.towers.filter(t => t.side === 'enemy' && !t.alive).length,
    },
    baseHp: { my: myBase ? Math.round(Math.max(0, myBase.hp)) : 0, enemy: enBase ? Math.round(Math.max(0, enBase.hp)) : 0 },
    alive: {
      my: game.units.filter(u => u.isHero && u.side === 'my' && u.hp > 0).length,
      enemy: game.units.filter(u => u.isHero && u.side === 'enemy' && u.hp > 0).length,
    },
    hp0: _hp0sum,
    compA, compB,
    ...(game._mch ? { mch: game._mch } : {}),
  };
}

const rnd = mulberry32(SEED0 * 7919 + 13);
const rows = [];
const t0 = Date.now();
const pairs = [];
if (MATRIX > 0) {
  // 固定阵容池 round-robin 矩阵：K 套种子阵容两两对打，每对 REPS 局（种子不同）
  const roster = [];
  const CFILE = (args.find(a => a.startsWith('--compsfile=')) || '').split('=')[1];
  if (CFILE) {
    const fs = require('fs');
    const list = JSON.parse(fs.readFileSync(CFILE, 'utf8'));
    list.slice(0, MATRIX).forEach(c => roster.push(c.slice()));
    console.error('COMPFILE:', CFILE, 'loaded', roster.length);
  } else {
    for (let k = 0; k < MATRIX; k++) roster.push(sampleComp(rnd));
  }
  for (let a = 0; a < MATRIX; a++) for (let b = 0; b < MATRIX; b++) if (a !== b) for (let r = 0; r < REPS; r++) pairs.push([roster[a], roster[b], r]);
  console.error('ROSTER:', MATRIX, 'x', MATRIX, 'reps', REPS, '=> pairs', pairs.length);
  roster.forEach((c, k) => console.error('  R' + k + '=' + c.join(',')));
}
const TOTAL = MATRIX > 0 ? pairs.length : (SMOKE ? 1 : N);
for (let i = 0; i < TOTAL; i++) {
  const A0 = MATRIX > 0 ? pairs[i][0].slice() : (FIXCOMP ? FIXCOMP.slice() : sampleComp(rnd));
  const B0 = MATRIX > 0 ? pairs[i][1].slice() : (COMPB ? COMPB.split(',') : (args.includes('--mirror') ? A0 : sampleComp(rnd)));
  const SWAP = args.includes('--swap');
  const A = SWAP ? B0 : A0, B = SWAP ? A0 : B0;
  const r = runOne(A, B, SEED0 + (MATRIX > 0 ? pairs[i][2] * 1000 + i : i));
  r.swap = SWAP; r.compA0 = A0; r.compB0 = B0;
  rows.push(r);
  if (MATRIX > 0 && rows.length % 40 === 0 && OUT) {
    try { require('fs').writeFileSync(outPathOf(OUT), JSON.stringify({ partial: true, n: rows.length, total: TOTAL, rows })); } catch (e) {}
  }
  if (SMOKE || i % 5 === 0 || i === TOTAL - 1) {
    console.error(`[${i + 1}/${TOTAL}] ${r.winner} ${r.duration}s wipe=${r.byWipe} towers ${r.towersDown.my}:${r.towersDown.enemy} elapsed=${((Date.now() - t0) / 1000).toFixed(0)}s`);
    console.error('  A=' + A.join(','));
    console.error('  B=' + B.join(','));
  }
}
const outPath = outPathOf(OUT);
fs.writeFileSync(outPath, JSON.stringify({ html: htmlPath, n: rows.length, cap: CAP, rows }, null, 1));
console.log(JSON.stringify({ out: outPath, n: rows.length, win: rows.reduce((m, r) => (m[r.winner] = (m[r.winner] || 0) + 1, m), {}) }));
