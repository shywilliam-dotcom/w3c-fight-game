// ===== v14.42 野区营地（野怪）=====
// 位置严格镜像：1050 ↔ 3150（x→4200-x），734 ↔ 1426（y→2160-y）
// 左上红 / 右下红 互为镜像；右上蓝 / 左下蓝 互为镜像；红蓝各两处，双方机会完全一致
// v14.42 野区营地：左右必须同色（x→4200-x 镜像时 kind 也要一致），
// 否则"我方近红、敌方近蓝"= 红强蓝弱就直接变成单边开小灶（v14.37 就是这么翻的车）
const CAMP_DEFS = [
  { key: 'A', kind: 'red',  x: 1050, y: 734  },
  { key: 'B', kind: 'red',  x: 3150, y: 734  },
  { key: 'C', kind: 'blue', x: 1050, y: 1426 },
  { key: 'D', kind: 'blue', x: 3150, y: 1426 },
].map(c => ({ key: c.key, kind: c.kind, x: Math.round(c.x*GEO), y: Math.round(c.y*GEO) }));
const CAMP_RESPAWN = 45;      // 击杀后重生秒数（王者红蓝 buff 90s，本作节奏快一倍）
const CAMP_LEASH_R  = Math.round(380 * GEO);    // 脱战回营半径（随 GEO 放大）
const CAMP_GOLD     = { red: 45, blue: 40 };
const CAMP_EXP      = 110;
const CAMP_BUFF_T   = 25;     // buff 持续秒数

function spawnCampMonster(camp) {
  const isRed = camp.kind === 'red';
  const hp = isRed ? 140 : 120;
  const u = {
    x: camp.x, y: camp.y, homeX: camp.x, homeY: camp.y,
    lane: nearestLaneByY(camp.y), side: 'neutral', type: 'monster', isMonster: true,
    campRef: camp, kind: camp.kind, dir: 1, level: 1,
    name: isRed ? '烈焰野怪' : '霜寒野怪',
    hp, maxHp: hp, atk: 26, atkSpeed: 0.8, range: Math.round(78*GEO), speed: Math.round(55*GEO), atkTimer: 0,
    atkType: 'normal', armorType: 'light', flatArmor: 2, baseArmor: 2,
    crit: 0, dodge: 0, st: {}, currentTarget: null, targetSwitchTimer: 0,
    firstAttackDone: true, _aggroT: 0,
  };
  game.units.push(markPending(u));
  camp.unit = u;
  return u;
}

function monsterTick(u, dt) {
  if (u.hp <= 0) return;
  u._aggroT = Math.max(0, (u._aggroT || 0) - dt);
  if (u.atkTimer > 0) u.atkTimer -= dt;
  const homeDist = Math.hypot(u.x - u.homeX, u.y - u.homeY);
  // 脱战或离营太远 → 回营并回血（王者/LOL 的 leash 机制）
  if (u._aggroT <= 0 || homeDist > CAMP_LEASH_R) {
    if (homeDist > 12 * GEO) {
      const a = Math.atan2(u.homeY - u.y, u.homeX - u.x);
      u.x += Math.cos(a) * u.speed * dt;
      u.y += Math.sin(a) * u.speed * dt;
      u.animState = 'walk';
    } else {
      u.animState = 'idle';
      if (u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.03 * dt);
    }
    return;
  }
  // 有仇恨：找最近的挑衅者
  let best = null, bd = 1e9;
  for (const o of game.units) {
    if (o === u || o.hp <= 0 || o.isMonster) continue;
    const d = Math.hypot(o.x - u.x, o.y - u.y);
    if (d < 320 * GEO && d < bd) { bd = d; best = o; }
  }
  if (!best) { u.animState = 'idle'; return; }
  if (bd > u.range) {
    const a = Math.atan2(best.y - u.y, best.x - u.x);
    u.x += Math.cos(a) * u.speed * dt;
    u.y += Math.sin(a) * u.speed * dt;
    u.animState = 'walk';
  } else if (u.atkTimer <= 0) {
    u.atkTimer = 1 / u.atkSpeed;
    u.animState = 'attack';
    doAttack(u, best, null);
  }
}

