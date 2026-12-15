// ============ 交互 =====
// 滚轮滚动日志
canvas.addEventListener('wheel', e => {
  if (!duelAnim) return;
  const rect = canvas.getBoundingClientRect();
  const p = toCanvasXY(e.clientX, e.clientY);
  const mx = p.cx, my = p.cy;
  // 日志区域：x=760~1160, y=80~580
  if (mx >= 760 && mx <= 1160 && my >= 80 && my <= 580) {
    e.preventDefault();
    duelLogScroll = Math.max(0, duelLogScroll + e.deltaY * 0.8);
    duelLogAutoScroll = false; // 用户手动滚动后停止自动滚动
    render();
  }
}, {passive: false});

canvas.addEventListener('click', e => {
  try {
  const pos = toCanvasXY(e.clientX, e.clientY);
  let cx = pos.cx, cy = pos.cy; // v14.43 修 bug：下方 cy -= HUD_H 需要可写，const 会导致点「开始对战」直接抛 TypeError
  // 游戏结束时：点击"再来"按钮重启
  if (game.gameOver) {
    if (game._restartBtn && cx >= game._restartBtn.x && cx <= game._restartBtn.x+game._restartBtn.w &&
        cy >= game._restartBtn.y && cy <= game._restartBtn.y+game._restartBtn.h) {
      restartGame();
    }
    return;
  }
  // v14.70 商店卡片点击（复用既有 unlockAltarSlot 招募路径）
  {
    const s0 = s1Layout().shop;   // 此块在 cy-=HUD_H 之前，用 canvas 坐标
    if (game.started && !game.altarPickMenu && !game.heroMenuOpen && !codexOpen &&
        cx >= s0.x && cx <= s0.x + s0.w && cy >= s0.y && cy <= s0.y + s0.h) {
      const types = s1ShopTypes();
      for (let i = 0; i < types.length; i++) {
        const r = s1ShopRect(i);
        if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) { s1Buy(types[i]); render(); return; }
      }
      return;
    }
  }

  // 排除摇杆区和技能盘区域（这些由mousedown/touchstart处理，click不响应）
  {
    let gx = cx, gy = cy; if (gy >= HUD_H) gy -= HUD_H;
    const h = getControlledHero();
    if (h) {
      let onPanel = (gx < 320 && gy > 450 && gy < 600); // 摇杆区
      for (const k of ['atk','ult','skill','lh','deny']) { const b=skillBtns[k]; if (Math.hypot(gx-b.x,gy-b.y)<=b.r+8) onPanel=true; }
      if (onPanel) return;
    }
    // 小地图区（左上）
    if (gx>=8 && gx<=248 && gy>=8 && gy<=152) return;
  }
  // 点击HUD区域不处理游戏逻辑
  if (cy < HUD_H) return;
  cy -= HUD_H; // 转换为游戏区域坐标(0-720)
  // 开始对战按钮（优先处理，不受拖拽影响；图鉴/选兵界面打开时禁用，避免误触）
  if (!game.started && !codexOpen && !game.altarPickMenu && cx >= CANVAS_W/2-200 && cx <= CANVAS_W/2+200 && cy >= 280 && cy <= 380) {
    game.started = true; dragMoved = false; render(); return;
  }

  if (dragMoved || mmDragging) { dragMoved = false; mmDragging = false; return; }

  // 小地图点击跳转（覆盖层菜单打开时不响应，避免拦截选兵按钮）
  const mmW = 400, mmH = 240, mmX = 8, mmY = 360;
  if (!codexOpen && !game.altarPickMenu && cx >= mmX && cx <= mmX+mmW && cy >= mmY && cy <= mmY+mmH) {
    const wx = (cx - mmX) / mmW * WORLD_W;
    const wy = (cy - mmY) / mmH * WORLD_H;
    viewX = Math.max(0, Math.min(WORLD_W - VIEW_W/zoom, wx - (VIEW_W/zoom)/2));
    viewY = Math.max(0, Math.min(WORLD_H - VIEW_H/zoom, wy - (VIEW_H/zoom)/2));
    render(); return;
  }

  // canvas左下角按钮检测（从右下角移到左下角）
  const btnW = 70, btnH = 30;
  const btnStartX = 970, btnStartY = 0;
  const btns = [
    {x:0, y:0, act:'speed'},
    {x:1, y:0, act:'auto'},
    {x:0, y:1, act:'settings'},
    {x:1, y:1, act:'codex'},
    {x:2, y:0, act:'sim'}
  ];
  for (const b of btns) {
    const bx = btnStartX + b.x*(btnW+5);
    const by = btnStartY + b.y*(btnH+5);
    if (cx >= bx && cx <= bx+btnW && cy >= by && cy <= by+btnH) {
      if (b.act==='speed') { game.speed = game.speed>=4?1:game.speed*2; if(DEBUG) dlog('click','speed -> '+game.speed); }
      else if (b.act==='auto') { game.autoRevive = !game.autoRevive; if(DEBUG) dlog('click','autoRevive -> '+game.autoRevive); pushCombatLog(game.autoRevive?'💚 自动复活已开启':'💔 自动复活已关闭'); }
      else if (b.act==='settings') { game.settingsOpen = !game.settingsOpen; if(DEBUG) dlog('click','settings -> '+game.settingsOpen); }
      else if (b.act==='codex') { showCodex(); }
      else if (b.act==='sim') { game.simOpen = !game.simOpen; if(DEBUG) dlog('click','sim -> '+game.simOpen); }
      return;
    }
  }

  // 设置菜单点击
  if (game.settingsOpen) {
    // 关闭按钮
    if (cx >= 1140 && cx <= 1175 && cy >= 385 && cy <= 410) { game.settingsOpen=false; render(); return; }
    // 主题按钮
    const themeNames = ['dark','light','youth','girl','business'];
    for (let i=0;i<5;i++){
      const bx = 910 + i*53, by = 430;
      if (cx >= bx && cx <= bx+48 && cy >= by && cy <= by+55) {
        applyTheme(themeNames[i]);
        if(DEBUG) dlog('theme', 'switch to ' + themeNames[i]);
        render(); return;
      }
    }
    // 重开游戏
    if (cx >= 910 && cx <= 1170 && cy >= 500 && cy <= 530) { game.settingsOpen=false; initGame(); return; }
    // 模拟1局
    if (cx >= 910 && cx <= 1170 && cy >= 538 && cy <= 568) { game.settingsOpen=false; startSimulation(1); return; }
    // 点击菜单外关闭
    if (!(cx >= 900 && cx <= 1180 && cy >= 380 && cy <= 610)) { game.settingsOpen=false; render(); return; }
  }
  // 模拟菜单点击
  if (game.simOpen) {
    if (cx >= 10 && cx <= 290 && cy >= 495 && cy <= 525) { game.simOpen=false; showCodex(); duelMode=true; duelPick=0; duelA=null; duelB=null; duelAnim=null; duelTeamA=[]; duelTeamB=[]; render(); return; }
    if (cx >= 10 && cx <= 290 && cy >= 525 && cy <= 555) { game.simOpen=false; showCodex(); duelMode=true; duelPick=10; duelTeamA=[]; duelTeamB=[]; duelAnim=null; render(); return; }
    if (cx >= 10 && cx <= 290 && cy >= 555 && cy <= 585) { game.simOpen=false; startSimulation(1); return; }
    // 点击菜单外关闭
    if (!(cx >= 10 && cx <= 290 && cy >= 480 && cy <= 610)) { game.simOpen=false; render(); return; }
  }

  // 战场坐标：屏幕坐标 + 视口偏移
  const fcX = cx/zoom + viewX;
  const fcY = cy + viewY;

  // ===== 覆盖层菜单打开时，跳过战场单位/祭坛点击（避免菜单按钮被背后单位拦截）=====
  if (!game.altarPickMenu && !codexOpen && !game.heroMenuOpen) {
  // ===== 单位点击（优先于祭坛，避免英雄在祭坛附近时点不中）=====
  let nearUnit = null, nd = Infinity;
  game.units.forEach(u => {
    if (u.hp<=0) return;
    const d = Math.hypot(fcX-u.x, fcY-u.y);
    const hitR = u.isHero ? 120 : 80;
    if (d < nd && d < hitR) { nd = d; nearUnit = u; }
  });
  if (nearUnit) {
    // 操控模式：点敌方单位→攻击指令；点己方英雄→切换操控
    const ctrl = game.selectedUnit;
    if (ctrl && ctrl._playerControlled && ctrl.hp>0) {
      if (nearUnit.side!==ctrl.side) {
        ctrl._manualOrder = {type:'attack', target:nearUnit};
        ctrl.currentTarget = nearUnit;
        render(); return;
      }
      if (nearUnit.isHero && nearUnit.side==='my') {
        ctrl._playerControlled=false; ctrl._manualOrder=null;
        nearUnit._playerControlled=true;
        game.selectedUnit=nearUnit;
        render(); return;
      }
    }
    game.selectedUnit = nearUnit;
    game.selectedTower = null;
    game.upgradeMenu = null;
    game.transformOpen = false;
    // 点己方英雄：自动进入操控模式
    if (nearUnit.isHero && nearUnit.side==='my') nearUnit._playerControlled=true;
    render();
    return;
  }

  // ===== 主基地（=祭坛）点击：打开全屏英雄管理界面 =====
  let altarClicked = false;
  game.altars.forEach((altar, ai) => {
    if (altar.side !== 'my') return;
    if (Math.abs(fcX - altar.x) > 170 || Math.abs(fcY - altar.y) > 230) return;
    altarClicked = true;
    game.heroMenuOpen = true;
    game.selectedUnit = null; game.selectedTower = null;
    game.upgradeMenu = null; game.transformOpen = false;
    render();
  });
  if (altarClicked) return;
  } // end 覆盖层菜单守卫

  // ===== 全屏英雄管理界面点击 =====
  if (game.heroMenuOpen) {
    const altar = game.altars.find(a => a.side==='my') || game.altars[0];
    // 关闭按钮（右上角，游戏区坐标）
    if (cx >= 1110 && cx <= 1184 && cy >= 6 && cy <= 46) {
      game.heroMenuOpen = false; render(); return;
    }
    // 子菜单打开时，子菜单处理优先（下方 altarPickMenu 分支）
    if (game.altarPickMenu) {
      // 子菜单关闭按钮
      if (cx >= 1000 && cx <= 1060 && cy >= 158 && cy <= 196) { game.altarPickMenu=null; render(); return; }
      // 点子菜单外：关闭子菜单（回到全屏）
      if (cx < 120 || cx > 1080 || cy < 150 || cy > 450) { game.altarPickMenu=null; render(); return; }
      // 兵种选项
      const heroTypes = ['melee','archer','mage','cannon'];
      const menuX=140, menuY=215, btnW=220, btnH=88, gap=14;
      for(let i=0;i<heroTypes.length;i++){
        const col=i%4, row=Math.floor(i/4);
        const bx=menuX+col*(btnW+gap), by=menuY+row*(btnH+gap);
        if(cx>=bx && cx<=bx+btnW && cy>=by && cy<=by+btnH){
          const t=heroTypes[i];
          if(unlockAltarSlot(game.altarPickMenu.altarIdx, game.altarPickMenu.slotIdx, t)){
            pushCombatLog(`🆕 解锁英雄：${UNIT_TYPES[t].name}！`);
          } else {
            pushCombatLog(`❌ 金币不足（需${summonCost(t,'my')}金）`);
          }
          game.altarPickMenu=null;
          render(); return;
        }
      }
      return; // 子菜单内其他点击不响应
    }
    // 16格交互
    const cols=4, rows=4;
    const cw=258, ch=138, gapX=12, gapY=10;
    const gx0=(CANVAS_W-cols*cw-(cols-1)*gapX)/2, gy0=66;
    for(let si=0; si<altar.slots.length; si++){
      const r=Math.floor(si/cols), c=si%cols;
      const bx=gx0+c*(cw+gapX), by=gy0+r*(ch+gapY);
      if(cx<bx || cx>bx+cw || cy<by || cy>by+ch) continue;
      const slot=altar.slots[si];
      // 选路按钮（上/中/下）优先级最高
      const laneLabels=['上','中','下'];
      for(let l=0;l<3;l++){
        const lx=bx+10+l*30, ly=by+ch-28;
        if(Math.hypot(cx-(lx+11), cy-(ly+11)) <= 13){
          if(slot.unlocked){
            slot.lane = l;
            // 同步场上英雄（用 altarRef 精确匹配）
            const aiIdx = game.altars.indexOf(altar);
            for(const u of game.units) if(u.isHero && u.altarRef && u.altarRef.altarIdx===aiIdx && u.altarRef.slotIdx===si) u.lane = l;
            render(); return;
          }
        }
      }
      // 复活按钮
      if(slot.unlocked && (slot.state==='dead'||slot.state==='reviving') && slot.state!=='reviving'
         && cx>=bx+cw-78 && cx<=bx+cw-10 && cy>=by+50 && cy<=by+76){
        if(manualRevive(game.altars.indexOf(altar), si)){
          pushCombatLog(`💚 手动复活 ${slot.heroName}！`);
        } else {
          pushCombatLog(`❌ 金币不足，无法复活（需${slot.reviveCost}金）`);
        }
        render(); return;
      }
      // 空格：招募
      if(!slot.unlocked){
        if(unlockedHeroCount('my') >= heroSlotsLimit('my')){
          pushCombatLog('🔒 英雄名额已满，需有英雄升到10级才能解锁更多名额');
          render(); return;
        }
        game.altarPickMenu = {altarIdx: game.altars.indexOf(altar), slotIdx: si};
        render(); return;
      }
      render(); return;
    }
    render(); return;
  }

  // 祭坛召唤子菜单点击（从全屏界面弹出时已在上方处理）

  // ===== 图鉴模式优先处理 =====
  if (codexOpen) {
    // 右上角关闭按钮（放大后坐标）
    if (cx >= 1100 && cx <= 1180 && cy >= 10 && cy <= 55) {
      codexOpen = false; duelMode = false; duelPick = 0; render(); return;
    }
    // 1v1按钮（放大后坐标）
    if (cx >= 950 && cx <= 1090 && cy >= 10 && cy <= 55) {
      duelMode = !duelMode; duelPick = 0; duelA = null; duelB = null; duelResult = null;
      render(); return;
    }
    if (duelAnim && duelAnim.done && cx >= 200 && cx <= 380 && cy >= 645 && cy <= 685) {
      if (duelAnim.isMulti) startDuelMulti(duelTeamA, duelTeamB, duelLv);
      else startDuel(duelA, duelB, duelLv);
      render(); return;
    }
    if (duelAnim && duelAnim.done && cx >= 460 && cx <= 640 && cy >= 645 && cy <= 685) {
      duelAnim = null; duelPick = 0; duelA = null; duelB = null; duelTeamA = []; duelTeamB = []; render(); return;
    }
    // 点击日志区域：回到底部并恢复自动滚动
    if (duelAnim && cx >= CANVAS_W*0.7 && cx <= CANVAS_W && cy >= 0 && cy <= 720) {
      duelLogAutoScroll = true;
      duelLogScroll = 0;
      render(); return;
    }
    if (duelMode) {
      // 多vs多选兵模式（duelPick=10选我方，11选敌方，12等级选择）
      if (duelPick === 10 || duelPick === 11) {
        // 完成选兵按钮（最底部右侧）
        if (cx >= 950 && cx <= 1170 && cy >= 650 && cy <= 700) {
          if (duelPick === 10 && duelTeamA.length > 0) { duelPick = 11; render(); return; }
          if (duelPick === 11 && duelTeamB.length > 0) { duelPick = 12; duelLv = 6; render(); return; }
        }
        // 清空阵容按钮（最底部）
        if (cx >= 780 && cx <= 930 && cy >= 650 && cy <= 700) {
          if (duelPick === 10) duelTeamA = [];
          else duelTeamB = [];
          render(); return;
        }
        // 点兵种加入阵容
        for (let i=0; i<16; i++) {
          const rect = getCodexButtonRect(i);
          if (cx >= rect.x && cx <= rect.x+rect.w && cy >= rect.y && cy <= rect.y+rect.h) {
            const team = duelPick === 10 ? duelTeamA : duelTeamB;
            if (team.length < MAX_DUEL_TEAM) {
              team.push(rect.type);
              render(); return;
            }
          }
        }
        return;
      }
      // 多vs多等级选择和开始
      if (duelPick === 12 && !duelAnim) {
        for (let i=1; i<=10; i++) {
          const bx = 200 + (i-1)*80;
          if (cx >= bx && cx <= bx+60 && cy >= 250 && cy <= 290) { duelLv = i; render(); return; }
        }
        if (cx >= 450 && cx <= 750 && cy >= 350 && cy <= 400) { startDuelMulti(duelTeamA, duelTeamB, duelLv); render(); return; }
        return;
      }
      // 1v1等级选择
      if (duelPick===2 && !duelAnim) {
        for (let i=1; i<=10; i++) {
          const bx = 200 + (i-1)*80;
          if (cx >= bx && cx <= bx+60 && cy >= 250 && cy <= 290) { duelLv = i; render(); return; }
        }
        if (cx >= 450 && cx <= 750 && cy >= 350 && cy <= 400) { startDuel(duelA, duelB, duelLv); render(); return; }
        return;
      }
      // 1v1选兵
      for (let i=0; i<16; i++) {
        const rect = getCodexButtonRect(i);
        if (cx >= rect.x && cx <= rect.x+rect.w && cy >= rect.y && cy <= rect.y+rect.h) {
          if (duelPick === 0) { duelA = rect.type; duelPick = 1; }
          else { duelB = rect.type; duelPick = 2; duelLv = 6; }
          render(); return;
        }
      }
      return;
    }
    // 左侧按钮（用统一函数计算位置，确保与绘制严格一致）
    for (let i=0; i<16; i++) {
      const rect = getCodexButtonRect(i);
      if (cx >= rect.x && cx <= rect.x+rect.w && cy >= rect.y && cy <= rect.y+rect.h) {
        codexSel = i; render(); return;
      }
    }
    // 其他位置不退出
    return;
  }

  if (game.gameOver) return;

  // Buff点击提示
  if (cy < 50) {
    const buffDefs = [
      {key:'fullRoster', name:'全军出击', desc:'四兵种齐全：全体攻击+15%'},
      {key:'meleeMaster', name:'近战精通', desc:'刀盾三系齐全：全体反弹10%直接伤害'},
      {key:'archerMaster', name:'弓手精通', desc:'弓手三系齐全：全体攻速+10%'},
      {key:'mageMaster', name:'法师精通', desc:'法师三系齐全：全体血量+15%'},
      {key:'siegeMaster', name:'攻城精通', desc:'工程车三系齐全：出兵间隔-2秒'},
    ];
    // 我方buff图标在左上角
    let bx = 10;
    for (const b of buffDefs) {
      if (game.myBuffs && game.myBuffs[b.key] && cx>=bx && cx<=bx+24 && cy>=2 && cy<=26) {
        alert('【我方】'+b.name+'\n'+b.desc);
        return;
      }
      if (game.myBuffs && game.myBuffs[b.key]) bx += 28;
    }
    // 敌方buff图标在右上角
    bx = 1190;
    for (const b of buffDefs) {
      if (game.enemyBuffs && game.enemyBuffs[b.key] && cx>=bx-24 && cx<=bx && cy>=2 && cy<=26) {
        alert('【敌方】'+b.name+'\n'+b.desc);
        return;
      }
      if (game.enemyBuffs && game.enemyBuffs[b.key]) bx -= 28;
    }
  }

  // 建造菜单点击
  if (game.buildMenu) {
    const m = game.buildMenu;
    if (m.hits) {
      for (const h of m.hits) {
        if (cx>=h.x && cx<=h.x+h.w && cy>=h.y && cy<=h.y+h.h) {
          if (game.gold>=h.cost) {
            game.gold -= h.cost;
            game.barracks.push({ x:m.slot.x, y:m.slot.y, lane:m.slot.lane||0, dy:m.slot.dy||0, side:'my', unitType:h.key, level:1, hp:2000, maxHp:2000, spawnTimer:1, alive:true, armorType:'fort' });
          }
          game.buildMenu = null;
          return;
        }
      }
    }
    game.buildMenu = null;
    return;
  }

  // 升级菜单点击
  if (game.upgradeMenu) {
    const m = game.upgradeMenu;
    // 先检查等级升级
    if (m.lvHit) {
      const h = m.lvHit;
      if (cx>=h.x && cx<=h.x+h.w && cy>=h.y && cy<=h.y+h.h) {
        if (game.gold>=h.cost) {
          game.gold -= h.cost;
          m.barrack.level = (m.barrack.level||1) + 1;
        }
        return; // 不关菜单，可继续操作
      }
    }
    if (m.menuHits) {
      for (const h of m.menuHits) {
        if (cx>=h.x && cx<=h.x+h.w && cy>=h.y && cy<=h.y+h.h) {
          if (game.gold>=h.cost) {
            game.gold -= h.cost;
            m.barrack.unitType = h.key;
          }
          game.upgradeMenu = null;
          return;
        }
      }
    }
    game.upgradeMenu = null; // 点别处关闭
    return;
  }

  // 兵营系统已移除，不再检测兵营槽位

  // 手动操控/交回AI 按钮
  if (game.manualBtnHit && game.selectedUnit) {
    const h=game.manualBtnHit;
    if (cx>=h.x&&cx<=h.x+h.w&&cy>=h.y&&cy<=h.y+h.h) {
      const u=game.selectedUnit;
      u._playerControlled=!u._playerControlled;
      if(!u._playerControlled) u._manualOrder=null;
      render(); return;
    }
  }
  // 转职按钮点击检测（在信息栏区域）
  if (game.selectedUnit && game.selectedUnit.isHero && game.selectedUnit.side==='my') {
    // 转职展开选项点击
    if (game.transformOpen && game.transformHits) {
      for (const h of game.transformHits) {
        if (cx>=h.x && cx<=h.x+h.w && cy>=h.y && cy<=h.y+h.h) {
          if (game.gold >= h.cost) {
            game.gold -= h.cost;
            const u = game.selectedUnit;
            // 执行转职：保留等级、经验、名字，更换类型
            const oldType = u.type;
            u.type = h.key;
            const newDef = UNIT_TYPES[h.key];
            // 重新计算属性（基于等级成长）
            const lvMult = Math.pow(1.15, (u.level||1) - 1);
            u.maxHp = Math.round(newDef.hp * lvMult);
            u.hp = u.maxHp; // 转职回满血
            u.atk = Math.round(newDef.atk * lvMult);
            // v13.00 修bug：转职射程与spawnHero一致（×SCALE+弓手成长）
            const isArch = ['archer','musketeer','ranger','crossbow'].includes(h.key);
            u.range = newDef.range * (isArch ? (1+((u.level||1)-1)*0.05) : 1.0) * SCALE;
            u.atkSpeed = newDef.atkSpeed;
            u.speed = newDef.speed;
            u.armorType = newDef.armorType;
            u.atkType = newDef.atkType;
            u.flatArmor = newDef.armor || 0;
            u.transformCount = (u.transformCount || 0) + 1;   // v14.61 链式转职计数
            if (u.altarRef) {
              const alt = game.altars[u.altarRef.altarIdx];
              if (alt && alt.slots[u.altarRef.slotIdx]) {
                alt.slots[u.altarRef.slotIdx].unitType = h.key;
                alt.slots[u.altarRef.slotIdx].transformCount = u.transformCount;
              }
            }
            // 重新应用技能
            applyUnitSkills(u);
            pushCombatLog(`⭐ ${u.name} 转职为 ${newDef.name}！`);
          }
          game.transformOpen = false;
          game.transformHits = null;
          render();
          return;
        }
      }
    }
    // 转职按钮点击
    if (game.transformBtnHit) {
      const h = game.transformBtnHit;
      if (cx>=h.x && cx<=h.x+h.w && cy>=h.y && cy<=h.y+h.h) {
        game.transformOpen = !game.transformOpen;
        game.transformUnit = game.transformOpen ? game.selectedUnit : null;
        render();
        return;
      }
    }
  }
  // 找最近防御塔/基地（点击范围×3）
  let nearTower = null, td = Infinity;
  game.towers.forEach(t => {
    if (!t.alive) return;
    const d = Math.hypot(fcX-t.x, fcY-t.y);
    if (d < td && d < 75) { td = d; nearTower = t; }
  });
  if (nearTower) {
    // 操控模式：点敌方塔→攻击指令
    const ctrl = game.selectedUnit;
    if (ctrl && ctrl._playerControlled && ctrl.hp>0 && nearTower.side!==ctrl.side) {
      ctrl._manualOrder = {type:'attack', target:nearTower};
      ctrl.currentTarget = nearTower;
      render(); return;
    }
    game.selectedTower = nearTower;
    game.selectedUnit = null;
    game.upgradeMenu = null;
    return;
  }
  // 操控模式：点空白→移动指令（不取消选中）
  const ctrlMove = game.selectedUnit;
  if (ctrlMove && ctrlMove._playerControlled && ctrlMove.hp>0) {
    ctrlMove._manualOrder = {type:'move', x:fcX, y:fcY};
    render();
    return;
  }
  game.selectedUnit = null;
  game.selectedTower = null;
  } catch(e) { console.error('点击事件异常:', e); }
});

