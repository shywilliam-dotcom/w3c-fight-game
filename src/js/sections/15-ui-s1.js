// ==================== v14.70 S1 UI 层（只读展示 + 复用既有招募路径，零新增经济/生成逻辑）====================
const S1UI = Object.freeze({
  // v14.71 布局：底部一条操作带（经济在左、商店在右），羁绊竖排在左侧
  // 底栏只占 x0..940 —— 右侧 x>940 让给 atk/ult/skill/lh 技能盘，互不遮挡
  bar:  { x: 0,   y: 660, w: 940, h: 120 },
  econ: { x: 8,   y: 668, w: 196, h: 104 },
  bond: { x: 8,   y: 176, w: 250, h: 186 },
  shop: { x: 212, y: 668, w: 726, h: 104 },
  shopN: 5,
  heroScale: 1.18
});
// v14.71：CANVAS_W 是随视口自适应的（960..1960），面板必须运行时算宽度，
// 否则宽屏上底栏只占左侧 62%。右侧预留 268px 给 atk/ult/skill/lh 技能盘。
function s1Layout(content) {
  // content=true 时返回「游戏区坐标」（click/touch 用，y 减 HUD_H）；否则 canvas 坐标（绘制用）
  const rightPad = 268, dy = content ? -HUD_H : 0;
  const bw = Math.max(620, CANVAS_W - rightPad);
  const by = CANVAS_H - 120 + dy, bh = 120;
  return {
    bar:  { x: 0, y: by, w: bw, h: bh },
    econ: { x: 8, y: by + 8, w: 196, h: bh - 16 },
    shop: { x: 214, y: by + 8, w: bw - 214 - 8, h: bh - 16 },
    bond: { x: 8, y: 176, w: 250, h: 186 },
    shopN: 5
  };
}
function s1PanelBg(r) {
  ctx.fillStyle = 'rgba(10,14,20,0.84)';
  rr(ctx, r.x, r.y, r.w, r.h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(96,160,255,0.38)'; ctx.lineWidth = 1;
  rr(ctx, r.x, r.y, r.w, r.h, 8); ctx.stroke();
}
// 商店池：定轮换，不用 Math.random（与 §6「无随机」一致）
function s1ShopTypes() {
  // 只轮转 12 个可计入羁绊的兵种（BOND.fam 白名单）：基础 4 兵种不计羁绊，不进商店
  const pool = ['barbarian','paladin','fighter','musketeer','ranger','crossbow',
                'arcane','ice','fire','rocket','tesla','siege'];
  const rot = (((game.roundNo && game.roundNo.my) || 0) * 5) % pool.length;
  const out = [];
  for (let i = 0; i < S1UI.shopN; i++) out.push(pool[(rot + i) % pool.length]);
  return out;
}
function s1ShopRect(i, content) {
  const s0 = s1Layout(content).shop, gap = 6, n = S1UI.shopN;
  const cw = (s0.w - 12 - gap * (n - 1)) / n, ch = s0.h - 24;
  return { x: s0.x + 6 + i * (cw + gap), y: s0.y + 18, w: cw, h: ch };
}
function s1FreeSlot() {
  if (unlockedHeroCount('my') >= heroSlotsLimit('my')) return { full: 1 };
  for (let ai = 0; ai < game.altars.length; ai++) {
    const a = game.altars[ai];
    if (!a || a.side !== 'my') continue;
    for (let si = 0; si < a.slots.length; si++) if (!a.slots[si].unlocked) return { ai: ai, si: si };
  }
  return { noslot: 1 };
}
function s1Buy(t) {
  const free = s1FreeSlot();
  if (free.full) { pushCombatLog('🔒 英雄名额已满：需有英雄升到 10 级'); return 'full'; }
  if (free.noslot) { pushCombatLog('🔒 没有空祭坛栏位'); return 'noslot'; }
  const cost = summonCost(t, 'my');
  if (game.gold < cost) { pushCombatLog('❌ 金币不足（需 ' + cost + '）'); return 'gold'; }
  const ok = unlockAltarSlot(free.ai, free.si, t);
  if (ok) pushCombatLog('🛒 购入 ' + (UNIT_TYPES[t] ? UNIT_TYPES[t].name : t) + '（' + cost + ' 金）');
  return ok ? 'ok' : 'fail';
}
function s1NextStreak(key, win) {
  const s = (game.streak && game.streak[key]) || 0;
  const n = Math.min(Math.abs(s) + 1, 4);
  return { s: s, amt: (win ? S1.streakWin : S1.streakLose)[n] || 0, need: n };
}
function drawS1Panels() {
  // 全屏菜单/结算时让位（否则面板会压在祭坛菜单、图鉴、结算弹窗之上）
  if (!game || !game.started || game.gameOver || game.altarPickMenu || game.heroMenuOpen || codexOpen) return;
  ctx.save(); ctx.textBaseline = 'alphabetic';
  const L = s1Layout();
  // ---------- v14.71 底部操作带底衬 ----------
  {
    const bb = S1UI.bar;
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(bb.x, bb.y, bb.w, bb.h);
    ctx.fillStyle = 'rgba(96,160,255,0.55)';
    ctx.fillRect(bb.x, bb.y, bb.w, 2);
  }
  // ---------- 经济 ----------
  const e = S1UI.econ;
  s1PanelBg(e);
  ctx.fillStyle = '#7FD4FF'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('经济', e.x + 10, e.y + 20);
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(e.x + 10, e.y + 26, e.w - 20, 1);
  const _interest = Math.min(S1.interestCap, Math.floor(((game.aiGold && game.aiGold.my) || 0) / S1.interestUnit));
  const _st = game.streak ? game.streak.my : 0;
  const _rowY = [e.y + 46, e.y + 66, e.y + 86];
  // 金币
  ctx.fillStyle = '#FFD54F'; ctx.font = 'bold 14px sans-serif';
  ctx.fillText('💰 ' + Math.round(game.gold || 0), e.x + 10, _rowY[0]);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '11px sans-serif';
  ctx.fillText('可用金币', e.x + 92, _rowY[0]);
  // 利息
  ctx.fillStyle = '#FFD54F'; ctx.font = 'bold 14px sans-serif';
  ctx.fillText('＋' + _interest, e.x + 10, _rowY[1]);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '11px sans-serif';
  ctx.fillText('利息·每10金+1（上限5）', e.x + 42, _rowY[1]);
  // 连胜/连败
  let _streakTxt = '连胜 0', _streakAmt = 0, _streakCol = 'rgba(255,255,255,0.55)';
  if (_st > 0) { const n = s1NextStreak('my', true); _streakTxt = '连胜 ' + _st; _streakAmt = n.amt; _streakCol = '#6FE07E'; }
  else if (_st < 0) { const n = s1NextStreak('my', false); _streakTxt = '连败 ' + (-_st); _streakAmt = n.amt; _streakCol = '#FF8A7A'; }
  else { const n = s1NextStreak('my', true); _streakAmt = n.amt; }
  ctx.fillStyle = _streakCol; ctx.font = 'bold 14px sans-serif';
  ctx.fillText(_streakTxt, e.x + 10, _rowY[2]);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '11px sans-serif';
  ctx.fillText(_streakAmt > 0 ? ('下局 +' + _streakAmt + ' 金') : '2 连起发奖', e.x + 76, _rowY[2]);

  // ---------- 羁绊 ----------
  const b = L.bond, bt = bondTable('my');
  s1PanelBg(b);
  ctx.fillStyle = '#7FD4FF'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('羁绊', b.x + 10, b.y + 20);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '10px sans-serif';
  ctx.fillText('distinct 计数 · 同兵种只计 1 件', b.x + 50, b.y + 20);
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(b.x + 10, b.y + 26, b.w - 20, 1);
  // v14.72：3 件套除数值增益外还带"质变"，面板/悬停文案必须与 V72 旗标真实状态一致
  const _v72r = !!(typeof V72 !== 'undefined' && V72.reflect);
  const _v72fs = !!(typeof V72 !== 'undefined' && V72.mageFS);
  const fams = [
    { f: 'melee',  nm: '近战', e2: '受伤-6%',   e3: _v72r ? '输出+6%/反伤15%' : '近战输出+6%',
      e3full: _v72r ? '近战输出+6%，近战反伤 15%' : '近战输出+6%' },
    { f: 'ranged', nm: '远程', e2: '攻速+5%',   e3: '射程+4%', e3full: '射程+4%' },
    { f: 'spell',  nm: '法术', e2: '法伤+6%',   e3: _v72fs ? '攻速+6%/首击双倍' : '法攻速+6%',
      e3full: _v72fs ? '法攻速+6%，法师首击必暴 2×' : '法攻速+6%' },
    { f: 'siege',  nm: '攻城', e2: '破塔+8%',   e3: '溅射+5%', e3full: '溅射+5%' },
  ];
  fams.forEach((it, i) => {
    const n = (bt._n && bt._n[it.f]) || 0;
    const y = b.y + 50 + i * 32;
    const on3 = n >= 3, on2 = n >= 2;
    ctx.fillStyle = on3 ? '#FFD54F' : (on2 ? '#6FE07E' : 'rgba(255,255,255,0.42)');
    ctx.font = 'bold 13px sans-serif'; ctx.fillText(it.nm, b.x + 10, y);
    // 3 段 pip
    for (let q = 0; q < 3; q++) {
      const px = b.x + 52 + q * 15, py = y - 9;
      ctx.fillStyle = q < n ? (on3 ? '#FFD54F' : '#6FE07E') : 'rgba(255,255,255,0.14)';
      rr(ctx, px, py, 12, 9, 3); ctx.fill();
      if (q < n) { ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; rr(ctx, px, py, 12, 9, 3); ctx.stroke(); }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '11px sans-serif';
    ctx.fillText(Math.min(n, 3) + '/3', b.x + 101, y);
    ctx.fillStyle = on2 ? 'rgba(255,220,120,0.95)' : 'rgba(255,255,255,0.28)';
    ctx.font = '10px sans-serif';
    ctx.fillText(on3 ? (it.e2 + '·' + it.e3) : (on2 ? it.e2 : '需 2 件'), b.x + 132, y);
  });
  const sumPct = Math.round((bt._sum || 0) * 100);
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(b.x + 10, b.y + b.h - 24, b.w - 20, 1);
  ctx.fillStyle = sumPct > 0 ? '#FFD54F' : 'rgba(255,255,255,0.42)'; ctx.font = 'bold 12px sans-serif';
  ctx.fillText('合计 +' + sumPct + '%（硬上限 30%）', b.x + 10, b.y + b.h - 8);

  // ---------- v14.71 羁绊悬停详情 ----------
  {
    const _mp = { x: game._mpx, y: game._mpy };
    if (typeof _mp.x === 'number' && _mp.y !== undefined) {
      let _hit = -1;
      for (let i = 0; i < fams.length; i++) {
        const ry = b.y + 34 + i * 32;
        if (_mp.x >= b.x && _mp.x <= b.x + b.w && _mp.y >= ry && _mp.y <= ry + 30) { _hit = i; break; }
      }
      if (_hit >= 0) {
        const it = fams[_hit];
        const n = (bt._n && bt._n[it.f]) || 0;
        const tx = b.x + b.w + 8, ty = b.y + 34 + _hit * 32 - 6;
        const tw = 286, th = 86;
        ctx.fillStyle = 'rgba(6,10,16,0.94)';
        rr(ctx, tx, ty, tw, th, 8); ctx.fill();
        ctx.strokeStyle = 'rgba(255,213,79,0.65)'; ctx.lineWidth = 1;
        rr(ctx, tx, ty, tw, th, 8); ctx.stroke();
        ctx.fillStyle = '#FFD54F'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left';
        ctx.fillText(it.nm + '（当前 ' + n + ' 件）', tx + 10, ty + 20);
        ctx.fillStyle = n >= 2 ? '#6FE07E' : 'rgba(255,255,255,0.42)'; ctx.font = '11px sans-serif';
        ctx.fillText('2 件套：' + it.e2 + (n >= 2 ? '  ✔' : '  ✘'), tx + 10, ty + 42);
        ctx.fillStyle = n >= 3 ? '#FFD54F' : 'rgba(255,255,255,0.42)'; ctx.font = '11px sans-serif';
        ctx.fillText('3 件套：' + (it.e3full || it.e3) + (n >= 3 ? '  ✔' : '  ✘'), tx + 10, ty + 60);
        ctx.fillStyle = 'rgba(255,255,255,0.38)'; ctx.font = '10px sans-serif';
        ctx.fillText('distinct 计数：同兵种多件只算 1 件', tx + 10, ty + 78);
      }
    }
  }

  // ---------- 商店 ----------
  const s0 = L.shop;
  s1PanelBg(s0);
  const types = s1ShopTypes();
  const free = s1FreeSlot();
  ctx.fillStyle = '#7FD4FF'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('商店', s0.x + 10, s0.y + 15);
  ctx.fillStyle = 'rgba(255,255,255,0.42)'; ctx.font = '10px sans-serif';
  ctx.fillText('· 定轮换 5 格，每回合换一批', s0.x + 42, s0.y + 15);
  ctx.fillStyle = free.full ? '#FF8A7A' : (free.noslot ? '#FF8A7A' : 'rgba(255,255,255,0.42)');
  ctx.font = '11px sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(free.full ? '名额已满' : (free.noslot ? '无空栏位' : '点卡片购入 → 自动放进空祭坛'), s0.x + s0.w - 10, s0.y + 15);
  ctx.textAlign = 'left';
  types.forEach((t, i) => {
    const r = s1ShopRect(i), def = UNIT_TYPES[t] || {};
    const cost = summonCost(t, 'my');
    const afford = (!free.full && !free.noslot && game.gold >= cost);
    ctx.fillStyle = afford ? 'rgba(40,60,48,0.85)' : 'rgba(52,52,58,0.72)';
    rr(ctx, r.x, r.y, r.w, r.h, 6); ctx.fill();
    ctx.strokeStyle = afford ? 'rgba(111,224,126,0.85)' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = afford ? 2 : 1;
    rr(ctx, r.x, r.y, r.w, r.h, 6); ctx.stroke();
    ctx.fillStyle = afford ? '#FFFFFF' : 'rgba(255,255,255,0.55)';
    ctx.fillStyle = afford ? '#FFFFFF' : 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 11px sans-serif'; ctx.fillText(def.name || t, r.x + 6, r.y + 18);
    ctx.fillStyle = afford ? '#FFD54F' : 'rgba(255,213,79,0.55)'; ctx.font = 'bold 12px sans-serif';
    ctx.fillText(cost, r.x + 6, r.y + 36);
    ctx.fillStyle = 'rgba(255,255,255,0.42)'; ctx.font = '9px sans-serif';
    ctx.fillText('HP' + (def.hp || 0), r.x + 6, r.y + 50);
    ctx.fillText('ATK' + (def.atk || 0), r.x + 6, r.y + 62);
  });
  ctx.restore();
}

// 重新应用单位技能（转职时用）
function applyUnitSkills(u) {
  const def = UNIT_TYPES[u.type];
  const lv = u.level || 1;
  const mul = Math.pow(1.15, lv - 1);
  const isArcher = ['archer','musketeer','ranger','crossbow'].includes(u.type);
  const rangeMul = isArcher ? (1 + (lv-1)*0.05) : 1.0;
  // 重置技能
  u.crit = ['cannon','rocket','tesla','siege'].includes(u.type)?0:(u.type==='fighter'?0.10:0.05)*mul;
  u.dodge = ['cannon','rocket','tesla','siege'].includes(u.type)?0:(u.type==='fighter'?0.15:0.05)*mul;
  u.instantKill=0; u.polymorpth=0; u.burnDps=0; u.poison=0; u.poisonDps=0; u.splash=0;
  u.doubleStrike=0; u.doubleAttack=0; u.reflectPierce=0; u.reflectMagic=0; u.multiTarget=0; u.splashRange=0;
  u.focusFire=0; u.focusStacks=0; u.aoe=0; u.dmgReduce=0; u.buildingDamage=0;
  u.iceBlock=false; u.berserk=false; u.holyHeal=false; u.armorPierce=false; u.armorReduce=0;
  u.summonGolem=0; u.chainLightning=0; u.longRange=0; u.stun=0; u.vulnerable=0;
  u.dodgeCounter=false; u.execute=0; u.electricField=0; u.summonSkeleton=0;
  u.shieldWall=0; u.shieldAlly=0; u.charge=0; u.knockback=0; u.strikeStun=0; u.healAlly=0;
  u.ultimate = lv>=6 ? def.ult : null;
  // 应用skill1/2/3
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
    else if (s.k==='doubleAttack') u.doubleAttack = s.v;
    else if (s.k==='reflectPierce') u.reflectPierce = s.v;
    else if (s.k==='reflectMagic') u.reflectMagic = s.v;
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
    else if (s.k==='electricField') u.electricField = s.v;
    else if (s.k==='summonSkeleton') u.summonSkeleton = s.v;
    else if (s.k==='shieldWall') u.shieldWall = s.v;
    else if (s.k==='shieldAlly') u.shieldAlly = s.v;
    else if (s.k==='charge') u.charge = s.v;
    else if (s.k==='knockback') u.knockback = s.v;
    else if (s.k==='strikeStun') u.strikeStun = s.v;
    else if (s.k==='healAlly') u.healAlly = s.v;
    else if (s.k==='armorReduce') u.armorReduce = s.v;
  });
}