function jungleKill(att, tgt) {
  const camp = tgt.campRef;
  const kind = tgt.kind || 'red';
  const gold = CAMP_GOLD[kind] || 40;
  const aiWallet = (att.side === 'my') ? (!!game.aiControlBoth || !!game._watchMode) : true;
  if (aiWallet) game.aiGold[att.side] = (game.aiGold[att.side] || 0) + gold;
  else game.gold += gold;
  if (game.incomeSrc) game.incomeSrc[att.side].kill += gold;
  giveExp(att, tgt.x, tgt.y, CAMP_EXP);
  // 红 buff：攻击力；蓝 buff：攻速（复用现有临时增益字段）
  if (kind === 'red') { att.atkBuff = 0.18; att.atkBuffT = CAMP_BUFF_T; }
  else { att.atkSpdBuff = 0.20; att.atkSpdBuffT = CAMP_BUFF_T; }
  game._jk = game._jk || {my:0, enemy:0};
  game._jk[att.side] = (game._jk[att.side]||0) + 1;
  aiStat(att.side, 'jungle');
  if (camp) { camp.alive = false; camp.timer = CAMP_RESPAWN; camp.unit = null; }
  pushCombatLog(`🌿 ${att.name || '英雄'} 击杀${tgt.name}：+${gold}金 +${CAMP_EXP}经验 +${kind === 'red' ? '烈焰之力' : '霜寒疾风'}(${CAMP_BUFF_T}s)`, att.side);
}

function updateCamps(game, dt) {
  game.camps.forEach(c => {
    // 兜底：野怪被非 applyDmg 路径打死（范围技能/箭雨直扣血）→ 一样进重生计时
    if (c.alive && (!c.unit || c.unit.hp <= 0)) {
      c.alive = false; c.timer = CAMP_RESPAWN; c.unit = null;
      return;
    }
    if (c.alive) return;
    c.timer -= dt;
    if (c.timer <= 0) { c.alive = true; spawnCampMonster(c); }
  });
}