// 视口拖拽
let isDragging = false, dragStartX = 0, dragStartY = 0, dragViewX = 0, dragViewY = 0, dragMoved = false;
canvas.addEventListener('mousedown', e => {
  try {
  if (codexOpen || game.gameOver || game.heroMenuOpen) return;
  const pos = toCanvasXY(e.clientX, e.clientY);
  let cx = pos.cx, cy = pos.cy;
  if (cy < HUD_H) return;
  cy -= HUD_H;
  // 桌面鼠标：右下技能盘按钮
  const mh = getControlledHero();
  if (mh) {
    for (const k of ['atk','ult','skill','lh','deny']) {
      const b = skillBtns[k];
      if (Math.hypot(cx-b.x, cy-b.y) <= b.r+8) {
        if (k==='ult'){ mh._forceUlt = true; }
        else if (k==='skill'){ mh.chargeCD = Math.min(mh.chargeCD||0, 0.01); }
        else if (k==='lh'){ lhPress('last'); }
        else if (k==='deny'){ lhPress('deny'); }
        else { mh._manualOrder=null; }
        return;
      }
    }
    // 左下摇杆
    if (cx >= 500 && cx < 820 && cy > 450 && cy < 600) {
      joy.active = true; joy.id = 'mouse'; joy.ox = cx; joy.oy = cy; joy.dx = 0; joy.dy = 0;
      mh._joyDir = {dx:0, dy:0}; mh._manualOrder = null;
      return;
    }
  }
  // 小地图点击/拖拽（左上角）
  const mmW = 400, mmH = 240, mmX = 8, mmY = 360;
  if (cx >= mmX && cx <= mmX+mmW && cy >= mmY && cy <= mmY+mmH) {
    mmDragging = true;
    const wx = (cx - mmX) / mmW * WORLD_W;
    const wy = (cy - mmY) / mmH * WORLD_H;
    viewX = Math.max(0, Math.min(WORLD_W - VIEW_W/zoom, wx - (VIEW_W/zoom)/2));
    viewY = Math.max(0, Math.min(WORLD_H - VIEW_H/zoom, wy - (VIEW_H/zoom)/2));
    return;
  }
  // 判断是否点击在UI区域（UI区域不触发拖拽）
  let inUI = (cx >= 10 && cx <= 240 && cy >= 615 && cy <= 690) || // 左下角按钮区（3列2行）
             (cx >= 200 && cy >= 600) || // 底部信息栏
             (!game.started && cx >= CANVAS_W/2-200 && cx <= CANVAS_W/2+200 && cy >= 280 && cy <= 380) || // 开始按钮
             (game.altarPickMenu) || // 祭坛选英雄菜单
             (game.buildMenu) || // 建造菜单
             (game.simOpen && cx >= 10 && cx <= 290 && cy >= 480 && cy <= 610) || // 模拟菜单
             (game.settingsOpen && cx >= 900 && cx <= 1180 && cy >= 380 && cy <= 610); // 设置菜单
  // 祭坛区域也排除拖拽（注意：祭坛用大战场坐标，需要加viewX/viewY转换）
  if (!inUI) {
    const fcx = cx/zoom + viewX, fcy = cy/zoom + viewY;
    for (const altar of game.altars) {
      if (altar.side === 'my' && Math.abs(fcx - altar.x) <= 130 && Math.abs(fcy - altar.y) <= 210) {
        inUI = true; break;
      }
    }
  }
  if (!inUI && cy < 600) {
    isDragging = true; dragStartX = cx; dragStartY = cy;
    dragViewX = viewX; dragViewY = viewY; dragMoved = false;
  }
  } catch(e) { console.error('mousedown异常:', e); }
});
canvas.addEventListener('mousemove', e => {
  // v14.71：记录画布绝对坐标，供 S1 面板悬停提示（drawHUD 走 canvas 坐标）
  {
    const _pos = toCanvasXY(e.clientX, e.clientY);
    game._mpx = _pos.cx; game._mpy = _pos.cy;
  }
  // 桌面摇杆拖动
  if (joy.active && joy.id==='mouse') {
    const pos = toCanvasXY(e.clientX, e.clientY);
    let cx = pos.cx, cy = pos.cy; if(cy>=HUD_H)cy-=HUD_H;
    let jdx = cx - joy.ox, jdy = cy - joy.oy;
    const d = Math.hypot(jdx, jdy);
    if (d > JOY_R) { jdx = jdx/d*JOY_R; jdy = jdy/d*JOY_R; }
    joy.dx = jdx/JOY_R; joy.dy = jdy/JOY_R;
    const h = getControlledHero();
    if (h) h._joyDir = {dx:joy.dx, dy:joy.dy};
    return;
  }
  if (mmDragging) {
    const pos = toCanvasXY(e.clientX, e.clientY);
    let cx = pos.cx, cy = pos.cy; if(cy>=HUD_H)cy-=HUD_H;
    const mmW = 400, mmH = 240, mmX = 8, mmY = 360;
    const wx = (cx - mmX) / mmW * WORLD_W;
    const wy = (cy - mmY) / mmH * WORLD_H;
    viewX = Math.max(0, Math.min(WORLD_W - VIEW_W/zoom, wx - (VIEW_W/zoom)/2));
    viewY = Math.max(0, Math.min(WORLD_H - VIEW_H/zoom, wy - (VIEW_H/zoom)/2));
    return;
  }
  if (!isDragging) return;
  const pos = toCanvasXY(e.clientX, e.clientY);
  let cx = pos.cx, cy = pos.cy; if(cy>=HUD_H)cy-=HUD_H;
  const ddx = cx - dragStartX, ddy = cy - dragStartY;
  if (Math.abs(ddx) > 3 || Math.abs(ddy) > 3) dragMoved = true;
  viewX = Math.max(0, Math.min(WORLD_W - VIEW_W/zoom, dragViewX - ddx/zoom));
  viewY = Math.max(0, Math.min(WORLD_H - VIEW_H/zoom, dragViewY - ddy/zoom));
});
canvas.addEventListener('mouseup', () => {
  if (joy.active && joy.id==='mouse') { const h=getControlledHero(); if(h) h._joyDir=null; }
  joy.active=false; joy.id=null; joy.dx=0; joy.dy=0;
  isDragging = false; mmDragging = false;
});
canvas.addEventListener('mouseleave', () => {
  if (joy.active && joy.id==='mouse') { const h=getControlledHero(); if(h) h._joyDir=null; }
  joy.active=false; joy.id=null;
  isDragging = false; mmDragging = false;
});

