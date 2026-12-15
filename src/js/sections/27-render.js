// ============ 渲染 =====
// v14.42 野怪渲染：红=烈焰（暖橙红），蓝=霜寒（青蓝），带营地光环与血条
function drawMonster(u) {
  const isRed = u.kind === 'red';
  const body = isRed ? '#C0392B' : '#2471A3';
  const glow = isRed ? 'rgba(255,120,60,0.55)' : 'rgba(90,200,255,0.55)';
  const t = game.time;
  ctx.save();
  // 脚下阴影
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(u.x, u.y+26, 26, 8, 0, 0, Math.PI*2); ctx.fill();
  // 营地光环（呼吸）
  const pr = 34 + Math.sin(t*2.2)*4;
  const g = ctx.createRadialGradient(u.x, u.y, 4, u.x, u.y, pr);
  g.addColorStop(0, glow); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(u.x, u.y, pr, 0, Math.PI*2); ctx.fill();
  // 身体
  const bob = Math.sin(t*3 + u.x*0.1)*2;
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(u.x, u.y+bob, 20, 16, 0, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = isRed ? '#E67E22' : '#5DADE2';
  ctx.beginPath(); ctx.ellipse(u.x, u.y+bob-6, 13, 9, 0, 0, Math.PI*2); ctx.fill();
  // 角
  ctx.strokeStyle = isRed ? '#F6DDCC' : '#D6EAF8'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(u.x-11, u.y+bob-12); ctx.lineTo(u.x-18, u.y+bob-24);
  ctx.moveTo(u.x+11, u.y+bob-12); ctx.lineTo(u.x+18, u.y+bob-24);
  ctx.stroke();
  // 眼睛
  ctx.fillStyle = '#FFF8E1';
  ctx.beginPath(); ctx.arc(u.x-6, u.y+bob-6, 3.2, 0, Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(u.x+6, u.y+bob-6, 3.2, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = '#1B1B1B';
  ctx.beginPath(); ctx.arc(u.x-6, u.y+bob-6, 1.5, 0, Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(u.x+6, u.y+bob-6, 1.5, 0, Math.PI*2); ctx.fill();
  // 血条
  const w = 44, hp = u.hp/u.maxHp;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(u.x-w/2, u.y-40, w, 5);
  ctx.fillStyle = hp > 0.5 ? '#66BB6A' : (hp > 0.25 ? '#FFB300' : '#E53935');
  ctx.fillRect(u.x-w/2, u.y-40, w*hp, 5);
  // 名字
  ctx.fillStyle = '#E8F5E9'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(u.name || '野怪', u.x, u.y-46);
  ctx.restore();
}

function render() {
  if (codexOpen) { drawCodex(); return; }
  const T = THEMES[currentTheme];
  ctx.clearRect(0,0,CANVAS_W,CANVAS_H);
  // 顶部HUD背景
  ctx.fillStyle = T.hud;
  ctx.fillRect(0,0,CANVAS_W,HUD_H);
  ctx.strokeStyle = T.hudBorder; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0,HUD_H); ctx.lineTo(CANVAS_W,HUD_H); ctx.stroke();

  // 游戏内容区（y=HUD_H以下）
  ctx.save();
  ctx.translate(0, HUD_H);
  // v14.0: 严格裁剪游戏区，防止战场元素（塔血条/单位）溢出到顶部 HUD
  ctx.beginPath();
  ctx.rect(0, 0, CANVAS_W, CANVAS_H - HUD_H);
  ctx.clip();
  // 淡色背景
  ctx.fillStyle = T.battlefield;
  ctx.fillRect(0,0,CANVAS_W,CANVAS_H);
  // v12.10: 草地纹理叠加（仅游戏内容区，不覆盖HUD）
  if (grassPatternCanvas) {
    const pat = ctx.createPattern(grassPatternCanvas, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H - HUD_H);
    }
  }

  // ===== Buff图标（UI层，不随视口移动）=====
  const buffDefs = [
    {key:'fullRoster', icon:'⚔', name:'全军出击', desc:'四兵种齐全：全体攻击+15%'},
    {key:'meleeMaster', icon:'🛡', name:'近战精通', desc:'刀盾三系齐全：全体反弹10%直接伤害'},
    {key:'archerMaster', icon:'🏹', name:'弓手精通', desc:'弓手三系齐全：全体攻速+10%'},
    {key:'mageMaster', icon:'🔮', name:'法师精通', desc:'法师三系齐全：全体血量+15%'},
    {key:'siegeMaster', icon:'💣', name:'攻城精通', desc:'工程车三系齐全：出兵间隔-2秒'},
  ];
  let bx = 10;
  buffDefs.forEach(b => {
    if (game.myBuffs && game.myBuffs[b.key]) {
      ctx.fillStyle = 'rgba(76,175,80,0.9)';
      ctx.beginPath(); ctx.arc(bx+12, 14, 12, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.textAlign='center';
      ctx.fillText(b.icon, bx+12, 18);
      bx += 28;
    }
  });
  bx = 1190;
  buffDefs.forEach(b => {
    if (game.enemyBuffs && game.enemyBuffs[b.key]) {
      ctx.fillStyle = 'rgba(244,67,54,0.9)';
      ctx.beginPath(); ctx.arc(bx-12, 14, 12, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.textAlign='center';
      ctx.fillText(b.icon, bx-12, 18);
      bx -= 28;
    }
  });
  ctx.textAlign='center';
  let gx = 600;
  if (game.time < 30) {
    ctx.fillStyle = 'rgba(255,193,7,0.9)';
    ctx.fillRect(gx-80, 4, 160, 20);
    ctx.fillStyle = '#000'; ctx.font = '11px sans-serif';
    ctx.fillText('🔒 击杀金币未开放', gx, 18);
  } else if (game.time < 35) {
    ctx.fillStyle = 'rgba(76,175,80,0.9)';
    ctx.fillRect(gx-60, 4, 120, 20);
    ctx.fillStyle = '#000'; ctx.font = '11px sans-serif';
    ctx.fillText('💰 击杀金币已开放', gx, 18);
  }
  const spawnBonus = Math.min(175, Math.floor(game.time/60)*15);
  if (spawnBonus > 0) {
    ctx.fillStyle = 'rgba(156,39,176,0.9)';
    ctx.fillRect(gx-70, 28, 140, 16);
    ctx.fillStyle = '#fff'; ctx.font = '10px sans-serif';
    ctx.fillText('⚡出兵+'+spawnBonus+'%', gx, 40);
  }
  ctx.textAlign='start';

  // ===== 战场层（视口偏移，所有战场元素统一translate）=====
  ctx.save();
  // v12.10: 屏幕震动偏移
  const _shake = getShakeOffset();
  ctx.translate(-viewX*zoom + _shake.sx, -viewY*zoom + _shake.sy);
  ctx.scale(zoom, zoom);

  // ===== v14.0 地形层（阵营分区 / 野区林地 / 边界岩壁 / 中央遗迹广场）=====
  ensureTerrain();
  if (terrainCanvas) {
    const sx = Math.max(0, Math.floor(viewX * TERRAIN_SCALE));
    const sy = Math.max(0, Math.floor(viewY * TERRAIN_SCALE));
    const sw = Math.min(TERRAIN_W - sx, Math.ceil((VIEW_W / zoom) * TERRAIN_SCALE) + 2);
    const sh = Math.min(TERRAIN_H - sy, Math.ceil((VIEW_H / zoom) * TERRAIN_SCALE) + 2);
    if (sw > 0 && sh > 0) {
      ctx.drawImage(terrainCanvas, sx, sy, sw, sh,
        sx / TERRAIN_SCALE, sy / TERRAIN_SCALE, sw / TERRAIN_SCALE, sh / TERRAIN_SCALE);
    }
  }

  // 路：三条独立直路（四层描边：外沿暗边 → 路面 → 路心亮带 → 中线虚线）
  const lanePath = (lane) => {
    const pts = lanePolyline(lane);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 1) 外沿暗边（比路面宽 20，让路"嵌进"地面）
  ctx.lineWidth = Math.round(386 * GEO);
  ctx.strokeStyle = shadeColor(T.road, -26);
  [0,1,2].forEach(l => lanePath(l));
  // 2) 路面主体
  ctx.lineWidth = Math.round(366 * GEO);
  ctx.strokeStyle = T.road;
  [0,1,2].forEach(l => lanePath(l));
  // 3) 路心亮带（被踩实的中央通道）
  ctx.lineWidth = Math.round(246 * GEO);
  ctx.strokeStyle = shadeColor(T.road, 12);
  [0,1,2].forEach(l => lanePath(l));
  // 4) 两侧路缘细线
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  [0,1,2].forEach(l => lanePath(l));
  ctx.lineCap = 'butt';

  // 中线虚线（沿路心，每 90px 一段）
  ctx.save();
  ctx.setLineDash([54, 36]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  LANE_Y.forEach(y => {
    ctx.beginPath();
    // v14.45b 原来写死 1140/3060（GEO=1 基准），地图放大后中线虚线只画在原地一小段
    ctx.moveTo(ROAD_STRAIGHT_X0, y);
    ctx.lineTo(ROAD_STRAIGHT_X1, y);
    ctx.stroke();
  });
  ctx.restore();

  // 路面碎石（固定分布，静态细节）
  if (!lanePebbles.length) buildLanePebbles();
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  lanePebbles.forEach(p => {
    if (p.x < viewX-40 || p.x > viewX + VIEW_W/zoom + 40) return;
    if (p.y < viewY-40 || p.y > viewY + VIEW_H/zoom + 40) return;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r*1.4, p.r, 0, 0, Math.PI*2); ctx.fill();
  });
  ctx.fillStyle=T.textSecondary; ctx.font='14px sans-serif';
  ctx.fillText('上路', 1140, LANE_Y[0]-65);
  ctx.fillText('中路', 1800, LANE_Y[1]-65);
  ctx.fillText('下路', 1140, LANE_Y[2]-65);

  // 中间交战区标记（虚线）
  ctx.strokeStyle=T.roadBorder; ctx.setLineDash([24,24]); ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(1800,300); ctx.lineTo(1800,1860); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle=T.textSecondary; ctx.font='14px sans-serif'; ctx.textAlign='center';
  ctx.fillText('⚔ 交战区 ⚔', 1800, 285); ctx.textAlign='start';

  // v12.10: 战场装饰（树/岩石/草丛）
  drawDecorations();

  // 基地（v12.10: 渐变 + 两侧塔楼 + 低血冒烟 + 金属描边）
  game.towers.filter(t=>t.isBase).forEach(t => {
    const mainC = t.side==='my'?'#1565C0':'#C62828';
    // 基地石台底座
    ctx.fillStyle = '#4a4a5a';
    ctx.beginPath(); ctx.ellipse(t.x, t.y+150, 130, 22, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#5a5a6a';
    ctx.beginPath(); ctx.ellipse(t.x, t.y+146, 120, 18, 0, 0, Math.PI*2); ctx.fill();
    // 菱形主体渐变
    const bgrad = ctx.createLinearGradient(t.x, t.y-150, t.x, t.y+150);
    bgrad.addColorStop(0, shadeColor(mainC, 25));
    bgrad.addColorStop(0.5, mainC);
    bgrad.addColorStop(1, shadeColor(mainC, -25));
    ctx.beginPath();
    ctx.moveTo(t.x, t.y-150); ctx.lineTo(t.x+90, t.y); ctx.lineTo(t.x, t.y+150); ctx.lineTo(t.x-90, t.y);
    ctx.closePath();
    ctx.fillStyle = bgrad;
    ctx.fill();
    // 金属金色渐变描边
    const ggrad = ctx.createLinearGradient(t.x-90, t.y, t.x+90, t.y);
    ggrad.addColorStop(0, '#B8860B'); ggrad.addColorStop(0.5, '#FFD700'); ggrad.addColorStop(1, '#B8860B');
    ctx.strokeStyle=ggrad; ctx.lineWidth=4; ctx.stroke();
    // 高光
    ctx.beginPath();
    ctx.moveTo(t.x, t.y-150); ctx.lineTo(t.x+45, t.y-75); ctx.lineTo(t.x-10, t.y-40);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fill();
    // 两侧小塔楼
    [-1, 1].forEach(s => {
      ctx.fillStyle = shadeColor(mainC, -10);
      ctx.fillRect(t.x + s*110 - 18, t.y - 50, 36, 70);
      ctx.fillStyle = shadeColor(mainC, 15);
      ctx.beginPath();
      ctx.moveTo(t.x+s*110-20, t.y-50); ctx.lineTo(t.x+s*110, t.y-72); ctx.lineTo(t.x+s*110+20, t.y-50);
      ctx.closePath(); ctx.fill();
    });
    // 低血冒烟粒子
    if (t.alive && t.hp/t.maxHp < 0.35 && Math.random() < 0.3) {
      addParticle(t.x + (Math.random()-0.5)*60, t.y - 100, (Math.random()-0.5)*20, -40-Math.random()*30, 0.8, '#555', 4+Math.random()*3);
    }
    ctx.fillStyle='#FFD700'; ctx.font='bold 16px sans-serif'; ctx.textAlign='center';
    ctx.fillText('基地', t.x, t.y+180); ctx.textAlign='start';
    // 血条
    ctx.fillStyle='rgba(0,0,0,0.6)'; rr(ctx, t.x-120, t.y+190, 240, 12, 4); ctx.fill();
    ctx.fillStyle = t.alive?'#4CAF50':'#F44336';
    rr(ctx, t.x-120, t.y+190, 240*(t.hp/t.maxHp), 12, 4); ctx.fill();
  });

  // 塔（v12.10: 石砖纹理 + 旗帜 + 石台 + 攻击光晕 + 废墟碎石）
  game.towers.forEach(t => {
    if (t.isBase) return;
    if (game.prepTime > 0 && t.side === 'enemy') return;
    const mainC = t.side==='my'?'#1565C0':'#C62828';
    if (!t.alive) {
      // 废墟：碎石堆
      ctx.fillStyle='#555';
      ctx.beginPath(); ctx.arc(t.x-10, t.y-5, 8, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(t.x+8, t.y-8, 6, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(t.x, t.y-15, 5, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle='#888';
      ctx.font='14px sans-serif'; ctx.textAlign='center';
      ctx.fillText('废墟', t.x, t.y-30); ctx.textAlign='start';
      return;
    }
    // ---- v14.0 塔：三层石阶 + 收分塔身 + 束腰饰带 + 顶端脉动水晶 ----
    const TW_BOT = 64, TW_TOP = 50, TY_BOT = t.y - 32, TY_TOP = t.y - 128;
    // 落地投影
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(t.x, t.y + 6, 60, 17, 0, 0, Math.PI * 2); ctx.fill();
    // 三层台阶（逐层收窄）
    [[106, t.y - 11, 13], [90, t.y - 22, 12], [74, t.y - 31, 10]].forEach((st, i) => {
      ctx.fillStyle = ['#4E5162', '#5C6070', '#6A6E7E'][i];
      rr(ctx, t.x - st[0] / 2, st[1], st[0], st[2], 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      rr(ctx, t.x - st[0] / 2, st[1], st[0], 2.5, 1); ctx.fill();
    });
    // 塔身梯形（下宽上窄，左右双色渐变出圆柱感）
    ctx.beginPath();
    ctx.moveTo(t.x - TW_BOT / 2, TY_BOT);
    ctx.lineTo(t.x + TW_BOT / 2, TY_BOT);
    ctx.lineTo(t.x + TW_TOP / 2, TY_TOP);
    ctx.lineTo(t.x - TW_TOP / 2, TY_TOP);
    ctx.closePath();
    const tgrad = ctx.createLinearGradient(t.x - TW_BOT / 2, 0, t.x + TW_BOT / 2, 0);
    tgrad.addColorStop(0.00, shadeColor(mainC, -34));
    tgrad.addColorStop(0.32, shadeColor(mainC, 8));
    tgrad.addColorStop(0.62, shadeColor(mainC, -4));
    tgrad.addColorStop(1.00, shadeColor(mainC, -42));
    ctx.fillStyle = tgrad;
    ctx.fill();
    // 石砖横缝
    ctx.strokeStyle = 'rgba(0,0,0,0.24)'; ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const yy = TY_TOP + (TY_BOT - TY_TOP) * i / 6;
      const halfW = (TW_TOP + (TW_BOT - TW_TOP) * i / 6) / 2;
      ctx.beginPath(); ctx.moveTo(t.x - halfW, yy); ctx.lineTo(t.x + halfW, yy); ctx.stroke();
    }
    // 竖向砖缝
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(t.x + k * 15, TY_TOP + 5);
      ctx.lineTo(t.x + k * 19, TY_BOT);
      ctx.stroke();
    }
    // 束腰阵营饰带
    ctx.fillStyle = shadeColor(mainC, 36);
    ctx.fillRect(t.x - TW_BOT / 2 - 2, TY_BOT - 27, TW_BOT + 4, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(t.x - TW_BOT / 2 - 2, TY_BOT - 27, TW_BOT + 4, 2.5);
    // 塔顶平台
    ctx.fillStyle = shadeColor(mainC, 16);
    rr(ctx, t.x - 39, TY_TOP - 9, 78, 12, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rr(ctx, t.x - 39, TY_TOP - 9, 78, 3, 1.5); ctx.fill();

    // 顶端水晶（脉动辉光）
    const pulse = 0.72 + Math.sin(game.time * 3 + t.x) * 0.28;
    const cwy = TY_TOP - 28;
    ctx.save();
    ctx.shadowColor = t.side === 'my' ? '#4FC3F7' : '#FF6B6B';
    ctx.shadowBlur = 20 * pulse;
    ctx.fillStyle = t.side === 'my' ? '#8FE0FF' : '#FFA8A8';
    ctx.beginPath();
    ctx.moveTo(t.x, cwy - 19); ctx.lineTo(t.x + 12, cwy + 1);
    ctx.lineTo(t.x, cwy + 17); ctx.lineTo(t.x - 12, cwy + 1);
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.70)';
    ctx.beginPath();
    ctx.moveTo(t.x, cwy - 14); ctx.lineTo(t.x + 4, cwy - 2);
    ctx.lineTo(t.x, cwy + 6); ctx.lineTo(t.x - 4, cwy - 2);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    // 旗帜（飘动）
    const flagWave = Math.sin(game.time*6 + t.x) * 3;
    ctx.strokeStyle = '#6B4A2A'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(t.x - 42, TY_TOP - 8); ctx.lineTo(t.x - 42, TY_TOP - 34); ctx.stroke();
    ctx.fillStyle = t.side==='my'?'#FFD700':'#FF5252';
    ctx.beginPath();
    ctx.moveTo(t.x - 42, TY_TOP - 34);
    ctx.lineTo(t.x - 24 + flagWave, TY_TOP - 30);
    ctx.lineTo(t.x - 42, TY_TOP - 24);
    ctx.closePath(); ctx.fill();
    // 攻击光晕（刚攻击过：atkTimer接近1.0即刚开火）
    if (t.atkTimer > 0.85) {
      ctx.save();
      ctx.shadowColor = '#FFEB3B'; ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(255,235,59,0.6)';
      ctx.beginPath(); ctx.arc(t.x, t.y-120, 10, 0, Math.PI*2); ctx.fill();
      ctx.restore();
    }
    // 血条
    const pct = t.hp/t.maxHp;
    ctx.fillStyle='rgba(0,0,0,0.6)'; rr(ctx, t.x-45, t.y+9, 90, 10, 3); ctx.fill();
    ctx.fillStyle = pct>0.5?'#4CAF50':pct>0.25?'#FF9800':'#F44336';
    rr(ctx, t.x-45, t.y+9, 90*pct, 10, 3); ctx.fill();
  });

  // 祭坛渲染（主基地即祭坛：点基地打开全屏选英雄界面）
  game.altars.forEach(altar => {
    if (altar.x < viewX-200 || altar.x > viewX + VIEW_W/zoom + 200) return;
    ctx.save();
    ctx.textAlign = 'center';
    // 石台底座
    ctx.fillStyle = '#5a5a6a';
    ctx.beginPath(); ctx.ellipse(altar.x, altar.y+50, 150, 20, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#6a6a7a';
    ctx.beginPath(); ctx.ellipse(altar.x, altar.y+46, 138, 16, 0, 0, Math.PI*2); ctx.fill();
    // 招募徽章（阵亡待复活的英雄数 + 总名额）
    const myOwned = altar.side==='my' ? unlockedHeroCount('my') : unlockedHeroCount('enemy');
    const myLimit = altar.side==='my' ? heroSlotsLimit('my') : heroSlotsLimit('enemy');
    const myDead = altar.slots.filter(s=>s.unlocked && (s.state==='dead'||s.state==='reviving')).length;
    ctx.fillStyle = altar.side==='my' ? '#4FC3F7' : '#EF5350';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('基地·英雄祭坛', altar.x, altar.y-175);
    ctx.fillStyle = '#FFD700'; ctx.font = 'bold 12px sans-serif';
    ctx.fillText('点基地招募 ' + myOwned + '/' + myLimit, altar.x, altar.y-158);
    if (myDead > 0) {
      ctx.fillStyle = '#F44336'; ctx.font = 'bold 12px sans-serif';
      ctx.fillText('💀 阵亡' + myDead + '名·可复活', altar.x, altar.y-140);
    } else {
      ctx.fillStyle = '#8BC34A'; ctx.font = '11px sans-serif';
      ctx.fillText('点击查看/管理英雄', altar.x, altar.y-140);
    }
    ctx.restore();
    ctx.textAlign = 'start';
  });

  // 单位（视口内，去掉旧的translate/scale）
  // v14.69j: 受控英雄最后画（Z 序最高，防止被兵线糊住）
  const _cwU = (function () {
    if (game._cwT !== game.time) {
      game._cwT = game.time;
      game._cwU = (typeof getControlledHero === 'function') ? getControlledHero() : null;
    }
    return game._cwU;
  })();
  const _drawUnits = (_cwU && _cwU.hp > 0) ? game.units.filter(function (x) { return x !== _cwU; }).concat([_cwU]) : game.units;
  game._hudBars = game._hudBars || []; game._hudBars.length = 0; // v14.69k 顶层血条队列（每帧重置）
  // v14.69k 血条绘制共用函数：场景层（普通单位）与顶层 UI（受控英雄 + 射程内敌兵）复用同一套样式
  function _drawBar(rec) {
    const u = rec.u, bw = rec.bw, bh = rec.bh, bx = rec.bx, by = rec.by, pct = rec.pct, s = rec.s;
    // 外框
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    rr(ctx, bx - 1.5, by - 1.5, bw + 3, bh + 3, (bh + 3) / 2); ctx.fill();
    // 槽底
    ctx.fillStyle = 'rgba(28,34,30,0.92)';
    rr(ctx, bx, by, bw, bh, bh / 2); ctx.fill();
    // 填充（阵营色渐变）+ 顶部高光
    if (pct > 0) {
      const c1 = u.side === 'my' ? '#6FE07E' : '#FF8A7A';
      const c2 = u.side === 'my' ? '#2E9E4F' : '#C62828';
      const hg = ctx.createLinearGradient(bx, by, bx, by + bh);
      hg.addColorStop(0, c1); hg.addColorStop(1, c2);
      ctx.fillStyle = hg;
      rr(ctx, bx, by, Math.max(bh, bw * pct), bh, bh / 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      rr(ctx, bx + 1, by + 1, Math.max(1, bw * pct - 2), bh / 2 - 0.5, (bh / 2) / 2); ctx.fill();
    }
    // 英雄分段刻度（每 25% 一格）
    if (u.isHero) {
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1;
      for (let q = 1; q < 4; q++) {
        const qx = bx + bw * q / 4;
        ctx.beginPath(); ctx.moveTo(qx, by + 0.5); ctx.lineTo(qx, by + bh - 0.5); ctx.stroke();
      }
    }
    // L1 斩杀刻度 | 可斩杀 = 整条纯白 + 白框脉冲 + 右侧白旗；不可斩杀 = 细淡白线
    const _cL = rec.ctl;
    if (rec.l1 && _cL) {
      const _pred = predictNextHit(_cL, u);
      const _frac = Math.max(0, _pred / Math.max(1, u.maxHp));
      const _kill = _pred >= u.hp;
      const _tx = bx + bw * Math.max(0, pct - _frac);
      if (!_kill) {
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        ctx.fillRect(_tx - 1, by - 1, 2, bh + 2);
      } else {
        const _pulse = 0.55 + 0.40 * Math.sin(game.time * 11);
        ctx.strokeStyle = 'rgba(255,255,255,' + _pulse.toFixed(3) + ')';
        ctx.lineWidth = 2;
        rr(ctx, bx - 2, by - 2, bw + 4, bh + 4, (bh + 4) / 2); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(bx, by, bw, bh);
        const _fx = bx + bw + 3;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(_fx, by - 3);
        ctx.lineTo(_fx - 6, by - 12);
        ctx.lineTo(_fx + 6, by - 12);
        ctx.closePath(); ctx.fill();
      }
    }
    // 名字 + 英雄等级（顶层血条与场景层同一套口径）
    if (rec.name) {
      ctx.fillStyle = u.side === 'my' ? '#4FC3F7' : '#EF5350';
      ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(rec.name, u.x, u.y - s * 3 - 30);
      if (u.isHero) {
        ctx.fillStyle = '#FFD700'; ctx.font = 'bold 14px sans-serif';
        ctx.fillText('Lv.' + u.level, u.x, u.y - s * 3 - 48);
      }
      ctx.textAlign = 'start';
    }
  }

  _drawUnits.forEach(u => {
    if (u.isMonster) { drawMonster(u); return; }
    const def = UNIT_TYPES[u.type] || { color:'#9E9E9E', size:12, shape:'square' };
    const s = def.size;
    // v14.71：受控英雄整体放 1.18×，成为视觉焦点
    const _hsc = (u === _cwU) ? S1UI.heroScale : 1;
    // v12.10: 脚下柔和阴影（椭圆渐变）
    ctx.save();
    const shGrad = ctx.createRadialGradient(u.x, u.y+28, 2, u.x, u.y+28, 28);
    shGrad.addColorStop(0, 'rgba(0,0,0,0.35)');
    shGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath(); ctx.ellipse(u.x, u.y+28, 28, 9, 0, 0, Math.PI*2); ctx.fill();
    ctx.restore();
    // v14.71：脚下阵营细环 —— 画在阴影之上，乱战时一眼分清敌我（不喧宾夺主）
    {
      const rr0 = u.isHero ? 34 : (s * 3 * 0.55);
      ctx.save();
      ctx.strokeStyle = u.side === 'my' ? 'rgba(110,205,255,0.45)' : 'rgba(255,105,105,0.45)';
      ctx.lineWidth = u.isHero ? 3 : 1.8;
      ctx.beginPath(); ctx.ellipse(u.x, u.y + 28, rr0, rr0 * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    const spriteKey = typeToSprite[u.type];
    const sprite = spriteKey ? spriteImgs[spriteKey] : null;
    const flip = u.side!=='my'; // my方朝右不翻转，enemy方朝左翻转
    // 需要镜像翻转的兵种（原图朝左），与1v1统一
    const flipTypes = ['mage','ice','arcane','fire','musketeer','melee','barbarian','archer','cannon','siege','rocket','tesla'];
    const needFlip = flipTypes.includes(u.type);
    const doFlip = (u.side==='my') === needFlip; // my方朝右需翻转，enemy方朝左不需翻转

    // 动画偏移
    let animY = 0, animScale = 1, animRot = 0, animX = 0;
    if (u.animState === 'walk') {
      // 走路：上下弹跳 + 左右摇摆
      const phase = game.time*12 + u.x*0.15;
      animY = Math.abs(Math.sin(phase)) * -2.5;  // 双脚交替弹跳
      animRot = Math.sin(phase) * 0.08;           // 身体左右倾
    } else if (u.animState === 'attack') {
      // 攻击：向前冲刺 + 前倾
      const p = (u._animT||0)/0.25;
      animX = Math.sin(p*Math.PI) * 6;           // 前冲6px
      animY = Math.sin(p*Math.PI) * -2;
      animRot = -0.15;                            // 前倾
      animScale = 1.1;
    } else if (u.animState === 'cast') {
      // 施法：后仰 + 发光脉动
      const p = (u._animT||0)/0.25;
      animY = -2 + Math.sin(p*Math.PI)*-3;
      animRot = 0.1;                              // 后仰
      animScale = 1.05;
    } else {
      animY = Math.sin(game.time*3 + u.x*0.05) * 1.5; // 呼吸
    }

    // ===== v14.69i 帧动画优先（有 manifest 且加载成功的单位）=====
    // 条带自带位移/前冲/呼吸，程序化 animX/animY/animRot 不再叠加（否则双重抖动）；
    // 只保留 animScale——攻击 1.1 / 施法 1.05 的"打击强调"仍由程序化提供。
    if (drawAnimUnit(u, doFlip, 0, 0, animScale * _hsc, 0)) { return; }

    // ===== 优先贴立绘（3倍放大）=====
    {
      const pKey = typeToPortrait[u.type];
      const pImg = pKey ? portraitImgs[pKey] : null;
      if (pImg && pImg.complete && pImg.naturalWidth > 0 && pImg._ready) {
        // 阵营色：我方蓝，敌方红
        const sideColor = u.side==='my' ? 'rgba(79,195,247,0.35)' : 'rgba(239,83,80,0.35)';
        const sideBorder = u.side==='my' ? '#4FC3F7' : '#EF5350';
        // 脚下阵营光环（×3）
        ctx.save();
        ctx.beginPath(); ctx.ellipse(u.x, u.y+24, 42, 15, 0, 0, Math.PI*2);
        ctx.fillStyle = sideColor; ctx.fill();
        ctx.strokeStyle = sideBorder; ctx.lineWidth = 3; ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.translate(u.x + (doFlip?-animX*3:animX*3), u.y + animY*3);
        if (doFlip) ctx.scale(-1, 1);
        ctx.rotate(animRot);
        ctx.scale(animScale*3*_hsc, animScale*3*_hsc);
        const sc = 1.4;
        const iw = 22 * sc, ih = 28 * sc * 0.8;
        ctx.drawImage(pImg, -iw/2, -ih + 4, iw, ih);
        // 血条（×3）
        if (u.hp < u.maxHp) {
          const bw = 22;
          ctx.fillStyle = 'rgba(0,0,0,0.7)';
          ctx.fillRect(-bw/2, -ih + 1, bw, 4);
          ctx.fillStyle = u.side==='my' ? '#4CAF50' : '#F44336';
          ctx.fillRect(-bw/2, -ih + 1, bw * (u.hp/u.maxHp), 4);
        }
        ctx.restore();
        // 名字（×3）
        if (u.isHero) {
          // 英雄：名字+等级+血条（不显示经验条）
          ctx.fillStyle = u.side==='my' ? '#4FC3F7' : '#EF5350';
          ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(u.name, u.x, u.y - 120);
          ctx.fillStyle = '#FFD700'; ctx.font = 'bold 12px sans-serif';
          ctx.fillText('Lv.'+u.level, u.x, u.y - 106);
          // 血条（英雄头顶始终显示）
          const hpW = 50, hpH = 5;
          ctx.fillStyle = 'rgba(0,0,0,0.7)';
          ctx.fillRect(u.x-hpW/2, u.y-60, hpW, hpH);
          ctx.fillStyle = u.side==='my' ? '#4CAF50' : '#F44336';
          ctx.fillRect(u.x-hpW/2, u.y-60, hpW * Math.max(0, u.hp/u.maxHp), hpH);
          ctx.strokeStyle = '#333'; ctx.lineWidth = 1;
          ctx.strokeRect(u.x-hpW/2, u.y-60, hpW, hpH);
        } else {
          ctx.fillStyle = u.side==='my' ? '#4FC3F7' : '#EF5350';
          ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(u.name || (UNIT_TYPES[u.type] && UNIT_TYPES[u.type].name) || '单位', u.x, u.y - 104);
        }
        ctx.textAlign = 'start';
        return;
      }
    }

    // ===== Canvas分部件绘制（带走路/攻击/施法动画，3倍放大）=====
    {
      const walkPhase = game.time*10 + u.x*0.15;
      const sc = 1.8;
      ctx.save();
      ctx.translate(u.x + (doFlip?-animX*3:animX*3), u.y + animY*3);
      if (doFlip) ctx.scale(-1, 1);
      ctx.rotate(animRot);
      ctx.scale(animScale*sc*3*_hsc, animScale*sc*3*_hsc);

      const t = u.type;
      const p = (u._animT||0)/0.25;
      const my = u.side==='my';

      // 腿+靴子
      if (u.animState === 'walk') {
        const sw = Math.sin(walkPhase) * 3.5;
        ctx.fillStyle = '#2a1f14';
        ctx.fillRect(-4 - sw, 4, 3, 6);
        ctx.fillRect(1.5 + sw, 4, 3, 6);
        ctx.fillStyle = '#3a3a4a';
        ctx.fillRect(-4.5 - sw, 9, 3.5, 1.5);
        ctx.fillRect(1 + sw, 9, 3.5, 1.5);
      } else {
        ctx.fillStyle = '#2a1f14';
        ctx.fillRect(-3.5, 4, 3, 6);
        ctx.fillRect(1, 4, 3, 6);
        ctx.fillStyle = '#3a3a4a';
        ctx.fillRect(-4, 9, 3.5, 1.5);
        ctx.fillRect(0.5, 9, 3.5, 1.5);
      }

      if (['mage','ice','arcane','fire','darkfire'].includes(t)) {
        const robeC = {mage:'#A0826D', ice:'#5D8BD9', arcane:'#9B59B6', fire:'#8B1A1A', darkfire:'#5C0A0A'}[t];
        const hatC = {ice:'#3A7BC8', arcane:'#7D3C98', fire:'#C0392B', darkfire:'#6B0000', mage:'#6B4226'}[t];
        const gemC = {ice:'#85C1E9', arcane:'#D2B4DE', fire:'#FF6B6B', darkfire:'#FF3333', mage:'#F4D03F'}[t];
        const bodyC = my ? robeC : shade(robeC,-25);
        const grad = ctx.createLinearGradient(0,-5,0,8);
        grad.addColorStop(0, shade(bodyC,15));
        grad.addColorStop(1, bodyC);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-5.5, -3); ctx.lineTo(5.5, -3); ctx.lineTo(7, 8); ctx.lineTo(-7, 8);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(-5.5, 0, 11, 1.2);
        ctx.fillStyle = '#FDBCB4';
        ctx.beginPath(); ctx.arc(0, -6.5, 3.8, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = my ? hatC : shade(hatC,-20);
        ctx.beginPath();
        ctx.moveTo(0, -16); ctx.lineTo(-5, -6); ctx.lineTo(5, -6);
        ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, -6, 6.5, 1.5, 0, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = gemC;
        ctx.beginPath(); ctx.arc(0, -15.5, 1.2, 0, Math.PI*2); ctx.fill();
        if (u.ultActive > 0) {
          ctx.strokeStyle = gemC; ctx.lineWidth = 2;
          ctx.shadowColor = gemC; ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.arc(0, 0, 14 + Math.sin(game.time*8)*2, 0, Math.PI*2); ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = '#6B4226'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(5, -3); ctx.lineTo(9, -16); ctx.stroke();
          ctx.fillStyle = gemC;
          ctx.shadowColor = gemC; ctx.shadowBlur = 15;
          ctx.beginPath(); ctx.arc(9, -17, 4, 0, Math.PI*2); ctx.fill();
          ctx.shadowBlur = 0;
        } else {
          let ang = 0.3;
          if (u.animState === 'cast') ang = -1.2 + Math.sin(p*Math.PI) * 1.6;
          else if (u.animState === 'walk') ang = 0.3 + Math.sin(walkPhase)*0.08;
          ctx.save();
          ctx.translate(4, -2); ctx.rotate(ang);
          ctx.strokeStyle = '#6B4226'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(12, 0); ctx.stroke();
          if (u.animState === 'cast') { ctx.shadowColor = gemC; ctx.shadowBlur = 15; }
          ctx.fillStyle = gemC;
          ctx.beginPath(); ctx.arc(13, 0, 3.5, 0, Math.PI*2); ctx.fill();
          ctx.restore();
        }
      }
      else if (t === 'paladin') {
        const armorC = my ? '#C8D0D8' : '#7A828A';
        const grad = ctx.createLinearGradient(0,-5,0,8);
        grad.addColorStop(0, shade(armorC,20));
        grad.addColorStop(1, armorC);
        ctx.fillStyle = grad;
        ctx.fillRect(-5, -5, 10, 13);
        ctx.fillStyle = '#D4AC0D';
        ctx.fillRect(-5, -5, 10, 1.5);
        ctx.fillRect(-5, 6, 10, 1.5);
        ctx.fillStyle = armorC;
        ctx.beginPath(); ctx.arc(0, -8, 4, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = '#888'; ctx.lineWidth = 0.5;
        ctx.beginPath(); ctx.moveTo(-3, -8); ctx.lineTo(3, -8); ctx.stroke();
        ctx.fillStyle = '#D4AC0D';
        ctx.fillRect(-1, -12, 2, 3);
        const shieldC = u.ultActive > 0 ? '#FFD700' : '#2E5C8A';
        ctx.fillStyle = shieldC;
        ctx.shadowColor = u.ultActive>0?'#FFD700':'transparent';
        ctx.shadowBlur = u.ultActive>0?15:0;
        ctx.beginPath(); ctx.ellipse(-6.5, 0, 3.5, 6, 0, 0, Math.PI*2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#D4AC0D';
        ctx.beginPath(); ctx.arc(-6.5, 0, 1.5, 0, Math.PI*2); ctx.fill();
        let ang = -0.4;
        if (u.animState === 'attack') ang = -1.5 + Math.sin(p*Math.PI) * 2.2;
        else if (u.animState === 'walk') ang = -0.4 + Math.sin(walkPhase)*0.1;
        ctx.save();
        ctx.translate(5, -2); ctx.rotate(ang);
        ctx.fillStyle = '#E8E8E8';
        ctx.beginPath();
        ctx.moveTo(0, -1); ctx.lineTo(14, -0.5); ctx.lineTo(14, 0.5); ctx.lineTo(0, 1);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#D4AC0D';
        ctx.fillRect(-2, -2, 2.5, 4);
        ctx.restore();
      }
      else if (t === 'barbarian') {
        const skinC = my ? '#E8B89A' : '#A08060';
        ctx.fillStyle = skinC;
        ctx.fillRect(-4.5, -5, 9, 13);
        ctx.fillStyle = shade(skinC,-20);
        ctx.fillRect(-4.5, -5, 3, 13);
        ctx.beginPath(); ctx.arc(0, -8, 4, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#6B3410';
        ctx.beginPath(); ctx.arc(0, -9.5, 4, Math.PI*0.8, Math.PI*2.2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, -6, 2.5, 2, 0, 0, Math.PI); ctx.fill();
        let ang = 0.7;
        if (u.animState === 'attack') ang = -2.2 + Math.sin(p*Math.PI) * 2.8;
        else if (u.ultActive > 0) ang = game.time * 12;
        ctx.save();
        ctx.translate(5, 0); ctx.rotate(ang);
        ctx.strokeStyle = '#5D3A1A'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(14, 0); ctx.stroke();
        ctx.fillStyle = '#9AA0A6';
        ctx.beginPath();
        ctx.moveTo(12, -5); ctx.lineTo(16, -3); ctx.lineTo(16, 3); ctx.lineTo(12, 5);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        if (u.ultActive > 0) {
          ctx.strokeStyle = '#FFA500'; ctx.lineWidth = 2;
          ctx.shadowColor = '#FFA500'; ctx.shadowBlur = 12;
          for (let i=0;i<4;i++){
            const a = game.time*8 + i*1.57;
            ctx.beginPath(); ctx.arc(0, 0, 6+i*3, a, a+1.8); ctx.stroke();
          }
          ctx.shadowBlur = 0;
        }
      }
      else if (t === 'minion') {
        if ((u.side==='my') === doFlip) ctx.scale(-1, 1); // v14.0: 统一朝向，默认朝右绘制
        // v14.0: 长矛盾兵造型（取代原灰色圆球），阵营色区分
        const bodyBase = my ? '#2F6DA6' : '#A63434';
        const trimC = my ? '#8ECBF0' : '#E5A09C';
        // 盾牌（左侧）
        ctx.fillStyle = my ? 'rgba(38,88,138,0.96)' : 'rgba(148,44,44,0.96)';
        ctx.beginPath(); ctx.ellipse(-6.6, -1.2, 3.3, 6.6, 0, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = trimC; ctx.lineWidth = 0.9; ctx.stroke();
        ctx.fillStyle = trimC;
        ctx.fillRect(-7.0, -3.6, 1.2, 5.2);
        ctx.fillRect(-6.5, -4.8, 2.9, 1.1);
        // 躯干
        const bg = ctx.createLinearGradient(-5, -8, 5, 5);
        bg.addColorStop(0, shade(bodyBase, 24));
        bg.addColorStop(1, shade(bodyBase, -20));
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(-4, -8.4); ctx.lineTo(4, -8.4); ctx.lineTo(4.8, 4); ctx.lineTo(-4.8, 4);
        ctx.closePath(); ctx.fill();
        // 胸甲横纹 + 腰带
        ctx.fillStyle = 'rgba(0,0,0,0.26)';
        ctx.fillRect(-4.2, -3.6, 8.4, 1);
        ctx.fillRect(-4.5, 0, 9, 1);
        ctx.fillStyle = '#6B4A22';
        ctx.fillRect(-4.8, 2.4, 9.6, 1.6);
        // 头盔
        ctx.fillStyle = '#C9D2DA';
        ctx.beginPath(); ctx.arc(0, -10.6, 4.4, Math.PI, 0); ctx.fill();
        ctx.fillRect(-4.4, -10.6, 8.8, 2.6);
        ctx.fillStyle = '#2A2F35';
        ctx.fillRect(-3.4, -9.1, 6.8, 1.3);
        // 阵营缨饰
        ctx.fillStyle = my ? '#4FC3F7' : '#EF5350';
        ctx.beginPath();
        ctx.moveTo(-1.1, -13.4); ctx.lineTo(0.6, -15.2); ctx.lineTo(1.4, -13.2); ctx.lineTo(0.2, -10.2);
        ctx.closePath(); ctx.fill();
        // 长矛（右侧，攻击时前刺）
        let spearA = -0.5, spearX = 0;
        if (u.animState === 'attack') { spearA = -0.5 + Math.sin(p*Math.PI) * 1.0; spearX = Math.sin(p*Math.PI) * 2.2; }
        else if (u.animState === 'walk') spearA = -0.5 + Math.sin(walkPhase)*0.07;
        ctx.save();
        ctx.translate(3.6 + spearX, 1.2); ctx.rotate(spearA);
        ctx.strokeStyle = '#6B4A22'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -13); ctx.stroke();
        ctx.fillStyle = '#DDE4EA';
        ctx.beginPath(); ctx.moveTo(-1.5, -13); ctx.lineTo(0, -17); ctx.lineTo(1.5, -13); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      else if (t === 'fighter') {
        ctx.fillStyle = '#4a4a6e';
        ctx.fillRect(-4, 2, 8, 6);
        const skinC = my ? '#E8B89A' : '#A08060';
        ctx.fillStyle = skinC;
        ctx.fillRect(-4, -5, 8, 7);
        ctx.strokeStyle = shade(skinC,-25); ctx.lineWidth = 0.5;
        ctx.beginPath(); ctx.moveTo(-2, -3); ctx.lineTo(2, -3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-2, -1); ctx.lineTo(2, -1); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -8, 3.8, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#3a3a4a';
        ctx.beginPath(); ctx.arc(0, -9.5, 3.8, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#FFF';
        if (u.animState === 'attack') {
          const punch = Math.sin(game.time*10) > 0 ? 1 : -1;
          ctx.fillRect(punch>0 ? 4 : -7, -3, 5, 2);
          ctx.fillRect(punch>0 ? -7 : 4, -3, 3, 2);
        } else {
          ctx.fillRect(4, -3, 3.5, 2);
          ctx.fillRect(-7.5, -3, 3.5, 2);
        }
        if (u.ultActive > 0) {
          ctx.fillStyle = '#FFF';
          ctx.fillRect(3, -14, 3.5, 10);
          ctx.shadowColor = '#FFD700'; ctx.shadowBlur = 10;
          ctx.fillStyle = '#FFD700';
          ctx.beginPath(); ctx.arc(4.5, -15, 3, 0, Math.PI*2); ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
      else if (t === 'melee') {
        if ((u.side==='my') === doFlip) ctx.scale(-1, 1); // v14.0: 统一朝向，默认朝右绘制
        // v14.0: 重甲刀盾手
        const plateC = my ? '#6C7B88' : '#8A6A6A';
        const edgeC = my ? '#AFC3D2' : '#D0A8A8';
        // 大盾（左）
        ctx.fillStyle = my ? '#31506B' : '#6B2E2E';
        ctx.beginPath(); ctx.ellipse(-7, -0.5, 5.2, 8.4, 0, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = edgeC; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = edgeC;
        ctx.fillRect(-7.7, -4.6, 1.5, 8);
        ctx.fillRect(-9.6, -1.3, 7.2, 1.5);
        // 躯干（重甲）
        const pg = ctx.createLinearGradient(-5,-7,5,5);
        pg.addColorStop(0, shade(plateC, 26));
        pg.addColorStop(1, shade(plateC, -22));
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.moveTo(-4.8,-7); ctx.lineTo(4.8,-7); ctx.lineTo(5.6,4); ctx.lineTo(-5.6,4);
        ctx.closePath(); ctx.fill();
        // 肩甲
        ctx.fillStyle = shade(plateC, 34);
        ctx.beginPath(); ctx.ellipse(-4.6,-6.2,3.4,2.4,0,0,Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(4.6,-6.2,3.4,2.4,0,0,Math.PI*2); ctx.fill();
        // 甲片
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(-4.9,-3.6,9.8,1);
        ctx.fillRect(-5.3,0.2,10.6,1);
        ctx.fillRect(-5.6,3,11.2,0.9);
        // 头盔（全覆盖）+ 缨
        ctx.fillStyle = shade(plateC, 14);
        ctx.beginPath(); ctx.arc(0,-9.8,4.2,Math.PI,0); ctx.fill();
        ctx.fillRect(-4.2,-9.8,8.4,3);
        ctx.fillStyle = '#22272C';
        ctx.fillRect(-3.6,-8.4,7.2,1.3);
        ctx.fillStyle = my ? '#4FC3F7' : '#EF5350';
        ctx.fillRect(-0.7,-14.2,1.4,4.6);
        // 直刀（右）
        let bladeA = 0.4;
        if (u.animState === 'attack') bladeA = 0.4 - Math.sin(p*Math.PI) * 2.0;
        else if (u.animState === 'walk') bladeA = 0.4 + Math.sin(walkPhase)*0.1;
        ctx.save();
        ctx.translate(4.6, -1); ctx.rotate(bladeA);
        ctx.fillStyle = '#5A3D1E'; ctx.fillRect(-1,-9.5,2,4);
        const bg2 = ctx.createLinearGradient(0,-16,0,-6);
        bg2.addColorStop(0,'#F2F6F9'); bg2.addColorStop(1,'#9FAAB4');
        ctx.fillStyle = bg2;
        ctx.beginPath();
        ctx.moveTo(-1.1,-9.5); ctx.lineTo(-1.6,-16.6); ctx.lineTo(0,-18); ctx.lineTo(1.4,-16.4); ctx.lineTo(1.1,-9.5);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      else if (t === 'archer' || t === 'musketeer' || t === 'ranger' || t === 'crossbow') {
        if ((u.side==='my') === doFlip) ctx.scale(-1, 1); // v14.0: 统一朝向，默认朝右绘制
        // v14.0: 远程兵种（兜帽/帽饰 + 专属武器）
        const cloak = { archer:'#2F6B3A', musketeer:'#8A6A1E', ranger:'#24552C', crossbow:'#2C4A66' }[t];
        const skinC = my ? '#E8B89A' : '#A08060';
        const cBody = my ? cloak : shade(cloak, -22);
        // 斗篷/风衣
        const cg = ctx.createLinearGradient(-5,-7,5,6);
        cg.addColorStop(0, shade(cBody, 22));
        cg.addColorStop(1, shade(cBody, -25));
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.moveTo(-4.2,-6); ctx.lineTo(4.2,-6); ctx.lineTo(5.2,5.5); ctx.lineTo(-5.2,5.5);
        ctx.closePath(); ctx.fill();
        // 胸带
        ctx.fillStyle = '#5B3A18';
        ctx.fillRect(-4.6,-1.6,9.6,1.4);
        // 头
        ctx.fillStyle = skinC;
        ctx.beginPath(); ctx.arc(0,-8.8,3.6,0,Math.PI*2); ctx.fill();
        // 帽子
        if (t === 'musketeer') {
          ctx.fillStyle = '#3A2E1A';
          ctx.beginPath(); ctx.moveTo(-5,-10.6); ctx.lineTo(5,-10.6); ctx.lineTo(2,-14.4); ctx.lineTo(-2,-14.4); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#D4A82A';
          ctx.fillRect(-5.2,-10.8,10.4,1.2);
        } else {
          // 兜帽
          ctx.fillStyle = shade(cBody, -12);
          ctx.beginPath(); ctx.arc(0,-9.4,4.4,Math.PI*1.02,Math.PI*2.02); ctx.fill();
          ctx.beginPath(); ctx.moveTo(-4.4,-9.4); ctx.lineTo(-3.4,-5.2); ctx.lineTo(-2,-9); ctx.closePath(); ctx.fill();
          ctx.fillRect(-4.4,-9.6,8.8,4.6);
          ctx.fillStyle = skinC;
          ctx.beginPath(); ctx.arc(-0.6,-8.4,2.2,0,Math.PI*2); ctx.fill();
        }
        // 武器
        if (t === 'musketeer') {
          let ang = -0.05;
          if (u.animState === 'attack') ang = -0.05 + Math.sin(p*Math.PI)*-0.18;
          ctx.save(); ctx.translate(3.6,-3); ctx.rotate(ang);
          ctx.fillStyle = '#4A3520'; ctx.fillRect(-2,0.4,4,1.8);
          ctx.fillStyle = '#6E5842'; ctx.fillRect(-1,1.2,2,3.2);
          const gm = ctx.createLinearGradient(0,0.5,16,0.5);
          gm.addColorStop(0,'#9AA6B2'); gm.addColorStop(1,'#5E6870');
          ctx.fillStyle = gm; ctx.fillRect(0,-0.2,15,1.4);
          ctx.fillStyle = '#3A3F44'; ctx.fillRect(9,-0.6,1.6,2.2);
          if (u.animState === 'attack') {
            ctx.fillStyle = 'rgba(255,214,102,0.95)';
            ctx.beginPath(); ctx.arc(16.6,0.5,2.4,0,Math.PI*2); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.8)';
            ctx.beginPath(); ctx.arc(17.4,0.5,1.1,0,Math.PI*2); ctx.fill();
          }
          ctx.restore();
        } else if (t === 'archer' || t === 'ranger') {
          const R = t === 'ranger' ? 10 : 8;
          const aim = u.animState === 'attack' ? Math.sin(p*Math.PI)*0.25 : 0;
          ctx.save(); ctx.translate(2.6,-2.5); ctx.rotate(aim);
          ctx.strokeStyle = '#8A6A2E'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(0,0,R,-1.15,1.15); ctx.stroke();
          ctx.strokeStyle = 'rgba(230,230,230,0.85)'; ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(Math.cos(-1.15)*R, Math.sin(-1.15)*R);
          ctx.lineTo(Math.cos(1.15)*R, Math.sin(1.15)*R);
          ctx.stroke();
          if (u.animState === 'attack') {
            ctx.strokeStyle = '#D9C08A'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(-1,0); ctx.lineTo(R+4,0); ctx.stroke();
          }
          ctx.restore();
          if (t === 'ranger') {
            ctx.fillStyle = '#6B4A22';
            ctx.fillRect(-6.6,-6.5,2.4,7.5);
          }
        } else {
          // crossbow 弩
          let ang = -0.1;
          if (u.animState === 'attack') ang = -0.1 + Math.sin(p*Math.PI)*-0.12;
          ctx.save(); ctx.translate(3.4,-2.6); ctx.rotate(ang);
          ctx.fillStyle = '#5A3D1E'; ctx.fillRect(-1.6,0.2,10,1.8);
          ctx.fillStyle = '#7A6448'; ctx.fillRect(-1.6,-2.6,3.2,3.2);
          ctx.strokeStyle = '#3E4C58'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(7,-3.4); ctx.lineTo(7,3.6); ctx.stroke();
          ctx.strokeStyle = 'rgba(220,220,220,0.75)'; ctx.lineWidth = 0.7;
          ctx.beginPath(); ctx.moveTo(7,-3.4); ctx.lineTo(1.4,0.6); ctx.lineTo(7,3.6); ctx.stroke();
          if (u.animState === 'attack') { ctx.fillStyle='#DDE4EA'; ctx.fillRect(2.4,-0.2,7,0.9); }
          ctx.restore();
        }
      }
      else if (t === 'cannon' || t === 'rocket' || t === 'tesla' || t === 'siege') {
        if ((u.side==='my') === doFlip) ctx.scale(-1, 1); // v14.0: 统一朝向，默认朝右绘制
        // v14.0: 攻城机械（车体 + 轮 + 炮管）
        const hullC = { cannon:'#7A3B2E', rocket:'#7E2430', tesla:'#2A4650', siege:'#5E2A2A' }[t];
        const cH = my ? hullC : shade(hullC, -20);
        // 车轮
        ctx.fillStyle = '#3A2E22';
        for (const wx of [-5.4, 5.4]) {
          ctx.beginPath(); ctx.arc(wx, 3.2, 3.4, 0, Math.PI*2); ctx.fill();
          ctx.fillStyle = '#6B563A';
          ctx.beginPath(); ctx.arc(wx, 3.2, 1.6, 0, Math.PI*2); ctx.fill();
          ctx.fillStyle = '#3A2E22';
        }
        // 车体
        const hg = ctx.createLinearGradient(0,-6,0,6);
        hg.addColorStop(0, shade(cH, 24)); hg.addColorStop(1, shade(cH, -28));
        ctx.fillStyle = hg;
        ctx.fillRect(-7,-5.5,14,9);
        // 木板缝
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(-7,-2,14,1);
        ctx.fillRect(-7,1,14,1);
        // 炮管
        let recoil = 0;
        if (u.animState === 'attack') recoil = -Math.sin(p*Math.PI)*2.6;
        ctx.save(); ctx.translate(-1 + recoil, -6.4);
        const barrelC = t === 'tesla' ? '#7FB2C4' : '#4A4A4A';
        ctx.strokeStyle = barrelC; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(t==='rocket'?13:11,-1.2); ctx.stroke();
        ctx.fillStyle = shade(barrelC, 20);
        ctx.beginPath(); ctx.ellipse(t==='rocket'?13:11,-1.2,2.2,2.4,0,0,Math.PI*2); ctx.fill();
        if (t === 'tesla') {
          ctx.fillStyle = '#DFF6FF';
          ctx.beginPath(); ctx.arc(9,-3.4,2.2,0,Math.PI*2); ctx.fill();
          ctx.strokeStyle = 'rgba(140,230,255,0.9)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(9,-3.4,4+Math.sin(game.time*10)*1.4,0,Math.PI*2); ctx.stroke();
        }
        ctx.restore();
        // 车尾旗帜
        ctx.fillStyle = my ? '#4FC3F7' : '#EF5350';
        ctx.beginPath(); ctx.moveTo(-7,-5); ctx.lineTo(-11,-7.4); ctx.lineTo(-11,-2.6); ctx.closePath(); ctx.fill();
      }
      else {
        let c = my?def.color:shade(def.color,-30);
        if (u.st.iceBlock>0) c='#00FFFF';
        if (u.st.polymorphed>0) c='#FFD700';
        // v12.10: 通用小兵/召唤物精致绘制（渐变身体 + 头盔 + 描边）
        const bodyGrad = ctx.createLinearGradient(0, -s/2, 0, s/2);
        bodyGrad.addColorStop(0, shadeColor(c, 20));
        bodyGrad.addColorStop(1, shadeColor(c, -15));
        ctx.fillStyle = bodyGrad;
        if (def.shape==='circle'){
          ctx.beginPath();ctx.arc(0,0,s/2,0,Math.PI*2);ctx.fill();
          // 头盔高光
          ctx.fillStyle='rgba(255,255,255,0.25)';
          ctx.beginPath();ctx.arc(-s/6,-s/6,s/4,0,Math.PI*2);ctx.fill();
          // 眼睛
          ctx.fillStyle='#222';
          ctx.beginPath();ctx.arc(s/8,-s/8,s/10,0,Math.PI*2);ctx.fill();
        }
        else if (def.shape==='triangle'){
          ctx.beginPath();ctx.moveTo(0,-s/2);ctx.lineTo(s/2,s/2);ctx.lineTo(-s/2,s/2);ctx.closePath();ctx.fill();
        }
        else {
          ctx.fillRect(-s/2,-s/2,s,s);
        }
        // 深色描边
        ctx.strokeStyle='rgba(0,0,0,0.4)'; ctx.lineWidth=0.8;
        if (def.shape==='circle'){ctx.beginPath();ctx.arc(0,0,s/2,0,Math.PI*2);ctx.stroke();}
        else if (def.shape==='triangle'){ctx.beginPath();ctx.moveTo(0,-s/2);ctx.lineTo(s/2,s/2);ctx.lineTo(-s/2,s/2);ctx.closePath();ctx.stroke();}
        else {ctx.strokeRect(-s/2,-s/2,s,s);}
      }
      ctx.restore();
    }
    // 血条 - 王者式：细长圆角 + 阵营色渐变 + 顶部高光（英雄始终显示，普通单位受伤时显示）
    const pct = Math.max(0, u.hp / u.maxHp);
    // v14.69j L1：受控英雄射程内敌兵无条件画条（原来满血不画 → 斩杀线整条消失）
    if (game._ctrlMemoT !== game.time) { game._ctrlMemoT = game.time; game._ctrlMemoU = getControlledHero(); }
    const _cL = game._ctrlMemoU;
    const _l1In = !!(_cL && _cL.hp > 0 && u.hp > 0 && u.side !== _cL.side
      && Math.hypot(u.x - _cL.x, u.y - _cL.y) <= _cL.range + LH.reach);
    if (u.isHero || u.hp < u.maxHp || _l1In) {
      const bw = u.isHero ? 66 : 44;
      const bh = u.isHero ? 7 : 4;                      // v14.69j: 条变细
      const rec = {
        u, pct, s, l1: _l1In, ctl: _cL,
        bw, bh,
        bx: u.x - bw / 2,
        by: u.y - (u.isHero ? 100 : 150),               // v14.69j: 非英雄抬到贴图上方
        name: (u.isHero || u.type !== 'minion')
          ? ((u.isHero || (UNIT_TYPES[u.type].cost || 0) < 170) ? (u.name || UNIT_TYPES[u.type].name) : ('★ ' + (u.name || UNIT_TYPES[u.type].name)))
          : null,
      };
      // v14.69k 分层：受控英雄 + 射程内敌兵 → 顶层 UI 层统一后画（兵堆再厚也盖不住）
      if (u === _cwU || _l1In) game._hudBars.push(rec);
      else _drawBar(rec);
    }
    ctx.textAlign='start';
    // 选中框（×3）
    if (game.selectedUnit===u) {
      ctx.strokeStyle = u._playerControlled ? '#00E676' : '#FFD700';
      ctx.lineWidth=3;
      ctx.beginPath(); ctx.arc(u.x,u.y,s*3+9,0,Math.PI*2); ctx.stroke();
    }
  });

  // v14.69j 受控英雄高亮（画在所有单位之上：脚下双环 + 头顶指示三角，被兵糊住也能一眼找到）
  if (_cwU && _cwU.hp > 0) {
    const _p = 0.55 + 0.40 * Math.sin(game.time * 6);
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(_cwU.x, _cwU.y + 24, 52, 19, 0, 0, Math.PI*2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,196,64,' + (_p * 0.95).toFixed(3) + ')';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(_cwU.x, _cwU.y + 24, 52, 19, 0, 0, Math.PI*2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,200,' + (_p * 0.55).toFixed(3) + ')';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(_cwU.x, _cwU.y + 24, 62, 24, 0, 0, Math.PI*2); ctx.stroke();
    const _ty = _cwU.y - 186;
    ctx.fillStyle = 'rgba(0,255,140,' + (0.60 + 0.35 * Math.sin(game.time * 9)).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(_cwU.x, _ty + 14);
    ctx.lineTo(_cwU.x - 10, _ty);
    ctx.lineTo(_cwU.x + 10, _ty);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(_cwU.x, _ty + 14);
    ctx.lineTo(_cwU.x - 10, _ty);
    ctx.lineTo(_cwU.x + 10, _ty);
    ctx.closePath(); ctx.stroke();

    // v14.71 移速风尾：英雄奔跑时身后拖三道淡青弧（纯视觉，不加速度）
    if (_cwU.animState === 'walk') {
      const _dir = (_cwU.side === 'my') ? -1 : 1;
      for (let i = 0; i < 3; i++) {
        const _ph = (game.time * 7 + i * 0.55) % 1;
        const _al = (1 - _ph) * 0.35;
        ctx.strokeStyle = 'rgba(150,235,255,' + _al.toFixed(3) + ')';
        ctx.lineWidth = 2 - i * 0.4;
        ctx.beginPath();
        ctx.arc(_cwU.x + _dir * (18 + i * 13), _cwU.y - 6 + i * 9, 9 + _ph * 7, -0.5, 0.9);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // v13.17: 受击闪白（统一独立循环叠加在所有单位之上，立绘+几何都覆盖）
  game.units.forEach(u => {
    if (u.hp<=0 || !(u._hitFlash>0)) return;
    const def = UNIT_TYPES[u.type] || { size:12 };
    const k = Math.min(1, u._hitFlash / 0.12);
    const cy = u.y - def.size*3*0.5;
    const fs = def.size*3*2.6;
    ctx.save();
    ctx.globalAlpha = 0.55*k;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(u.x, cy, fs/2, 0, Math.PI*2); ctx.fill();
    ctx.globalAlpha = 0.30*k;
    ctx.beginPath(); ctx.arc(u.x, cy, fs/2*1.5, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  });

  // v13.17: 近战挥砍刀光（攻击时在身前一划月牙，随攻击相位生灭）
  game.units.forEach(u => {
    if (u.hp<=0 || u.animState!=='attack') return;
    const def = UNIT_TYPES[u.type] || {};
    if (def.atkType!=='melee' && def.atkType!=='normal') return;
    const p = Math.max(0, Math.min(1, (u._animT||0)/0.25));
    // 刀光只在攻击前段出现
    if (p<0.15 || p>0.85) return;
    const a = Math.sin((p-0.15)/(0.7)*Math.PI); // 0→1→0 生灭
    const dir = u.side==='my' ? 1 : -1;
    const reach = def.size*3*2.2;
    const baseY = u.y - def.size*3*0.4;
    const sweep = 0.9 + 0.35*Math.sin(game.time*20); // 快速摆动
    ctx.save();
    ctx.translate(u.x + dir*def.size*3*0.6, baseY);
    ctx.strokeStyle = 'rgba(255,255,220,0.85)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#FFF3B0'; ctx.shadowBlur = 12;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(-dir*reach, 0, reach, Math.PI/2 - sweep, Math.PI/2 + sweep*0.6, false);
    ctx.stroke();
    ctx.restore();
  });

  // 玩家操控指令标记
  const mc = game.selectedUnit;
  if (mc && mc._playerControlled && mc.hp>0 && mc._manualOrder) {
    const o = mc._manualOrder;
    if (o.type==='move') {
      // 移动目标：绿色闪烁圆环
      const pulse = 18+Math.sin(game.time*6)*4;
      ctx.strokeStyle='rgba(0,230,118,0.9)'; ctx.lineWidth=3;
      ctx.beginPath(); ctx.arc(o.x,o.y,pulse,0,Math.PI*2); ctx.stroke();
      ctx.strokeStyle='rgba(0,230,118,0.4)'; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.arc(o.x,o.y,pulse+8,0,Math.PI*2); ctx.stroke();
    } else if (o.type==='attack' && o.target) {
      // 攻击目标：红色锁定圈+连线
      const t=o.target, pulse=22+Math.sin(game.time*8)*4;
      ctx.strokeStyle='rgba(255,60,60,0.9)'; ctx.lineWidth=2.5;
      ctx.beginPath(); ctx.arc(t.x,t.y,pulse,0,Math.PI*2); ctx.stroke();
      ctx.setLineDash([10,8]);
      ctx.strokeStyle='rgba(255,60,60,0.5)'; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.moveTo(mc.x,mc.y); ctx.lineTo(t.x,t.y); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // 弹道 - 按类型渲染（×3）
  game.projectiles.forEach(p => {
    const cx=p.x+(p.tx-p.x)*p.p, cy=p.y+(p.ty-p.y)*p.p;
    if (p.style==='arrow') {
      const ang = Math.atan2(p.ty-p.y, p.tx-p.x);
      ctx.save(); ctx.translate(cx,cy); ctx.rotate(ang);
      ctx.strokeStyle = p.color; ctx.lineWidth = 4;
      ctx.shadowColor = p.color; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.moveTo(-24,0); ctx.lineTo(18,0); ctx.stroke();
      ctx.restore();
    } else if (p.style==='bullet') {
      ctx.shadowColor = '#ff4444'; ctx.shadowBlur = 20;
      ctx.fillStyle = '#ff6644';
      ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI*2); ctx.fill();
      ctx.shadowBlur = 0;
    } else if (p.style==='shell') {
      const arch = Math.sin(p.p * Math.PI) * 90;
      ctx.shadowColor = p.color; ctx.shadowBlur = 12;
      ctx.fillStyle = '#5a4a3a';
      ctx.beginPath(); ctx.arc(cx, cy - arch, 12, 0, Math.PI*2); ctx.fill();
      ctx.shadowBlur = 0;
    } else if (p.style==='rocket') {
      const arch = Math.sin(p.p * Math.PI) * 240;
      const rx = cx, ry = cy - arch;
      const tailX = p.x+(p.tx-p.x)*(p.p-0.08), tailY = p.y+(p.ty-p.y)*(p.p-0.08) - Math.sin((p.p-0.08)*Math.PI)*240;
      const grad = ctx.createLinearGradient(tailX, tailY, rx, ry);
      grad.addColorStop(0, 'rgba(255,100,0,0)');
      grad.addColorStop(0.5, 'rgba(255,150,0,0.6)');
      grad.addColorStop(1, 'rgba(255,200,50,0.9)');
      ctx.strokeStyle = grad; ctx.lineWidth = 10; ctx.lineCap='round';
      ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(rx, ry); ctx.stroke();
      ctx.shadowColor = '#FF6600'; ctx.shadowBlur = 30;
      ctx.fillStyle = '#FF4500';
      ctx.beginPath(); ctx.arc(rx, ry, 14, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#FFD700';
      ctx.beginPath(); ctx.arc(rx, ry, 7, 0, Math.PI*2); ctx.fill();
      ctx.shadowBlur = 0;
    } else if (p.style==='bolt') {
      ctx.strokeStyle = '#9B6BFF'; ctx.lineWidth = 5;
      ctx.shadowColor = '#B388FF'; ctx.shadowBlur = 20;
      ctx.beginPath();
      const segs = 5;
      for (let i=0;i<=segs;i++) {
        const t = i/segs;
        const lx = p.x+(p.tx-p.x)*t;
        const ly = p.y+(p.ty-p.y)*t + (i>0&&i<segs ? (Math.random()-0.5)*24 : 0);
        if (i===0) ctx.moveTo(lx,ly); else ctx.lineTo(lx,ly);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else {
      ctx.shadowColor = p.color; ctx.shadowBlur = 20;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI*2); ctx.fill();
      ctx.shadowBlur = 0;
    }
  });

  // v12.10: 粒子 + 伤害数字（战场层内）
  drawParticles();
  // v14.69k 顶层血条（UI Overlay Layer）：受控英雄 + 射程内敌兵，画在所有单位/刀光/闪白之上
  if (game._hudBars && game._hudBars.length) {
    for (let _i = 0; _i < game._hudBars.length; _i++) {
      const _r = game._hudBars[_i];
      if (_r.u.hp > 0) _drawBar(_r);
    }
    game._hudBars.length = 0;
  }

  drawDamageNums();

  ctx.restore(); // 关闭视口translate

  // 建造菜单（UI层，不随视口移动）
  if (game.buildMenu) {
    const m = game.buildMenu;
    const types = ['melee','archer','mage','cannon'];
    const names = ['近战(60)','弓手(80)','法师(90)','攻城车(220)'];
    const costs = [60,80,90,220];
    const mw=300, btnH=60, mh=types.length*btnH+40;
    const mx = Math.min(m.x, CANVAS_W-mw-10);
    const my = Math.max(10, Math.min(m.y-mh/2, 720-mh-10));
    drawPanel(mx, my, mw, mh, T.accent, 10);
    ctx.fillStyle=T.accent; ctx.font='bold 20px sans-serif';
    ctx.fillText('建造兵营', mx+15, my+28);
    m.hits = [];
    types.forEach((t,i) => {
      const py = my+38+i*btnH;
      const cost = costs[i];
      const can = game.gold>=cost;
      // v12.10: 渐变按钮
      rr(ctx, mx+10, py, mw-20, btnH-8, 5);
      const bgrad = ctx.createLinearGradient(0, py, 0, py+btnH-8);
      bgrad.addColorStop(0, can?'#66BB6A':'#666');
      bgrad.addColorStop(1, can?'#388E3C':'#444');
      ctx.fillStyle = bgrad; ctx.fill();
      ctx.fillStyle = can?textOn('#4CAF50'):T.textSecondary;
      ctx.font='bold 18px sans-serif';
      ctx.fillText(names[i], mx+20, py+34);
      m.hits.push({ x:mx+5, y:py-4, w:mw-10, h:btnH, key:t, cost:cost });
    });
  }

  // 升级菜单（子级菜单放大，方便选择）
  if (game.upgradeMenu) {
    const m = game.upgradeMenu;
    const b = m.barrack;
    const paths = UPGRADE_PATHS[b.unitType];
    const curLv = b.level || 1;
    const baseCost = UNIT_TYPES[b.unitType].cost; // 建造费用为基数
    const lvCost = Math.round(baseCost * (1 + 0.3 * (curLv - 1))); // 升级费用每级递增30%：1升2=130%，2升3=160%...
    const maxLv = 10;
    const canUpLv = curLv < maxLv && game.gold >= lvCost;
    // 等级限制：基础兵种Lv.1-3只能升级，Lv.4-6可升可转，Lv.7+必须转换；转换为高级兵种后可继续升级到10级
    const isBaseType = ['melee','archer','mage','cannon'].includes(b.unitType);
    const canUpgrade = isBaseType ? curLv <= 6 : curLv < maxLv;
    const canTransform = curLv >= 4 && paths && isBaseType; // 只有基础兵种能转换，高级兵种不能再转
    const showPaths = canTransform;
    const totalH = (showPaths ? paths.length : 0) * 52 + (canUpgrade ? 80 : 50);
    const mw=380, mh=totalH;
    const mx = Math.min(m.x, CANVAS_W-mw-10);
    const my = Math.max(10, Math.min(m.y-mh/2, 720-mh-10));
    drawPanel(mx, my, mw, mh, T.btnDanger, 10);
    // 标题：兵种名 + 等级
    ctx.fillStyle=T.btnDanger; ctx.font='bold 20px sans-serif';
    ctx.fillText(`${UNIT_TYPES[b.unitType].name} Lv.${curLv}`, mx+15, my+28);
    // 等级升级行（Lv.1-6显示）
    let y = my+40;
    if (canUpgrade && curLv < maxLv) {
      ctx.fillStyle = canUpLv ? '#FFD700' : '#555';
      ctx.fillRect(mx+8, y, mw-16, 44);
      ctx.fillStyle = canUpLv ? '#000' : '#888';
      ctx.font='bold 16px sans-serif';
      ctx.fillText(`⬆ 升Lv.${curLv+1} (${lvCost}金) +10%血攻`, mx+18, y+20);
      ctx.font='12px sans-serif'; ctx.fillText(`每级+10%属性/技能`, mx+18, y+38);
      m.lvHit = { x:mx+5, y, w:mw-10, h:44, cost:lvCost };
    } else if (curLv >= 7 && isBaseType) {
      ctx.fillStyle='#FF6B6B'; ctx.font='14px sans-serif';
      ctx.fillText('⚠ Lv.7以上必须转换兵种', mx+18, y+25);
      m.lvHit = null;
    } else {
      ctx.fillStyle='#FFD700'; ctx.font='16px sans-serif';
      ctx.fillText('★ 已满级 Lv.10 ★', mx+18, y+28);
      m.lvHit = null;
    }
    y += 52;
    // 进阶路线（Lv.4+显示）
    if (showPaths) {
      paths.forEach((p,i) => {
        const py = y+i*52;
        // 转职费用 = 建造费用 × 200%
        const cost = Math.round(baseCost * 2);
        const can = game.gold>=cost;
        ctx.fillStyle = can?'#4CAF50':'#666';
        ctx.fillRect(mx+8, py, mw-16, 44);
        ctx.fillStyle = can?'#fff':'#999';
        ctx.font='bold 16px sans-serif';
        ctx.fillText(`${i+1}. ${p.name} (${cost}金)`, mx+18, py+20);
        ctx.font='12px sans-serif'; ctx.fillStyle = can?'#ccc':'#555';
        ctx.fillText(UNIT_TYPES[p.key].desc||'', mx+18, py+38);
      });
      m.menuHits = paths.map((p,i) => ({
        x:mx+5, y:y+i*52, w:mw-10, h:44,
        key:p.key, cost:Math.round(baseCost * 2)
      }));
    } else {
      m.menuHits = [];
      if (curLv < 4) {
        ctx.fillStyle='#888'; ctx.font='14px sans-serif';
        ctx.fillText('Lv.4解锁进阶兵种', mx+18, y+15);
      }
    }
  }

  // 左下角版本号+当前时间
  ctx.fillStyle='#FFF'; ctx.font='bold 14px sans-serif';
  ctx.fillText(VERSION, 10, 700);
  ctx.fillText(new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}), 10, 720);

  // 统一信息栏背景（仅在有选中单位/塔时绘制，避免常驻空黑面板=大黑框）
  if ((game.selectedTower && game.selectedTower.alive) || (game.selectedUnit && game.selectedUnit.hp > 0)) {
    ctx.save();
    ctx.shadowColor='rgba(0,0,0,0.4)'; ctx.shadowBlur=10; ctx.shadowOffsetY=3;
    rr(ctx, 630, 100, 560, 220, 10);
    ctx.fillStyle=T.panel; ctx.fill();
    ctx.restore();
    rr(ctx, 630, 100, 560, 220, 10);
    ctx.strokeStyle=T.minimapBorder; ctx.lineWidth=1; ctx.stroke();
  }

  // 选中单位状态面板
  if (game.selectedTower && game.selectedTower.alive) {
    const t = game.selectedTower;
    ctx.fillStyle=T.textGold; ctx.font='bold 14px sans-serif';
    ctx.fillText(t.isBase?'基地':'防御塔', 640, 125);
    ctx.fillStyle=T.textPrimary; ctx.font='12px sans-serif';
    ctx.fillText(`HP: ${Math.round(t.hp)}/${t.maxHp}  攻击: ${t.atk}  射程: ${t.range}`, 770, 125);
  } else if (game.selectedUnit && game.selectedUnit.hp > 0) {
    const u = game.selectedUnit;
    const def = UNIT_TYPES[u.type] || { name:u.type, color:'#999', size:10 };
    const pw = 560, ph = 200;
    const px = 630, py = 110; // canvas右下角区域，竖屏旋转后显示在屏幕底部中间
    ctx.save();
    ctx.shadowColor='rgba(0,0,0,0.4)'; ctx.shadowBlur=10; ctx.shadowOffsetY=3;
    rr(ctx, px, py, pw, ph, 10);
    ctx.fillStyle=T.panel; ctx.fill();
    ctx.restore();
    rr(ctx, px, py, pw, ph, 10);
    ctx.strokeStyle=T.minimapBorder; ctx.lineWidth=1; ctx.stroke();

    // 左侧头像
    const ax = px+8, ay = py+8, aw = 80, ah = ph-16;
    ctx.fillStyle = '#3a3a5a';
    ctx.fillRect(ax, ay, aw, ah);
    const pKey = typeToPortrait[u.type];
    const pImg = pKey ? portraitImgs[pKey] : null;
    if (pImg && pImg.complete && pImg.naturalWidth > 0) {
      ctx.drawImage(pImg, ax+4, ay+4, aw-8, ah-8);
    } else {
      ctx.fillStyle = def.color;
      ctx.beginPath(); ctx.arc(ax+aw/2, ay+ah/2, 18, 0, Math.PI*2); ctx.fill();
    }

    // 右侧信息区 - 紧凑多列布局
    const tx = px + aw + 14;
    const col1 = tx, col2 = tx+130, col3 = tx+260, col4 = tx+390;
    const lineH = 15;

    // 标题行
    ctx.fillStyle='#FFD700'; ctx.font='bold 13px sans-serif';
    ctx.fillText(`${def.name} Lv.${u.level}`, col1, py+16);
    ctx.fillStyle='#888'; ctx.font='10px sans-serif';
    ctx.fillText(`${u.name||''}`, col1+90, py+16);

    // 属性行1
    ctx.fillStyle='#fff'; ctx.font='11px sans-serif';
    ctx.fillText(`HP ${Math.round(u.hp)}/${u.maxHp}`, col1, py+32);
    ctx.fillText(`ATK ${Math.round(u.atk)}`, col2, py+32);
    ctx.fillText(`攻速 ${u.atkSpeed.toFixed(2)}`, col3, py+32);
    ctx.fillText(`射程 ${Math.round(u.range)}`, col4, py+32);

    // 属性行2
    ctx.fillStyle='#aaa'; ctx.font='10px sans-serif';
    ctx.fillText(`移速 ${u.speed}`, col1, py+46);
    ctx.fillText(`护甲值 ${(u.flatArmor!==undefined?u.flatArmor:(def.armor||0)).toFixed(1)}`, col2, py+46);
    ctx.fillText(`护甲类型 ${u.armorType}`, col3, py+46);
    ctx.fillText(`攻击类型 ${u.atkType}`, col4, py+46);

    // 属性行3 - 暴击闪避
    ctx.fillStyle='#FF9800'; ctx.font='10px sans-serif';
    ctx.fillText(`暴击 ${Math.round((u.crit||0)*100)}%`, col1, py+60);
    ctx.fillText(`闪避 ${Math.round((u.dodge||0)*100)}%`, col2, py+60);
    ctx.fillStyle='#4CAF50';
    // 被动技能列表 - 紧凑
    let skills = [];
    if (u.doubleStrike) skills.push(`连锁连击${Math.round(u.doubleStrike*100)}%`);
    if (u.doubleAttack) skills.push(`二连击${Math.round(u.doubleAttack*100)}%`);
    if (u.reflectPierce) skills.push(`反射穿刺${Math.round(u.reflectPierce*100)}%`);
    if (u.reflectMagic) skills.push(`魔法反射CD${u.reflectMagic}s`);
    if (u.focusFire) skills.push(`专注+${Math.round(u.focusFire*100)}%/次`);
    if (u.focusStacks>0) skills.push(`专注${u.focusStacks}层`);
    if (u.armorReduce) skills.push(`破甲-${u.armorReduce}/次`);
    if (u.instantKill) skills.push(`即死${Math.round(u.instantKill*100)}%`);
    if (u.polymorpth) skills.push(`变羊${Math.round(u.polymorpth*100)}%`);
    if (u.burnDps>0) skills.push(`灼烧${u.burnDps}/s`);
    if (u.poison>0) skills.push(`毒${Math.round(u.poison*100)}%`);
    if (u.splash>0) skills.push(`溅射${Math.round(u.splash*100)}%`);
    if (u.chainLightning>0) skills.push(`连锁${u.chainLightning}目标`);
    if (u.stun>0) skills.push(`眩晕${Math.round(u.stun*100)}%`);
    if (u.vulnerable>0) skills.push(`易伤${Math.round(u.vulnerable*100)}%`);
    if (u.dmgReduce>0) skills.push(`减伤${Math.round(u.dmgReduce*100)}%`);
    if (u.parryArcher>0) skills.push(`招架弓${Math.round(u.parryArcher*100)}%`);
    if (u.execute>0) skills.push(`斩杀回血`);
    if (u.healAlly>0) skills.push(`回血光环`);
    if (u.shieldWall>0) skills.push(`护盾墙`);
    if (u.shieldAlly>0) skills.push(`群体护盾`);
    if (u.charge>0) skills.push(`冲锋`);
    if (u.backJump>0) skills.push(`后跳`);
    if (u.knockback>0) skills.push(`击退`);
    if (u.strikeStun>0) skills.push(`击晕`);
    if (u.berserk) skills.push(`狂战`);
    if (u.holyHeal) skills.push(`圣疗`);
    if (u.iceBlock) skills.push(`冰棺`);
    if (u.summonGolem>0) skills.push(`召唤傀儡`);
    if (u.summonSkeleton>0) skills.push(`召唤骷髅`);
    if (u.dodgeCounter) skills.push(`闪避反击`);
    if (u.electricField>0) skills.push(`电场${u.electricField}/s`);
    if (u.longRange>0) skills.push(`远射`);
    if (u.buildingDamage>0) skills.push(`建筑伤+${Math.round(u.buildingDamage*100)}%`);
    if (u.armorPierce) skills.push(`无视护甲`);
    if (u.aoe>0) skills.push(`范围${u.aoe}`);
    ctx.fillText(`被动: ${skills.join(' ')||'无'}`, col3, py+60);

    // 大招
    if (def.ult) {
      ctx.fillStyle='#E91E63'; ctx.font='10px sans-serif';
      const ultNames = {rapidFire:'连发5次',rocketBarrage:'火箭突袭',stunBlast:'眩晕3连',airSlug:'重击2连',blizzard:'暴风雪',whirlwind:'旋风斩',holyUlt:'圣盾',arrowRain:'箭雨',pierceShot:'穿透射击'};
      ctx.fillText(`大招: ${ultNames[def.ult]||def.ult}`, col1, py+74);
    }

    // Buff/Debuff状态 - 紧凑一行
    let buffs = [];
    if (u.rampageCD && u.rampageCD>0) buffs.push(`狂战${u.rampageCD.toFixed(1)}s`);
    if (u.st && u.st.burn>0) buffs.push(`灼烧${u.st.burn.toFixed(1)}s`);
    if (u.st && u.st.poison>0) buffs.push(`毒${u.st.poison.toFixed(1)}s${u.st.poisonStacks?u.st.poisonStacks+'层':''}`);
    if (u.st && u.st.vulnerable>0) buffs.push(`易伤${u.st.vulnerable.toFixed(1)}s`);
    if (u.st && u.st.slow>0) buffs.push(`减速${u.st.slow.toFixed(1)}s`);
    if (u.st && u.st.stun>0) buffs.push(`眩晕${u.st.stun.toFixed(1)}s`);
    if (u.st && u.st.iceBlock) buffs.push(`冰棺`);
    if (u.st && u.st.polymorphed>0) buffs.push(`变羊${u.st.polymorphed.toFixed(1)}s`);
    if (u.st && u.st.armorReduceT>0) buffs.push(`破甲${u.st.armorReduceT.toFixed(1)}s`);
    if (u.shield && u.shield>0) buffs.push(`护盾${Math.round(u.shield)}`);
    if (u.holyShieldT>0) buffs.push(`圣盾${u.holyShieldT.toFixed(1)}s`);
    if (buffs.length) {
      ctx.fillStyle='#00BCD4'; ctx.font='10px sans-serif';
      ctx.fillText(`状态: ${buffs.join(' ')}`, col1, py+88);
    }

    // 大招CD
    let cds = [];
    if (u.rapidFireCD>0) cds.push(`连发CD${u.rapidFireCD.toFixed(0)}s`);
    if (u.rocketCd>0) cds.push(`火箭CD${u.rocketCd.toFixed(0)}s`);
    if (u.stunBlastCD>0) cds.push(`眩晕CD${u.stunBlastCD.toFixed(0)}s`);
    if (u.airSlugCD>0) cds.push(`重击CD${u.airSlugCD.toFixed(0)}s`);
    if (u.blizzardCD>0) cds.push(`暴风雪CD${u.blizzardCD.toFixed(0)}s`);
    if (u.whirlwindCD>0) cds.push(`旋风CD${u.whirlwindCD.toFixed(0)}s`);
    if (u.holyUltCD>0) cds.push(`圣盾CD${u.holyUltCD.toFixed(0)}s`);
    if (u.pierceCD>0) cds.push(`穿透CD${u.pierceCD.toFixed(0)}s`);
    if (u.backJumpCD>0) cds.push(`后跳CD${u.backJumpCD.toFixed(0)}s`);
    if (u.chargeCD>0) cds.push(`冲锋CD${u.chargeCD.toFixed(0)}s`);
    if (u.golemCD>0) cds.push(`傀儡CD${u.golemCD.toFixed(0)}s`);
    if (cds.length) {
      ctx.fillStyle='#9C27B0'; ctx.font='10px sans-serif';
      ctx.fillText(cds.join(' '), col1, py+102);
    }

    // 英雄经验条（仅英雄显示）
    if (u.isHero) {
      const expY = py+112;
      const expBarW = pw - 30, expBarH = 8;
      const expX = px + 15;      const curExp = u.heroExp || 0;
      const needExp = expToLevel(u.level || 1);
      const expPct = Math.min(1, curExp / needExp);
      // 背景
      ctx.fillStyle = 'rgba(50,50,80,0.8)';
      ctx.fillRect(expX, expY, expBarW, expBarH);
      // 经验值
      ctx.fillStyle = '#FFD700';
      ctx.fillRect(expX, expY, expBarW * expPct, expBarH);
      // 边框
      ctx.strokeStyle = '#888'; ctx.lineWidth = 1;
      ctx.strokeRect(expX, expY, expBarW, expBarH);
      // 文字
      ctx.fillStyle = '#fff'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`EXP ${Math.floor(curExp)}/${needExp}`, expX + expBarW/2, expY + 7);
      ctx.textAlign = 'start';
    }

    // 攻击目标
    if (u.currentTarget && u.currentTarget.hp>0) {
      const tdef = UNIT_TYPES[u.currentTarget.type];
      ctx.fillStyle='#F44336'; ctx.font='10px sans-serif';
      ctx.fillText(`目标: ${tdef?tdef.name:u.currentTarget.type} HP${Math.round(u.currentTarget.hp)}`, col1, py+116);
    }

    // 手动操控/交回AI 切换按钮（仅我方英雄，信息栏右上角）
    game.manualBtnHit = null;
    if (u.isHero && u.side==='my') {
      const mbx=px+pw-100, mby=py+4, mbw=92, mbh=22;
      const on = !!u._playerControlled;
      ctx.fillStyle = on ? '#E53935' : '#43A047';
      ctx.fillRect(mbx,mby,mbw,mbh);
      ctx.fillStyle='#fff'; ctx.font='bold 12px sans-serif'; ctx.textAlign='center';
      ctx.fillText(on?'🤖 交回AI':'🎮 手动操控', mbx+mbw/2, mby+15);
      ctx.textAlign='start';
      game.manualBtnHit={x:mbx,y:mby,w:mbw,h:mbh};
    }
    // 英雄转职按钮（仅我方基础兵种英雄，Lv.4+显示）
    if (u.isHero && u.side==='my') {
      const paths = transformOptionsFor(u, 4);   // v14.61 高级兵可二次转职
      if (paths && paths.length) {
        const btnY = py + ph - 42;
        const transformCost = Math.round(UNIT_TYPES[transformRouteOf(u.type)].cost * 2);
        const isSecond = (u.transformCount || 0) > 0;
        // 如果已展开转职选项
        if (game.transformOpen && game.transformUnit === u) {
          ctx.fillStyle='rgba(0,0,0,0.95)';
          ctx.fillRect(px, btnY-8, pw, 50);
          ctx.strokeStyle='#4CAF50'; ctx.lineWidth=1;
          ctx.strokeRect(px, btnY-8, pw, 50);
          ctx.fillStyle='#4CAF50'; ctx.font='bold 11px sans-serif';
          ctx.fillText('选择转职方向:', px+8, btnY+4);
          game.transformHits = [];
          paths.forEach((p, i) => {
            const bx = px + 8 + i * 180;
            const can = game.gold >= transformCost;
            ctx.fillStyle = can ? '#4CAF50' : '#555';
            ctx.fillRect(bx, btnY+10, 170, 28);
            ctx.fillStyle = can ? '#fff' : '#999';
            ctx.font='bold 12px sans-serif'; ctx.textAlign='center';
            ctx.fillText(`${p.name}(${transformCost}金)`, bx+85, btnY+28);
            ctx.textAlign='start';
            game.transformHits.push({x:bx, y:btnY+10, w:170, h:28, key:p.key, cost:transformCost});
          });
        } else {
          const canTransform = game.gold >= transformCost;
          ctx.fillStyle = canTransform ? '#FF9800' : '#666';
          ctx.fillRect(px+8, btnY, pw-16, 32);
          ctx.fillStyle = '#fff'; ctx.font='bold 14px sans-serif'; ctx.textAlign='center';
          ctx.fillText(isSecond ? `⚔ 二次转职（同路线另一支）(${transformCost}金) ⚔` : `⚔ 转职为高级兵种 (${transformCost}金) ⚔`, px+pw/2, btnY+21);
          ctx.textAlign='start';
          game.transformBtnHit = {x:px+8, y:btnY, w:pw-16, h:32};
        }
      } else {
        game.transformBtnHit = null;
        game.transformOpen = false;
      }
    } else {
      game.transformBtnHit = null;
    }
  }

  // 准备阶段提示
  if (game.prepTime > 0) {
    ctx.fillStyle='rgba(0,0,0,0.7)';
    ctx.fillRect(350, 300, 500, 80);
    ctx.strokeStyle='#FFD700'; ctx.lineWidth=2;
    ctx.strokeRect(350, 300, 500, 80);
    ctx.fillStyle='#FFD700'; ctx.font='bold 22px sans-serif'; ctx.textAlign='center';
    ctx.fillText('准备阶段', 600, 335);
    ctx.fillStyle='#fff'; ctx.font='16px sans-serif';
    ctx.fillText(`${Math.ceil(game.prepTime)} 秒后开战`, 600, 362);
    ctx.textAlign='start';
  }

  // 赏金开启通告
  if (game.bountyAnnounced && game.time < 65) {
    ctx.fillStyle='rgba(255,215,0,0.9)';
    ctx.font='bold 18px sans-serif'; ctx.textAlign='center';
    ctx.fillText('⚔ 击杀敌方小兵可获得金币收益！⚔', CANVAS_W/2, 130);
    ctx.textAlign='start';
  }

  // 开始对战按钮（未开始时显示）
  if (!game.started) {
    // v12.10: 渐变立体开始按钮
    const sg = ctx.createLinearGradient(0, 300, 0, 360);
    sg.addColorStop(0, '#66BB6A'); sg.addColorStop(1, '#2E7D32');
    ctx.save();
    ctx.shadowColor='rgba(76,175,80,0.6)'; ctx.shadowBlur=20; ctx.shadowOffsetY=4;
    rr(ctx, CANVAS_W/2-150, 300, 300, 60, 12);
    ctx.fillStyle = sg; ctx.fill();
    ctx.restore();
    rr(ctx, CANVAS_W/2-148, 302, 296, 28, 10);
    ctx.fillStyle='rgba(255,255,255,0.18)'; ctx.fill();
    ctx.strokeStyle='#fff'; ctx.lineWidth=2;
    rr(ctx, CANVAS_W/2-150, 300, 300, 60, 12); ctx.stroke();
    ctx.fillStyle='#fff'; ctx.font='bold 26px sans-serif'; ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText('开始对战', CANVAS_W/2, 332);
    ctx.textBaseline='alphabetic';
    ctx.textAlign='start';
  }
  // 左下角按钮（从右下角移到左下角）
  const btnW = 70, btnH = 30;
  const btnStartX = 970, btnStartY = 0;
  const btns = [
    {x:0, y:0, label:game.speed+'x', color:'#607D8B'},
    {x:1, y:0, label:game.autoRevive?'AUTO✓':'AUTO', color:game.autoRevive?'#4CAF50':'#795548'},
    {x:0, y:1, label:'设置', color:'#FF9800'},
    {x:1, y:1, label:'图鉴', color:'#9C27B0'},
    {x:2, y:0, label:'模拟', color:'#4CAF50'}
  ];
  btns.forEach(b => {
    const bx = btnStartX + b.x*(btnW+5);
    const by = btnStartY + b.y*(btnH+5);
    // v12.10: 渐变立体按钮
    const bgrad = ctx.createLinearGradient(0, by, 0, by+btnH);
    bgrad.addColorStop(0, shadeColor(b.color, 20));
    bgrad.addColorStop(1, shadeColor(b.color, -20));
    rr(ctx, bx, by, btnW, btnH, 5);
    ctx.fillStyle = bgrad; ctx.fill();
    rr(ctx, bx+2, by+2, btnW-4, btnH/2-2, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, bx + btnW/2, by + btnH/2 + 1);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'start';
  });

  // v12.10: 小地图圆角边框 + 半透明视口填充
  // v13.16: 小地图480×288移到左下角，渲染用canvas坐标(游戏区底部mmY=432+顶部HUD_H=492)，触控用游戏区坐标mmY=432，两处对齐
  const mmW = 400, mmH = 240, mmX = 8, mmY = 420;   // v14.71：让出底部 660+ 给操作带
  const mmScaleX = mmW / WORLD_W, mmScaleY = mmH / WORLD_H;
  ctx.save();
  rr(ctx, mmX, mmY, mmW, mmH, 8);
  // v14.44c 小地图底不透明：原来 minimapBg 带透明度，底下的世界地形会透出来，
  // 左半边常比右半边多透一条路缘/岩壁阴影，看起来就是"左右不一样"
  ctx.fillStyle = T.bg; ctx.fill();
  ctx.fillStyle = T.minimapBg; ctx.fill();
  ctx.clip();
  // 野区块缩略（v14.44c：小地图原来完全不画野区，远看等于没有野区）
  ctx.fillStyle = 'rgba(20,70,32,0.55)';
  WILD_ZONES.forEach(z => {
    ctx.fillRect(mmX + z.x*mmScaleX, mmY + z.y*mmScaleY, z.w*mmScaleX, z.h*mmScaleY);
  });
  // 营地小点（红/蓝）
  CAMP_DEFS.forEach(cd => {
    ctx.fillStyle = cd.kind === 'red' ? 'rgba(235,110,90,0.95)' : 'rgba(90,150,235,0.95)';
    ctx.beginPath();
    ctx.arc(mmX + cd.x*mmScaleX, mmY + cd.y*mmScaleY, 3, 0, Math.PI*2);
    ctx.fill();
  });
  // 道路缩略
  // v14.44c 修左右不一致：这里原来写死 600 / 1140 / 3060（GEO=1 的基准值），
  // 而右侧用的是派生后的 ROAD_BEND_EN / EN_BASE_X，导致小地图左边弯道挤在极左、
  // 右边弯道跑到远处，看上去左右形状不同。改用 ROAD_BEND_MY / ROAD_STRAIGHT_X0 / X1
  ctx.strokeStyle = T.road; ctx.lineWidth = 6; ctx.lineCap = 'round';
  LANE_Y.forEach(y => {
    ctx.beginPath();
    ctx.moveTo(mmX + MY_BASE_X*mmScaleX, mmY + LANE_Y[1]*mmScaleY);
    ctx.quadraticCurveTo(mmX + ROAD_BEND_MY*mmScaleX, mmY + y*mmScaleY, mmX + ROAD_STRAIGHT_X0*mmScaleX, mmY + y*mmScaleY);
    ctx.lineTo(mmX + ROAD_STRAIGHT_X1*mmScaleX, mmY + y*mmScaleY);
    ctx.quadraticCurveTo(mmX + ROAD_BEND_EN*mmScaleX, mmY + y*mmScaleY, mmX + EN_BASE_X*mmScaleX, mmY + LANE_Y[1]*mmScaleY);
    ctx.stroke();
  });
  ctx.lineCap = 'butt';
  // 塔色块
  game.towers.forEach(t => {
    if (!t.alive) return;
    const tx = mmX + t.x*mmScaleX, ty = mmY + t.y*mmScaleY;
    ctx.fillStyle = t.side==='my' ? '#4FC3F7' : '#EF5350';
    ctx.fillRect(tx-2, ty-2, t.isBase?6:4, t.isBase?6:4);
  });
  // 单位色块（战斗中闪烁 + 发光）
  game.units.forEach(u => {
    if (u.hp <= 0) return;
    const ux = mmX + u.x*mmScaleX, uy = mmY + u.y*mmScaleY;
    const flash = u.animState === 'attack' ? (Math.sin(game.time*20)>0 ? '#fff' : (u.side==='my'?'#4FC3F7':'#EF5350')) : (u.side==='my'?'#4FC3F7':'#EF5350');
    ctx.fillStyle = flash;
    ctx.fillRect(ux-1, uy-1, 3, 3);
  });
  // 视口框（半透明填充）
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(mmX + viewX*mmScaleX, mmY + viewY*mmScaleY, (VIEW_W/zoom)*mmScaleX, (VIEW_H/zoom)*mmScaleY);
  ctx.restore();
  ctx.strokeStyle = T.minimapBorder; ctx.lineWidth = 2;
  rr(ctx, mmX, mmY, mmW, mmH, 8); ctx.stroke();
  ctx.strokeStyle = T.selectedUnit; ctx.lineWidth = 1.5;
  ctx.strokeRect(mmX + viewX*mmScaleX, mmY + viewY*mmScaleY, (VIEW_W/zoom)*mmScaleX, (VIEW_H/zoom)*mmScaleY);
  ctx.fillStyle = T.textSecondary; ctx.font = '10px sans-serif'; ctx.textAlign = 'right';
  ctx.fillText('小地图', mmX+mmW-4, mmY+12); ctx.textAlign = 'start';

  // ===== 王者荣耀式操控盘：左下摇杆 + 右下技能盘（仅在有受控英雄时显示）=====
  const ctrlHero = (()=>{ for (const u of game.units) if (u.isHero && u.side==='my' && u._playerControlled && u.hp>0) return u; return null; })();
  if (ctrlHero && game.started) {
    const joyCx = joy.active ? joy.ox : joyBtn.x;
    const joyCy = joy.active ? joy.oy : joyBtn.y;
    ctx.beginPath(); ctx.arc(joyCx, joyCy, JOY_R, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    const knobDx = joy.active ? joy.dx*JOY_R*0.7 : 0;
    const knobDy = joy.active ? joy.dy*JOY_R*0.7 : 0;
    ctx.beginPath(); ctx.arc(joyCx+knobDx, joyCy+knobDy, JOY_R*0.45, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    const atkB = skillBtns.atk;
    ctx.beginPath(); ctx.arc(atkB.x, atkB.y, atkB.r, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('⚔', atkB.x, atkB.y+1);
    const ultB = skillBtns.ult;
    const ultCD = ctrlHero.whirlwindCD||ctrlHero.dodgeUltCD||0;
    const ultReady = !!ctrlHero.ultimate && ultCD<=0;
    ctx.beginPath(); ctx.arc(ultB.x, ultB.y, ultB.r, 0, Math.PI*2);
    ctx.fillStyle = ultReady ? 'rgba(255,200,60,0.55)' : 'rgba(80,80,80,0.5)'; ctx.fill();
    ctx.strokeStyle = ultReady ? '#FFD54F' : '#888'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif';
    ctx.fillText('✨', ultB.x, ultB.y);
    if (ultCD>0) { ctx.fillStyle='rgba(0,0,0,0.55)'; ctx.font='bold 13px sans-serif'; ctx.fillText(Math.ceil(ultCD)+'s', ultB.x, ultB.y+1); }
    const skB = skillBtns.skill;
    const hasSkill = !!(ctrlHero.charge>0 || ctrlHero.backJump>0);
    const skCD = ctrlHero.chargeCD||0;
    const skReady = hasSkill && skCD<=0;
    ctx.beginPath(); ctx.arc(skB.x, skB.y, skB.r, 0, Math.PI*2);
    ctx.fillStyle = skReady ? 'rgba(100,200,255,0.5)' : 'rgba(80,80,80,0.5)'; ctx.fill();
    ctx.strokeStyle = skReady ? '#81D4FA' : '#888'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle='#fff'; ctx.font='bold 14px sans-serif';
    ctx.fillText('➤', skB.x, skB.y);
    if (skCD>0){ ctx.fillStyle='rgba(0,0,0,0.55)'; ctx.font='bold 11px sans-serif'; ctx.fillText(Math.ceil(skCD)+'s', skB.x, skB.y+1); }
    // v14.69i 补刀 / 反补按钮（无目标时灰掉，误触无害）
    const lhB = skillBtns.lh, dnB = skillBtns.deny;
    const lhOkT = lhPick('last').target, dnOkT = lhPick('deny').target;
    ctx.beginPath(); ctx.arc(lhB.x, lhB.y, lhB.r, 0, Math.PI*2);
    ctx.fillStyle = lhOkT ? 'rgba(255,255,255,0.85)' : 'rgba(70,70,70,0.55)'; ctx.fill();
    ctx.strokeStyle = lhOkT ? '#FFFFFF' : '#666'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = lhOkT ? '#111' : '#bbb'; ctx.font = 'bold 15px sans-serif';
    ctx.fillText('刀', lhB.x, lhB.y + 1);
    ctx.beginPath(); ctx.arc(dnB.x, dnB.y, dnB.r, 0, Math.PI*2);
    ctx.fillStyle = dnOkT ? 'rgba(255,214,64,0.85)' : 'rgba(70,70,70,0.55)'; ctx.fill();
    ctx.strokeStyle = dnOkT ? '#FFC400' : '#666'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = dnOkT ? '#111' : '#bbb'; ctx.font = 'bold 13px sans-serif';
    ctx.fillText('反', dnB.x, dnB.y + 1);
    if (dnOkT) { ctx.fillStyle='rgba(0,0,0,0.6)'; ctx.font='bold 10px sans-serif'; ctx.fillText((LH.denyPerWave - (game._denyWaveN||0)) + '', dnB.x + dnB.r - 4, dnB.y - dnB.r + 12); }
    ctx.textBaseline='alphabetic'; ctx.textAlign='start';
  }

  // 模拟菜单（挨着模拟按钮，在按钮上方）
  if (game.simOpen) {
    drawPanel(10, 480, 280, 130, T.accent, 10);
    ctx.fillStyle='#9C27B0'; ctx.font='bold 14px sans-serif';
    ctx.fillText('1v1对战模拟', 30, 510);
    ctx.fillStyle='#FF9800'; ctx.fillText('多vs多模拟', 30, 540);
    ctx.fillStyle='#2196F3'; ctx.fillText('对局模拟（AI互打）', 30, 570);
    ctx.fillStyle=T.textSecondary; ctx.font='11px sans-serif';
    ctx.fillText('点击空白处关闭', 30, 598);
  }
  // 设置菜单
  if (game.settingsOpen) {
    drawPanel(900, 380, 280, 230, T.panelBorder, 10);
    // 关闭按钮
    ctx.fillStyle='#666';
    rr(ctx, 1140, 385, 35, 25, 4); ctx.fill();
    ctx.fillStyle='#fff'; ctx.font='bold 14px sans-serif'; ctx.textAlign='center';
    ctx.fillText('✕', 1157, 403);
    ctx.textAlign='start';
    ctx.fillStyle=T.textPrimary; ctx.font='bold 16px sans-serif';
    ctx.fillText('设置', 920, 402);
    ctx.fillStyle=T.textSecondary; ctx.font='11px sans-serif';
    ctx.fillText('主题配色', 920, 422);
    // 5个主题选择按钮
    const themeNames = ['dark','light','youth','girl','business'];
    themeNames.forEach((tn, i) => {
      const th = THEMES[tn];
      const bx = 910 + i*53, by = 430, bw = 48, bh = 55;
      ctx.fillStyle = th.battlefield;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = (tn === currentTheme) ? T.accent : th.roadBorder;
      ctx.lineWidth = (tn === currentTheme) ? 3 : 1;
      ctx.strokeRect(bx, by, bw, bh);
      // 色点预览
      ctx.fillStyle = th.road; ctx.fillRect(bx+6, by+6, bw-12, 18);
      ctx.fillStyle = th.hud; ctx.fillRect(bx+6, by+26, bw-12, 10);
      ctx.fillStyle = th.textPrimary; ctx.font='9px sans-serif'; ctx.textAlign='center';
      ctx.fillText(th.name, bx+bw/2, by+49);
      ctx.textAlign='start';
    });
    // 重开游戏按钮（v12.10: 渐变）
    const rg = ctx.createLinearGradient(0, 500, 0, 530);
    rg.addColorStop(0, shadeColor(T.btnDanger, 20)); rg.addColorStop(1, shadeColor(T.btnDanger, -15));
    rr(ctx, 910, 500, 260, 30, 6); ctx.fillStyle = rg; ctx.fill();
    ctx.fillStyle=textOn(T.btnDanger); ctx.font='bold 14px sans-serif'; ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText('重开游戏', 1040, 516);
    ctx.textBaseline='alphabetic';
    ctx.textAlign='start';
    // 模拟1局按钮
    const sg2 = ctx.createLinearGradient(0, 538, 0, 568);
    sg2.addColorStop(0, shadeColor(T.btnSuccess, 20)); sg2.addColorStop(1, shadeColor(T.btnSuccess, -15));
    rr(ctx, 910, 538, 260, 30, 6); ctx.fillStyle = sg2; ctx.fill();
    ctx.fillStyle=textOn(T.btnSuccess); ctx.font='bold 14px sans-serif'; ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText('模拟1局', 1040, 554);
    ctx.textBaseline='alphabetic';
    ctx.textAlign='start';
    ctx.fillStyle=T.textSecondary; ctx.font='11px sans-serif';
    ctx.fillText('点击空白处或✕关闭', 920, 598);
  }

  // ===== 全屏英雄管理界面（点基地打开；含召唤子菜单）=====
  if (game.heroMenuOpen) {
    const altar = game.altars.find(a => a.side==='my') || game.altars[0];
    // 全屏深色底（覆盖整个游戏区）
    ctx.fillStyle = 'rgba(10,12,22,0.88)';
    ctx.fillRect(0, 0, CANVAS_W, VIEW_H);
    // 顶部标题栏
    ctx.fillStyle = T.textGold; ctx.font = 'bold 20px sans-serif'; ctx.textAlign='left';
    ctx.fillText('🏰 英雄祭坛', 20, 30);
    ctx.fillStyle = T.textPrimary; ctx.font = 'bold 15px sans-serif';
    const _ow=unlockedHeroCount('my'), _lm=heroSlotsLimit('my');
    ctx.fillText('金币 '+game.gold, 230, 30);
    ctx.fillStyle = '#FFD700';
    ctx.fillText('英雄 '+_ow+'/'+_lm+'（每满1个10级+1名额）', 350, 30);
    // 关闭按钮
    ctx.fillStyle='#e94560'; rr(ctx, 1110, 6, 74, 40, 6); ctx.fill();
    ctx.fillStyle='#fff'; ctx.font='bold 20px sans-serif'; ctx.textAlign='center';
    ctx.fillText('✕ 关闭', 1147, 32); ctx.textAlign='left';
    // 提示
    ctx.fillStyle=T.textSecondary; ctx.font='11px sans-serif';
    ctx.fillText('空格=招募英雄 · 亮格=点下方圆选路 · 灰格=点复活', 20, 52);
    // 16格（4×4）
    const cols=4, rows=4;
    const cw=258, ch=138, gapX=12, gapY=10;
    const gx0=(CANVAS_W-cols*cw-(cols-1)*gapX)/2, gy0=66;
    const slotPositions=[];
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)slotPositions.push({x:gx0+c*(cw+gapX), y:gy0+r*(ch+gapY)});
    altar.slots.forEach((slot,i)=>{
      const sp=slotPositions[i];
      const bx=sp.x, by=sp.y;
      ctx.strokeStyle='rgba(255,255,255,0.15)'; ctx.lineWidth=1;
      rr(ctx, bx, by, cw, ch, 8); ctx.stroke();
      if(!slot.unlocked){
        // 空格：招募
        const limitReached = _ow >= _lm;
        ctx.fillStyle = 'rgba(60,60,80,0.5)'; rr(ctx,bx,by,cw,ch,8); ctx.fill();
        ctx.fillStyle='#aaa'; ctx.font='bold 26px sans-serif'; ctx.textAlign='center';
        ctx.fillText('+', bx+cw/2, by+ch/2-6); ctx.textAlign='left';
        ctx.fillStyle=limitReached?'#ffca28':'#8BC34A'; ctx.font='bold 12px sans-serif'; ctx.textAlign='center';
        ctx.fillText(limitReached?'名额已满·需满级解锁':'点击招募英雄', bx+cw/2, by+ch/2+20); ctx.textAlign='left';
      } else {
        const def=UNIT_TYPES[slot.unitType];
        const alive = slot.state==='alive';
        // 格子底色
        ctx.fillStyle = alive?'rgba(76,175,80,0.18)':(slot.state==='reviving'?'rgba(255,193,7,0.18)':'rgba(100,100,100,0.4)');
        rr(ctx,bx,by,cw,ch,8); ctx.fill();
        // 名字
        ctx.fillStyle='#fff'; ctx.font='bold 14px sans-serif';
        ctx.fillText((slot.heroName||def.name||'?'), bx+10, by+20);
        // 等级
        ctx.fillStyle='#FFD700'; ctx.font='bold 13px sans-serif'; ctx.textAlign='right';
        ctx.fillText('Lv'+(slot.heroLevel||1), bx+cw-10, by+20); ctx.textAlign='left';
        // 兵种/属性
        ctx.fillStyle=T.textSecondary; ctx.font='11px sans-serif';
        ctx.fillText(def.name+' HP'+def.hp+' ATK'+def.atk, bx+10, by+40);
        // 状态
        ctx.fillStyle = alive?'#4CAF50':(slot.state==='reviving'?'#FFC107':'#F44336');
        ctx.font='bold 12px sans-serif';
        ctx.fillText(alive?'⭕ 存活':(slot.state==='reviving'?'⏳ 复活中 '+ (slot.reviveTimer||0).toFixed(0)+'s':'💀 阵亡'), bx+10, by+62);
        // 复活按钮（阵亡）
        if(!alive && slot.state!=='reviving'){
          ctx.fillStyle='#e94560'; rr(ctx, bx+cw-78, by+50, 68, 26, 5); ctx.fill();
          ctx.fillStyle='#fff'; ctx.font='bold 11px sans-serif'; ctx.textAlign='center';
          ctx.fillText('复活'+slot.reviveCost, bx+cw-44, by+67); ctx.textAlign='left';
        }
        // 选路按钮（上/中/下）
        const laneLabels=['上','中','下'];
        ctx.font='bold 12px sans-serif';
        for(let l=0;l<3;l++){
          const lx=bx+10+l*30, ly=by+ch-28;
          const sel = (slot.lane===l);
          ctx.fillStyle = sel?'#4FC3F7':'rgba(255,255,255,0.12)';
          ctx.beginPath(); ctx.arc(lx+11, ly+11, 11, 0, Math.PI*2); ctx.fill();
          ctx.fillStyle = sel?'#003':'#aaa'; ctx.textAlign='center';
          ctx.fillText(laneLabels[l], lx+11, ly+15); ctx.textAlign='left';
        }
        ctx.fillStyle=T.textSecondary; ctx.font='10px sans-serif'; ctx.textAlign='right';
        ctx.fillText('点圆选路', bx+cw-6, by+ch-14); ctx.textAlign='left';
      }
    });
  }
  // 祭坛召唤子菜单（在全屏界面上弹出）
  if (game.altarPickMenu) {
    const heroTypes = ['melee','archer','mage','cannon'];
    drawPanel(120, 150, 960, 300, T.textGold, 12);
    ctx.fillStyle='#e94560'; rr(ctx, 1010, 158, 52, 36, 5); ctx.fill();
    ctx.fillStyle='#fff'; ctx.font='bold 18px sans-serif'; ctx.textAlign='center';
    ctx.fillText('✕', 1036, 182); ctx.textAlign='left';
    ctx.fillStyle=T.textGold; ctx.font='bold 18px sans-serif';
    ctx.fillText('选择英雄（基础兵种）· 费用递增', 140, 180);
    const _ow2=unlockedHeroCount('my'), _lm2=heroSlotsLimit('my');
    ctx.fillStyle=T.textSecondary; ctx.font='12px sans-serif';
    ctx.fillText('已拥有 '+_ow2+'/'+_lm2+' 英雄 · 每满1个10级+1名额', 140, 200);
    ctx.fillText('点击下方兵种解锁该栏位', 140, 430);
    const menuX=140, menuY=215, btnW=220, btnH=88, gap=14;
    heroTypes.forEach((t,i)=>{
      const col=i%4, row=Math.floor(i/4);
      const bx=menuX+col*(btnW+gap), by=menuY+row*(btnH+gap);
      const def=UNIT_TYPES[t];
      const cost=summonCost(t,'my');
      const canAfford=game.gold>=cost;
      ctx.fillStyle=canAfford?'rgba(76,175,80,0.3)':'rgba(100,100,100,0.3)';
      ctx.fillRect(bx,by,btnW,btnH);
      ctx.strokeStyle=canAfford?'#4CAF50':'#666'; ctx.lineWidth=2;
      ctx.strokeRect(bx,by,btnW,btnH);
      ctx.fillStyle=canAfford?T.textPrimary:T.textSecondary; ctx.font='bold 16px sans-serif';
      ctx.fillText(def.name,bx+12,by+28);
      ctx.fillStyle=T.textGold; ctx.font='14px sans-serif';
      ctx.fillText(cost+'金',bx+12,by+52);
      ctx.fillStyle=T.textSecondary; ctx.font='11px sans-serif';
      ctx.fillText('HP'+def.hp+' ATK'+def.atk, bx+12,by+72);
    });
    ctx.fillStyle=T.textSecondary; ctx.font='12px sans-serif';
    ctx.fillText('点击✕或菜单外关闭', 140, 425);
  }

  // 图鉴覆盖层
  drawCodex();

  ctx.restore(); // 结束游戏内容区translate

  // 游戏结束弹窗（canvas渲染）
  if (game.gameOver) {
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(0,0,CANVAS_W,CANVAS_H);
    const pw=400, ph=250, px=(CANVAS_W-pw)/2, py=(CANVAS_H-ph)/2;
    drawPanel(px,py,pw,ph, game.gameOverWin?'#4CAF50':'#F44336', 14);
    ctx.lineWidth = 3;
    ctx.fillStyle = game.gameOverWin?'#4CAF50':'#F44336';
    ctx.font = 'bold 36px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(game.gameOverWin?'胜利！':'失败...', CANVAS_W/2, py+60);
    ctx.fillStyle = T.textPrimary; ctx.font = '18px sans-serif';
    ctx.fillText(game.gameOverWin?
      `用时${Math.floor(game.time/60)}分${Math.floor(game.time%60)}秒`:
      '基地被摧毁了...', CANVAS_W/2, py+110);
    // 再来按钮
    const bw=160, bh=50, bx=(CANVAS_W-bw)/2, by=py+150;
    const obgrad = ctx.createLinearGradient(0,by,0,by+bh);
    obgrad.addColorStop(0,'#ff6b81'); obgrad.addColorStop(1,'#c70039');
    rr(ctx, bx, by, bw, bh, 8);
    ctx.fillStyle = obgrad; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px sans-serif';
    ctx.fillText('再来', CANVAS_W/2, by+bh/2);
    game._restartBtn = {x:bx, y:by, w:bw, h:bh};
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // ===== 顶部HUD（canvas渲染，替代DOM）=====
  drawHUD();
}

// 顶部HUD栏（canvas渲染）
function drawHUD() {
  drawS1Panels();
  // v14.72 BOSS 击杀奖励提示：仅视觉，不参与任何模拟量
  if (game && game._v72BossBuffEndT && game.time < game._v72BossBuffEndT) {
    const _bw = 430, _bx = (CANVAS_W - _bw) / 2, _by = HUD_H + 14;
    ctx.fillStyle = 'rgba(6,10,16,0.92)';
    rr(ctx, _bx, _by, _bw, 34, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,213,79,0.85)'; ctx.lineWidth = 1.5;
    rr(ctx, _bx, _by, _bw, 34, 8); ctx.stroke();
    ctx.fillStyle = '#FFD54F'; ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🐉 巨龙已死：双方阵营攻速 +30%', CANVAS_W / 2, _by + 17);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  } // v14.70 S1 UI 面板（经济/羁绊/商店）
  const T = THEMES[currentTheme];
  ctx.font = 'bold 16px sans-serif';
  ctx.textBaseline = 'middle';
  let hx = 12;
  // 3C标记
  ctx.fillStyle = '#FF4081';
  ctx.fillText('3C', hx, HUD_H/2);
  hx += 35;
  // 金币
  ctx.fillStyle = T.textGold;
  ctx.fillText('💰 ' + Math.floor(game.gold), hx, HUD_H/2);
  hx += 100;
  // 时间
  const m=Math.floor(game.time/60), s=Math.floor(game.time%60);
  ctx.fillStyle = T.textPrimary;
  ctx.fillText('⏱ '+m+':'+String(s).padStart(2,'0'), hx, HUD_H/2);
  hx += 90;
  // 塔数
  const myT = game.towers.filter(t=>t.side==='my'&&t.alive).length;
  const enT = game.towers.filter(t=>t.side==='enemy'&&t.alive).length;
  ctx.fillStyle = '#4CAF50'; ctx.fillText('🛡我方:'+myT, hx, HUD_H/2);
  hx += 75;
  ctx.fillStyle = '#F44336'; ctx.fillText('敌方:'+enT, hx, HUD_H/2);
  hx += 75;
  // 单位数
  const totalU = game.units.length;
  const combatU = game.units.filter(u=>u.type!=='skeleton'&&u.type!=='golem').length;
  const summonU = game.units.filter(u=>u.type==='skeleton'||u.type==='golem').length;
  ctx.fillStyle = T.textPrimary; ctx.fillText('⚔单位:'+totalU+'(战'+combatU+'/召'+summonU+')', hx, HUD_H/2);
  hx += 160;
  // 小兵等级
  ctx.fillStyle = T.textSecondary; ctx.fillText('👾小兵Lv:'+(Math.floor(game.time/MINION_LEVEL_INTERVAL)+1), hx, HUD_H/2);

  // ===== 调试信息面板（DEBUG开启时）=====
  if (DEBUG) {
    const now = performance.now();
    if (!drawHUD._lastT) drawHUD._lastT = now;
    const dtFps = now - drawHUD._lastT;
    drawHUD._lastT = now;
    drawHUD._fps = drawHUD._fps ? drawHUD._fps*0.9 + (1000/Math.max(1,dtFps))*0.1 : 60;
    const cU = game.units.filter(u=>u.type!=='skeleton'&&u.type!=='golem').length;
    const sU = game.units.filter(u=>u.type==='skeleton'||u.type==='golem').length;
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(4, 4, 240, 92);
    ctx.strokeStyle = '#0f0'; ctx.lineWidth = 1;
    ctx.strokeRect(4, 4, 240, 92);
    ctx.fillStyle = '#0f0'; ctx.font = '11px monospace'; ctx.textBaseline = 'top';
    ctx.fillText('FPS: ' + drawHUD._fps.toFixed(1), 8, 8);
    ctx.fillText('单位: ' + game.units.length + ' (战' + cU + '/召' + sU + ')', 8, 22);
    ctx.fillText('视口: ' + Math.round(viewX) + ',' + Math.round(viewY), 8, 36);
    ctx.fillText('主题: ' + currentTheme, 8, 50);
    ctx.fillText('日志: ' + debugLogs.length + ' 条', 8, 64);
    ctx.fillText('金币: ' + Math.floor(game.gold) + ' 时间: ' + game.time.toFixed(1), 8, 78);
    ctx.restore();
  }
}

function shade(c,p) {
  const n=parseInt(c.replace('#',''),16);
  const a=Math.round(2.55*p);
  const R=Math.max(0,Math.min(255,(n>>16)+a));
  const G=Math.max(0,Math.min(255,((n>>8)&0xff)+a));
  const B=Math.max(0,Math.min(255,(n&0xff)+a));
  return '#'+(0x1000000+R*0x10000+G*0x100+B).toString(16).slice(1);
}