function buildTerrainTexture(themeName) {
  const c = document.createElement('canvas');
  c.width = TERRAIN_W; c.height = TERRAIN_H;
  const g = c.getContext('2d');
  g.scale(TERRAIN_SCALE, TERRAIN_SCALE);
  let seed = 20241120;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

  // ---- 1. 阵营半场染色（左蓝右红，中央渐隐）----
  const lg = g.createLinearGradient(0, 0, WORLD_W, 0);
  lg.addColorStop(0.00, 'rgba(52,120,235,0.16)');
  lg.addColorStop(0.30, 'rgba(52,120,235,0.06)');
  lg.addColorStop(0.47, 'rgba(52,120,235,0.01)');
  lg.addColorStop(0.53, 'rgba(235,70,70,0.01)');
  lg.addColorStop(0.70, 'rgba(235,70,70,0.06)');
  lg.addColorStop(1.00, 'rgba(235,70,70,0.16)');
  g.fillStyle = lg;
  g.fillRect(0, 0, WORLD_W, WORLD_H);

  // ---- 2. 四块野区林地（v14.44 重做：整块底色 + 边界树墙 + 密林树冠，做到一眼能看出"这是野区"）----
  WILD_ZONES.forEach((z, zi) => {
    const cx = z.x + z.w * 0.5, cy = z.y + z.h * 0.5;

    // 2a. 整块深色底：不再是"渐隐到看不见"，而是明确压暗成林地
    const base = g.createLinearGradient(0, z.y, 0, z.y + z.h);
    base.addColorStop(0.00, 'rgba(6,26,12,0.0)');
    base.addColorStop(0.12, 'rgba(8,32,15,0.62)');
    base.addColorStop(0.50, 'rgba(10,40,18,0.78)');
    base.addColorStop(0.88, 'rgba(8,32,15,0.62)');
    base.addColorStop(1.00, 'rgba(6,26,12,0.0)');
    g.fillStyle = base;
    g.fillRect(z.x, z.y, z.w, z.h);

    // 2b. 左右两端压深，形成"从这条路钻进去"的暗口
    [-1, 1].forEach(sgn => {
      const ex = sgn < 0 ? z.x : z.x + z.w;
      const eg = g.createLinearGradient(ex, 0, ex + sgn * z.w * 0.22, 0);
      eg.addColorStop(0, 'rgba(4,18,9,0.55)');
      eg.addColorStop(1, 'rgba(4,18,9,0)');
      g.fillStyle = eg;
      g.fillRect(Math.min(ex, ex + sgn * z.w * 0.22), z.y, z.w * 0.22, z.h);
    });

    // 2c. 内部泥地/苔藓斑块（打散平面感）
    // v14.44b 修左右不一致：只在左半地图的野区生成，再按 WORLD_W-x 镜像双绘，
    // 保证左右两块野区的斑块位置/形状/旋转完全一致（原来两侧各自随机，一眼能看出不一样）
    if (z.x < WORLD_W * 0.5) {
      for (let i = 0; i < 34; i++) {
        const px = z.x + rnd() * z.w, py = z.y + rnd() * z.h;
        const pr = 22 + rnd() * 66;
        const fill = rnd() < 0.6 ? 'rgba(18,58,26,0.30)' : 'rgba(50,42,26,0.22)';
        const rot = rnd() * 3.14;
        [-1, 1].forEach(sgn => {
          g.fillStyle = fill;
          g.beginPath();
          g.ellipse(sgn < 0 ? px : WORLD_W - px, py, pr, pr * 0.56, sgn < 0 ? rot : -rot, 0, Math.PI * 2);
          g.fill();
        });
      }
    }

    // 2d. 密林树冠：深色球团 + 顶部高光，密度明显高于普通草地
    const treeN = Math.round(46 * (z.w * z.h) / (1140 * 312)); // 面积越大树越多
    // v14.44b 同 2c：只左半生成，镜像双绘，左右树冠分布完全一致
    if (z.x < WORLD_W * 0.5) {
      for (let i = 0; i < treeN; i++) {
        const px = z.x + 14 + rnd() * (z.w - 28);
        const py = z.y + 10 + rnd() * (z.h - 20);
        // 避开中央换线小径，别把走廊堵成一堵墙
        if (Math.abs(px - cx) < 96) continue;
        const r = 15 + rnd() * 16;
        [-1, 1].forEach(sgn => {
          const bx = sgn < 0 ? px : WORLD_W - px;      // 镜像后的 x
          const s2 = sgn < 0 ? 1 : -1;                 // 形状整体翻面，保证是"镜像"而不是"复制"
          g.fillStyle = 'rgba(9,34,16,0.86)';
          g.beginPath(); g.arc(bx, py, r, 0, Math.PI * 2); g.fill();
          g.fillStyle = 'rgba(34,86,44,0.55)';
          g.beginPath(); g.arc(bx + s2 * r * 0.22, py - r * 0.26, r * 0.66, 0, Math.PI * 2); g.fill();
          g.fillStyle = 'rgba(74,132,74,0.30)';
          g.beginPath(); g.arc(bx + s2 * r * 0.36, py - r * 0.42, r * 0.28, 0, Math.PI * 2); g.fill();
        });
      }
    }

    // 2e. 野区中心微光（引导视线，暗示中立资源点）
    const hi = g.createRadialGradient(cx, cy, 0, cx, cy, Math.round(200 * (z.h / 468)));
    hi.addColorStop(0, 'rgba(130,220,160,0.13)');
    hi.addColorStop(1, 'rgba(130,220,160,0)');
    g.fillStyle = hi;
    g.beginPath(); g.arc(cx, cy, Math.round(200 * (z.h / 468)), 0, Math.PI * 2); g.fill();
  });

  // ---- 2f. 野区营地地标：红/蓝光圈 + 碎岩台，让小地图与世界图都能认出"这里有个刷怪点" ----
  CAMP_DEFS.forEach(cd => {
    const col = cd.kind === 'red' ? '235,90,70' : '90,150,235';
    const rg = g.createRadialGradient(cd.x, cd.y, 0, cd.x, cd.y, Math.round(120 * GEO / 1.8));
    rg.addColorStop(0, `rgba(${col},0.22)`);
    rg.addColorStop(0.55, `rgba(${col},0.10)`);
    rg.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = rg;
    g.beginPath(); g.arc(cd.x, cd.y, Math.round(120 * GEO / 1.8), 0, Math.PI * 2); g.fill();
    // 地面碎岩台
    const plR = Math.round(46 * GEO / 1.8);
    g.fillStyle = 'rgba(52,46,38,0.70)';
    g.beginPath(); g.ellipse(cd.x, cd.y + plR * 0.2, plR, plR * 0.52, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(${col},0.55)`; g.lineWidth = 3;
    g.beginPath(); g.ellipse(cd.x, cd.y + plR * 0.2, plR * 0.92, plR * 0.46, 0, 0, Math.PI * 2); g.stroke();
  });

  // ---- 2.5 v14.4 野区走廊（英雄可穿行的路间小径，视觉提示"三路可互通"）----
  WILD_ZONES.forEach(z => {
    const mid = z.x + z.w * 0.5;
    const lg2 = g.createLinearGradient(mid - 120, 0, mid + 120, 0);
    lg2.addColorStop(0.00, 'rgba(168,140,100,0)');
    lg2.addColorStop(0.24, 'rgba(178,148,106,0.26)');
    lg2.addColorStop(0.50, 'rgba(188,158,114,0.40)');
    lg2.addColorStop(0.76, 'rgba(178,148,106,0.26)');
    lg2.addColorStop(1.00, 'rgba(168,140,100,0)');
    g.fillStyle = lg2;
    g.fillRect(mid - 120, z.y - 40, 240, z.h + 80);
    // v14.44b 石粒/踏痕也只在左半生成再镜像，左右走廊的碎石位置一致
    if (z.x >= WORLD_W * 0.5) return;
    // 路缘：两侧细碎浅色石粒，把"这条路是通的"读出来
    for (let i = 0; i < 26; i++) {
      const py = z.y - 30 + (z.h + 60) * (i / 25);
      [-1, 1].forEach(sgn => {
        const off = 86 + rnd() * 22, jy = (rnd() - 0.5) * 12, rew = 7 + rnd() * 6, reh = 4 + rnd() * 4, rot = rnd() * 3.14;
        [mid + sgn * off, WORLD_W - (mid + sgn * off)].forEach(mx => {
          g.fillStyle = 'rgba(228,208,170,0.16)';
          g.beginPath();
          g.ellipse(mx, py + jy, rew, reh, rot, 0, Math.PI * 2);
          g.fill();
        });
      });
    }
    // 踏痕脚印感：沿走廊纵向排布的小亮点
    for (let i = 0; i < 7; i++) {
      const py = z.y - 20 + (z.h + 40) * (i / 6);
      const dx = (rnd() - 0.5) * 90, rot = rnd() * 3.14;
      [mid + dx, WORLD_W - (mid + dx)].forEach(mx => {
        g.fillStyle = 'rgba(226,202,160,0.075)';
        g.beginPath(); g.ellipse(mx, py, 26, 13, rot, 0, Math.PI * 2); g.fill();
      });
    }
  });

  // ---- 3. 地图边界岩壁（四周环绕，避免"画布露边"的廉价感）----
  // v14.44b 岩壁也改成"生成一次 + 四向镜像"，原来四条边各自随机，左右/上下边界长得不一样
  const drawRockBand = (horizontal) => {
    for (let i = 0; i < 34; i++) {
      const t = i / 33;
      const rw = horizontal ? 70 + rnd() * 60 : 46 + rnd() * 40;
      const rh = horizontal ? 42 + rnd() * 34 : 70 + rnd() * 60;
      const col = `rgba(${38 + rnd() * 18 | 0},${40 + rnd() * 18 | 0},${52 + rnd() * 22 | 0},0.55)`;
      const rot = rnd() * 3.14;
      const jit = (rnd() - 0.5) * 40;
      let pts;
      if (horizontal) {
        const px = t * WORLD_W * 0.5, py = 28*GEO + jit;
        pts = [[px, py], [WORLD_W - px, py], [px, WORLD_H - py], [WORLD_W - px, WORLD_H - py]];
      } else {
        const py = t * WORLD_H, px = 28*GEO + jit;
        pts = [[px, py], [WORLD_W - px, py]];
      }
      g.fillStyle = col;
      pts.forEach(([x2, y2]) => {
        g.beginPath(); g.ellipse(x2, y2, rw * 0.5, rh * 0.5, rot, 0, Math.PI * 2); g.fill();
      });
    }
  };
  drawRockBand(true);
  drawRockBand(false);

  // ---- 4. 中央遗迹广场（交战区地标）----
  const cx = WORLD_W / 2, cy = WORLD_H / 2;
  // 外圈大环
  g.strokeStyle = 'rgba(200,170,90,0.16)';
  g.lineWidth = 18;
  g.beginPath(); g.arc(cx, cy, Math.round(300*GEO), 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(255,215,120,0.10)';
  g.lineWidth = 3;
  g.beginPath(); g.arc(cx, cy, Math.round(300*GEO), 0, Math.PI * 2); g.stroke();
  // 内圈符文环
  g.strokeStyle = 'rgba(230,200,120,0.22)';
  g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, Math.round(150*GEO), 0, Math.PI * 2); g.stroke();
  // 放射符线（12 道）
  g.strokeStyle = 'rgba(230,200,120,0.13)';
  g.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 40*GEO, cy + Math.sin(a) * 40*GEO);
    g.lineTo(cx + Math.cos(a) * 145*GEO, cy + Math.sin(a) * 145*GEO);
    g.stroke();
  }
  // 广场地面石板
  g.fillStyle = 'rgba(60,58,72,0.22)';
  g.beginPath(); g.arc(cx, cy, Math.round(130*GEO), 0, Math.PI * 2); g.fill();

  // ---- 5. 道路两侧的土色镶边（让路面"沉"下去）----
  g.strokeStyle = 'rgba(0,0,0,0.16)';
  g.lineWidth = 26;
  g.lineCap = 'round';
  LANE_Y.forEach(() => {});

  terrainCanvas = c;
  terrainTheme = themeName;
}

// 当前主题下若无地形缓存则重建
function ensureTerrain() {
  if (!terrainCanvas || terrainTheme !== currentTheme) buildTerrainTexture(currentTheme);
}

// ---- 固定 seed 装饰（树/岩石/草丛）----
let decorations = [];
function buildDecorations() {
  decorations = [];
  let seed = 999;
  const rnd = () => { seed = (seed*1103515245 + 12345) & 0x7fffffff; return seed/0x7fffffff; };
  const pushIfClear = (x, y, kind, s) => {
    if (x < 40 || x > WORLD_W - 40 || y < 40 || y > WORLD_H - 40) return;
    for (const ly of LANE_Y) { if (Math.abs(y - ly) < 195) return; }
    if (x < 250*GEO && Math.abs(y - LANE_Y[1]) < 250*GEO) return;
    if (x > (4200-250)*GEO && Math.abs(y - LANE_Y[1]) < 250*GEO) return;
    // 塔位净空
    for (const [tx, ty] of MY_TOWER_POS) if (Math.hypot(x-tx, y-ty) < 95) return;
    for (const [tx, ty] of MY_TOWER_POS) if (Math.hypot(x-(WORLD_W-tx), y-ty) < 95) return;
    decorations.push({ x, y, kind, s });
  };

  // v14.44b 装饰物左右镜像：只生成左半地图的，再按 WORLD_W-x 复刻一份，
  // 修掉原来"两侧各随机一次"导致左右树/石/草丛分布对不上的问题
  const pushPair = (x, y, kind, sc) => {
    pushIfClear(x, y, kind, sc);
    pushIfClear(WORLD_W - x, y, kind, sc);
  };
  // 1) 四块野区的林线（沿椭圆外缘成环，形成"树林围空场"）
  WILD_ZONES.forEach(z => {
    if (z.x >= WORLD_W * 0.5) return; // 右半块由左半镜像生成，跳过
    const cx = z.x + z.w / 2, cy = z.y + z.h / 2;
    const rx = z.w / 2 + 30, ry = z.h / 2 + 16;
    const n = Math.floor((z.w + z.h) / 40);
    for (let i = 0; i < n; i++) {
      if (rnd() < 0.34) continue; // 留缺口，让林线成团而非等距环
      const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.18;
      const k = 0.94 + rnd() * 0.24;
      const px = cx + Math.cos(a) * rx * k;
      const py = cy + Math.sin(a) * ry * k;
      pushPair(px, py, 'tree', 0.70 + rnd() * 0.55);
      if (rnd() < 0.42) {
        pushPair(px + (rnd() - 0.5) * 52, py + (rnd() - 0.5) * 34, 'tree', 0.60 + rnd() * 0.45);
      }
    }
    // 野区内部点缀：岩石 + 草丛（中心留空给将来的中立野怪）
    for (let i = 0; i < 9; i++) {
      const a = rnd() * Math.PI * 2, r = 0.30 + rnd() * 0.42;
      pushPair(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r,
        rnd() < 0.55 ? 'rock' : 'bush', 0.65 + rnd() * 0.5);
    }
  });

  // 2) 地图四周密林边界（与地形岩壁带叠加，形成包裹感）
  // 只在左半/上半生成，四向镜像（左右 + 上下），四条边界长得一致
  for (let x = 70; x < WORLD_W * 0.5; x += 44) {
    const jt = 62 + rnd() * 46, sc = 0.80 + rnd() * 0.5;
    pushIfClear(x, jt, 'tree', sc);
    pushIfClear(WORLD_W - x, jt, 'tree', sc);
    pushIfClear(x, WORLD_H - jt, 'tree', sc);
    pushIfClear(WORLD_W - x, WORLD_H - jt, 'tree', sc);
  }
  for (let y = 70; y < WORLD_H * 0.5; y += 44) {
    const jx = 62 + rnd() * 46, sc = 0.80 + rnd() * 0.5;
    pushIfClear(jx, y, 'tree', sc);
    pushIfClear(WORLD_W - jx, y, 'tree', sc);
    pushIfClear(jx, WORLD_H - y, 'tree', sc);
    pushIfClear(WORLD_W - jx, WORLD_H - y, 'tree', sc);
  }

  // 3) 路旁点缀（贴路边的小灌木与碎石，让道路两侧有细节）
  for (let i = 0; i < 80; i++) {
    const lane = Math.floor(rnd() * 3);
    const x = 420 + rnd() * (WORLD_W * 0.5 - 420);   // 只取左半，右半靠镜像
    const y = LANE_Y[lane] + (rnd() < 0.5 ? -1 : 1) * (205 + rnd() * 60);
    pushPair(x, y, rnd() < 0.72 ? 'bush' : 'rock', 0.55 + rnd() * 0.4);
  }
}
// ---- 路面碎石（静态分布）----
let lanePebbles = [];
function buildLanePebbles() {
  lanePebbles = [];
  let seed = 7777;
  const rnd = () => { seed = (seed*1103515245 + 12345) & 0x7fffffff; return seed/0x7fffffff; };
  for (let i = 0; i < 430; i++) {
    const lane = Math.floor(rnd() * 3);
    // 只取左半地图，右半用 x 镜像 + 同一 lane 镜像后的路面 y，保证左右碎石一致
    const x = 200 + rnd() * (WORLD_W * 0.5 - 200);
    const dy = (rnd() - 0.5) * 330, r = 1.4 + rnd() * 3.2;
    lanePebbles.push({ x: x, y: getRoadY(lane, x) + dy, r: r });
    lanePebbles.push({ x: WORLD_W - x, y: getRoadY(lane, WORLD_W - x) + dy, r: r });
  }}

function drawDecorations() {
  for (const d of decorations) {
    if (d.x < viewX-140 || d.x > viewX + VIEW_W/zoom + 140) continue;
    if (d.y < viewY-140 || d.y > viewY + VIEW_H/zoom + 140) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(d.s, d.s);
    if (d.kind === 'tree') {
      // 树底投影
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath(); ctx.ellipse(5, 4, 18, 7, 0, 0, Math.PI*2); ctx.fill();
      // 树干（短而粗，修正"棒棒糖"比例）
      const trunk = ctx.createLinearGradient(-3, 0, 3, 0);
      trunk.addColorStop(0, '#3E2723'); trunk.addColorStop(0.45, '#7A5540'); trunk.addColorStop(1, '#33201B');
      ctx.fillStyle = trunk;
      ctx.fillRect(-3.5, 2, 7, 11);
      // 树冠：四层错位椭圆，形成蓬松体积
      ctx.fillStyle = '#123A18';
      ctx.beginPath(); ctx.ellipse(0, -6, 19, 16, 0, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#1B5A22';
      ctx.beginPath(); ctx.ellipse(-7, -13, 13, 11, 0, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#246E2B';
      ctx.beginPath(); ctx.ellipse(6, -11, 11, 10, 0, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#2F8536';
      ctx.beginPath(); ctx.ellipse(-3, -17, 8, 7, 0, 0, Math.PI*2); ctx.fill();
      // 顶部受光高光
      ctx.fillStyle = 'rgba(150,225,150,0.34)';
      ctx.beginPath(); ctx.ellipse(-6, -19, 5, 4, -0.3, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath(); ctx.ellipse(3, -15, 4, 3, 0.2, 0, Math.PI*2); ctx.fill();
    } else if (d.kind === 'rock') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(2, 5, 15, 6, 0, 0, Math.PI*2); ctx.fill();
      const rg = ctx.createLinearGradient(-12, -10, 12, 8);
      rg.addColorStop(0, '#8FA3B0'); rg.addColorStop(1, '#455A64');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.ellipse(0, 0, 14, 9, 0, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath(); ctx.ellipse(-4, -3, 6, 3, -0.4, 0, Math.PI*2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath(); ctx.ellipse(1, 2, 14, 5, 0, 0, Math.PI*2); ctx.fill();
      for (let i=0;i<5;i++){
        ctx.fillStyle = i%2 ? '#3E7C2A' : '#2E5E1E';
        ctx.beginPath(); ctx.arc(-10+i*5, -2+Math.sin(i)*2, 6, 0, Math.PI*2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(150,220,120,0.35)';
      ctx.beginPath(); ctx.arc(-4, -6, 3, 0, Math.PI*2); ctx.fill();
    }
    ctx.restore();
  }
}