// Touch事件支持（手机拖拽）
function getTouchPos(e) {
  const t = e.touches[0] || e.changedTouches[0];
  const pos = toCanvasXY(t.clientX, t.clientY);
  let cx = pos.cx, cy = pos.cy;
  if (cy >= HUD_H) cy -= HUD_H;
  return { cx, cy };
}
let mmDragging = false; // 小地图滑动中
// 王者荣耀式虚拟摇杆（左下）+ 技能盘（右下）
const joy = { active:false, id:null, ox:0, oy:0, dx:0, dy:0 };
const JOY_R = 55;          // 摇杆底座半径
const joyBtn = { x:560, y:545 };  // 摇杆默认中心（未触发时显示在这里；v13.16右移避开左下小地图）
// 技能盘按钮（屏幕canvas坐标，游戏区cy）
const skillBtns = {
  atk:   { x:1095, y:615, r:46 },   // 普攻（最大，最靠右下）
  ult:   { x:995,  y:525, r:36 },   // 大招
  skill: { x:1085, y:455, r:30 },   // 小技能
  lh:    { x:1002, y:652, r:31 },   // v14.69i 补刀（正补：敌方可斩杀）
  deny:  { x:1085, y:532, r:26 },   // v14.69i 反补（己方可斩杀）
};
let skillTouchId = null;   // 技能按钮触摸点
function getControlledHero(){
  for (const u of game.units) if (u.isHero && u.side==='my' && u._playerControlled && u.hp>0) return u;
  return null;
}
canvas.addEventListener('touchstart', e => {
  try {
  if (codexOpen || game.gameOver || game.heroMenuOpen) return;
  const {cx, cy} = getTouchPos(e);
  const h = getControlledHero();
  // 1) 右下技能盘按钮（有受控英雄时才响应）
  if (h) {
    for (const k of ['atk','ult','skill','lh','deny']) {
      const b = skillBtns[k];
      if (Math.hypot(cx-b.x, cy-b.y) <= b.r+8) {
        e.preventDefault();
        skillTouchId = e.touches[0].identifier;
        if (k==='ult'){ h._forceUlt = true; pushCombatLog(`🌟${h.name} 手动大招已就绪`); }
        else if (k==='skill'){ h._forceSkill = true; }
        else if (k==='lh'){ lhPress('last'); }
        else if (k==='deny'){ lhPress('deny'); }
        else { /*普攻：自动攻击即可，强制索敌最近敌人*/ h._manualOrder=null; }
        return;
      }
    }
  }
  // 2) 左下摇杆区（有受控英雄时，触摸左下启动摇杆走位）
  if (h && cx >= 500 && cx < 820 && cy > 450 && cy < 600) {
    e.preventDefault();
    joy.active = true; joy.id = e.touches[0].identifier;
    joy.ox = cx; joy.oy = cy; joy.dx = 0; joy.dy = 0;
    h._joyDir = {dx:0, dy:0};
    h._manualOrder = null; // 摇杆接管，清掉点地指令
    return;
  }
  // 3) 小地图（左上角）触摸：启动滑动跟随
  const mmW = 400, mmH = 240, mmX = 8, mmY = 360;
  if (cx >= mmX && cx <= mmX+mmW && cy >= mmY && cy <= mmY+mmH) {
    e.preventDefault();
    mmDragging = true;
    const wx = (cx - mmX) / mmW * WORLD_W;
    const wy = (cy - mmY) / mmH * WORLD_H;
    viewX = Math.max(0, Math.min(WORLD_W - VIEW_W/zoom, wx - (VIEW_W/zoom)/2));
    viewY = Math.max(0, Math.min(WORLD_H - VIEW_H/zoom, wy - (VIEW_H/zoom)/2));
    return;
  }
  // 判断是否点击在UI区域
  let inUI = (cx >= 10 && cx <= 240 && cy >= 615 && cy <= 690) || // 左下角按钮
             (cx >= 200 && cy >= 600) || // 底部信息栏
             (!game.started && cx >= CANVAS_W/2-200 && cx <= CANVAS_W/2+200 && cy >= 280 && cy <= 380) || // 开始按钮
             (game.altarPickMenu) || (game.buildMenu) ||
             (game.simOpen && cx >= 10 && cx <= 290 && cy >= 480 && cy <= 610) || // 模拟菜单
             (game.settingsOpen && cx >= 900 && cx <= 1180 && cy >= 380 && cy <= 610); // 设置菜单
  if (!inUI) {
    const fcx = cx/zoom + viewX, fcy = cy/zoom + viewY;
    for (const altar of game.altars) {
      if (altar.side === 'my' && Math.abs(fcx - altar.x) <= 130 && Math.abs(fcy - altar.y) <= 210) {
        inUI = true; break;
      }
    }
  }
  if (!inUI && cy < 600) {
    e.preventDefault(); // 只有拖拽区域才preventDefault
    isDragging = true; dragStartX = cx; dragStartY = cy;
    dragViewX = viewX; dragViewY = viewY; dragMoved = false;
  }
  } catch(e) { console.error('touchstart异常:', e); }
}, {passive: false});
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  const {cx, cy} = getTouchPos(e);
  // 摇杆拖动：更新方向向量
  if (joy.active) {
    let dx = cx - joy.ox, dy = cy - joy.oy;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) { dx = dx/d*JOY_R; dy = dy/d*JOY_R; }
    joy.dx = dx / JOY_R;
    joy.dy = dy / JOY_R;
    const h = getControlledHero();
    if (h) h._joyDir = {dx: joy.dx, dy: joy.dy};
    return;
  }
  // 小地图滑动跟随（左上角）
  if (mmDragging) {
    const mmW = 400, mmH = 240, mmX = 8, mmY = 360;
    const wx = (cx - mmX) / mmW * WORLD_W;
    const wy = (cy - mmY) / mmH * WORLD_H;
    viewX = Math.max(0, Math.min(WORLD_W - VIEW_W/zoom, wx - (VIEW_W/zoom)/2));
    viewY = Math.max(0, Math.min(WORLD_H - VIEW_H/zoom, wy - (VIEW_H/zoom)/2));
    return;
  }
  if (!isDragging) return;
  const ddx = cx - dragStartX, ddy = cy - dragStartY;
  if (Math.abs(ddx) > 3 || Math.abs(ddy) > 3) dragMoved = true;
  viewX = Math.max(0, Math.min(WORLD_W - VIEW_W/zoom, dragViewX - ddx/zoom));
  viewY = Math.max(0, Math.min(WORLD_H - VIEW_H/zoom, dragViewY - ddy/zoom));
}, {passive: false});
canvas.addEventListener('touchend', e => {
  // 摇杆松开
  if (joy.active) {
    const h = getControlledHero();
    if (h) h._joyDir = null;
  }
  joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0;
  skillTouchId = null;
  isDragging = false;
  mmDragging = false;
}, {passive: false});

// 按钮
document.getElementById('speed-btn').addEventListener('click', () => {
  game.speed = game.speed===1?2:game.speed===2?3:1;
  document.getElementById('speed-btn').textContent = game.speed+'x';
});

