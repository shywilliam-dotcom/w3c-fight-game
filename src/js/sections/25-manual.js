// ===== 玩家手动操控：执行移动/攻击指令，跳过AI =====
function playerControlUpdate(u, dt, moveSpeed, atkSpd) {
  const def = UNIT_TYPES[u.type] || { color:'#fff' };
  u.atkTimer -= dt;
  if (u.animState==='attack'||u.animState==='cast') {
    u._animT=(u._animT||0)+dt;
    if (u._animT>0.25){ u.animState='walk'; u._animT=0; }
  }
  // 攻击指令目标校验（死亡/塔被拆则清除）
  if (u._manualOrder && u._manualOrder.type==='attack') {
    const t = u._manualOrder.target;
    if (!t || (t.hp!==undefined && t.hp<=0) || (t.alive===false)) u._manualOrder=null;
  }
  // 确定攻击目标：攻击指令 > 摇杆移动中自动索敌 > 射程内最近敌人（A地面效果）
  let tgt = null;
  if (u._manualOrder && u._manualOrder.type==='attack') tgt = u._manualOrder.target;
  // v14.69i 补刀/反补瞬时指令：有效则覆盖自动索敌（一次攻击后由 lhConsume 消费）
  if (u._lhOrder) {
    const lt = u._lhOrder.target;
    const ltOk = lt && lt.hp > 0 && (lt.alive !== false)
      && Math.hypot(lt.x - u.x, lt.y - u.y) <= u.range + LH.reach
      && (u._lhOrder.kind === 'deny' ? (lt.side === u.side) : (lt.side !== u.side));
    if (!ltOk) u._lhOrder = null; else tgt = lt;
  }
  if (!tgt) {
    let bd=Infinity;
    game.units.forEach(o => {
      if (o.side===u.side||o.hp<=0||stF0(o,'iceBlock')>0) return;
      const d=Math.hypot(o.x-u.x,o.y-u.y);
      if (d<=u.range && d<bd){bd=d;tgt=o;}
    });
    if (!tgt) game.towers.forEach(t => {
      if (t.side===u.side||!t.alive) return;
      const d=Math.hypot(t.x-u.x,t.y-u.y);
      if (d<=u.range+20 && d<bd){bd=d;tgt=t;}
    });
  }
  const tgtRange = tgt ? u.range+(tgt.type===undefined?20:0) : 0;
  const tgtDist = tgt ? Math.hypot(tgt.x-u.x,tgt.y-u.y) : Infinity;
  // 摇杆方向移动（王者荣耀左下摇杆）：优先级最高，朝摇杆方向走位并自动攻击
  if (u._joyDir && (u._joyDir.dx||u._joyDir.dy)) {
    const jd = u._joyDir;
    const spd = moveSpeed * (0.55 + 0.45*Math.hypot(jd.dx,jd.dy));
    mvAdd(u, jd.dx * spd * dt, jd.dy * spd * dt);
    u.dir = jd.dx>=0.05?1 : jd.dx<=-0.05?-1 : u.dir;
    clampUnitPos(u);
    // 移动中自动攻击射程内敌人（但不主动追击，保持走位）
    if (tgt && tgtDist<=tgtRange && u.atkTimer<=0 && (u.whirlwindActive||0)<=0 && (u.arrowRainWaves||0)<=0) {
      doAttack(u,tgt,def); lhConsume(u,tgt);
      u.atkTimer=1/atkSpd;
      u.animState=u.atkType==='magic'?'cast':'attack';
    } else {
      u.animState = (Math.abs(jd.dx)>0.1||Math.abs(jd.dy)>0.1) ? 'walk' : 'idle';
    }
    return;
  }
  if (tgt && tgtDist<=tgtRange) {
    // 在射程内：攻击
    if (tgt!==u.currentTarget){u.currentTarget=tgt;u.targetSwitchTimer=0.5;}
    if (u.targetSwitchTimer<=0 && u.atkTimer<=0 && (u.whirlwindActive||0)<=0 && (u.arrowRainWaves||0)<=0) {
      doAttack(u,tgt,def); lhConsume(u,tgt);
      u.atkTimer=1/atkSpd;
      u.animState=u.atkType==='magic'?'cast':'attack';
    }
  } else if (tgt) {
    // 攻击指令：朝目标追击
    const dx=tgt.x-u.x, dy=tgt.y-u.y, d=Math.hypot(dx,dy)||1;
    mvAdd(u,(dx/d)*moveSpeed*dt,(dy/d)*moveSpeed*dt*0.8);
    u.dir = dirSignX(u, dx); u.animState='walk';
  } else if (u._manualOrder && u._manualOrder.type==='move') {
    // 移动指令
    const dx=u._manualOrder.x-u.x, dy=u._manualOrder.y-u.y, d=Math.hypot(dx,dy);
    if (d>12) {
      mvAdd(u,(dx/d)*Math.min(moveSpeed*dt,d),(dy/d)*Math.min(moveSpeed*dt,d)*0.9);
      u.dir=dirSignX(u, dx); u.animState='walk';
    } else { u._manualOrder=null; u.animState='idle'; }
  } else {
    u.animState='idle'; // 无指令原地待命
  }
  clampUnitPos(u);
}

// 简单推进（小兵 & 未受控的我方英雄）：沿路线前进、遇最近敌人就打
// R2：从v12.10移植的我方英雄半自动行为（仅用于"非AI控制"的我方闲置英雄）。
// 玩家手动指令/选中/HOLD优先：若玩家已给手动指令则不覆盖。返回true=已自行处理移动攻击，跳过simpleCombatMove。
function legacyMyHeroAuto(u, dt, moveSpeed, atkSpd) {
  // 1. 低血量后撤：血量<30%且附近≥2敌人时后撤2秒
  if (u.hp < u.maxHp * 0.3) {
    const nearbyEnemies = game.units.filter(o => o.side!==u.side && o.hp>0 && Math.hypot(o.x-u.x,o.y-u.y) < u.range*2);
    if (nearbyEnemies.length >= 2) u._retreatTimer = 2;
  }
  if (u._retreatTimer > 0) {
    u._retreatTimer -= dt;
    if (typeof mvAdd === 'function' && !d3Off('pos')) mvAdd(u, -moveSpeed * u.dir * dt * 0.8, 0);   // 向后撤（posQueue 帧末提交）
    else { u.x -= moveSpeed * u.dir * dt * 0.8; clampUnitPos(u); }
    u.dir = u.side==='my'?1:-1;
    u.animState = 'walk';
    return true;
  }
  // 2. 野蛮人优先找<15%血目标斩杀
  if (u.type === 'barbarian' && u.execute) {
    let lowTarget=null, lowHp=Infinity;
    game.units.forEach(o => {
      if (o.side===u.side||o.hp<=0) return;
      const d = Math.hypot(o.x-u.x, o.y-u.y);
      if (d <= u.range*3 && o.hp < o.maxHp*0.15 && o.hp < lowHp) { lowHp=o.hp; lowTarget=o; }
    });
    if (lowTarget) {
      const dx = lowTarget.x - u.x;
      if (Math.abs(dx) > u.range) {
        mvAdd(u, moveSpeed * dirSignX(u, dx) * dt, 0);
        const laneCenter = getRoadY(u.lane, u.x);
        const dy = laneCenter - u.y;
        if (Math.abs(dy) > 5) mvAdd(u, 0, Math.sign(dy) * moveSpeed * dt * 0.3);
      }
      u._barbarianChasing = true;
      clampUnitPos(u);
      u.animState = 'walk';
      return true;
    }
    u._barbarianChasing = false;
  }
  // 3. _waitForTeam / _holdPosition 计算（供下方推塔/推进参考）
  const nearbyAllies = game.units.filter(o => o.isHero && o.side===u.side && o.hp>0 && Math.hypot(o.x-u.x,o.y-u.y) < 400*GEO);
  u._waitForTeam = nearbyAllies.length < 2;
  const nearbyMinions = game.units.filter(o => o.type==='minion' && o.side===u.side && o.hp>0 && Math.hypot(o.x-u.x,o.y-u.y) < 500*GEO);
  const enemyInRange = game.units.some(o => o.side!==u.side && o.hp>0 && Math.hypot(o.x-u.x,o.y-u.y) < u.range*2);
  u._holdPosition = (nearbyMinions.length < 3 && !enemyInRange);
  return false; // 其余目标选择/追击/推进交给 simpleCombatMove（v12原版主流程）
}

// v14.47 决斗面板专用：不依赖 AI 寻敌，直接朝对手走、进射程就打
// （旧面板单位是 minion 逻辑，两边各自沿路"行军"永远不会交手，只有火箭炮的全屏被动能输出）
function duelTick(u, dt, moveSpeed, atkSpd, game) {
  u.atkTimer = (u.atkTimer || 0) - dt;
  let foe = null, fd = Infinity;
  for (const o of game.units) {
    if (o.side === u.side || o.hp <= 0) continue;
    const d = Math.hypot(o.x - u.x, o.y - u.y);
    if (d < fd) { fd = d; foe = o; }
  }
  if (!foe) return;
  const inRange = u.range + (u.size || 10) + (foe.size || 10);
  // v14.50 远程风筝：近战兵贴到自身射程45%以内就边退边打（攻速减半）
  const canKite = !!(UNIT_TYPES[u.type] && UNIT_TYPES[u.type].range >= 100 && u.atkType !== 'siege');
  const kiting = canKite && foe.atkType === 'melee' && fd < u.range * KITE_TRIGGER;
  if (kiting) {
    const kdx = (u.x - foe.x) / (fd || 1), kdy = (u.y - foe.y) / (fd || 1);
    const kSpeed = moveSpeed * 0.85;
    mvAdd(u, kdx * kSpeed * dt, kdy * kSpeed * dt);
    u.animState = 'walk';
  }
  if (fd <= inRange) {
    if (u.atkTimer <= 0 && (u.st.stun || 0) <= 0 && (u.st.polymorphed || 0) <= 0) {
      doAttack(u, foe, UNIT_TYPES[u.type] || {});
      u.atkTimer = 1 / Math.max(0.05, atkSpd) * (kiting ? KITE_ATK_MULT : 1);
      u.animState = u.atkType === 'magic' ? 'cast' : 'attack';
    }
  } else {
    const dx = (foe.x - u.x) / fd, dy = (foe.y - u.y) / fd;
    mvAdd(u, dx * moveSpeed * dt, dy * moveSpeed * dt);
    u.animState = 'walk';
  }
}
function simpleCombatMove(u, dt, moveSpeed, atkSpd) {
  const def = UNIT_TYPES[u.type] || { color:'#fff' };
  const baseX = u.side==='my'?MY_BASE_X:EN_BASE_X;
  const nearBase = Math.abs(u.x-baseX) < 700*GEO;
  let bestT=null, bestD=Infinity;
  // R2：英雄补刀——优先找血量<35%的同路敌方小兵（最后一击）
  if (u.isHero) {
    let lastHitHp = Infinity;
    game.units.forEach(o => {
      if (o.side===u.side||o.hp<=0||stF0(o,'iceBlock')>0) return;
      if (!nearBase && o.lane!==u.lane) return;
      const d = Math.hypot(o.x-u.x, o.y-u.y);
      if (d<=u.range && hpDec(o) < o.maxHp*0.35 && (betterByHp(o, bestT) || !bestT) && cmpEps(hpDec(o), lastHitHp, HP_EPS) <= 0) { lastHitHp=hpDec(o); bestT=o; bestD=0; }
    });
  }
  // v13.15 小兵/普通单位索敌：进入敌方防御塔射程即锁定打塔（有塔打塔，不白冲塔送死）
  if (!u.isHero && !bestT) {
    let nearT = null, nTd = Infinity;
    game.towers.forEach(t => {
      if (t.side===u.side||!t.alive) return;
      const d = Math.hypot(t.x-u.x, t.y-u.y);
      const eff = d - (t.range||0);
      if (betterByDist(eff, t, nTd, nearT)) { nTd = eff; nearT = t; }
    });
    if (nearT && nTd <= u.range + 30) { bestT = nearT; bestD = 0; }
  }
  // v14.1 平衡：小兵补刀——射程内有残血目标(<35%)时优先打它（澄海/LOL 式补刀，双方对称）
  if (!u.isHero && !bestT) {
    let lhHp = Infinity;
    game.units.forEach(o => {
      if (o.side===u.side || o.hp<=0 || stF0(o,'iceBlock')>0) return;
      const d = Math.hypot(o.x-u.x, o.y-u.y);
      if (d<=u.range && hpDec(o) < o.maxHp*0.35 && (betterByHp(o, bestT) || !bestT) && cmpEps(hpDec(o), lhHp, HP_EPS) <= 0) { lhHp=hpDec(o); bestT=o; bestD=0; }
    });
  }
  if (!bestT) {
    game.units.forEach(o => {
      if (o.side===u.side||o.hp<=0||stF0(o,'iceBlock')>0) return;
      if (!nearBase && o.lane!==u.lane) return;
      const d = Math.hypot(o.x-u.x, o.y-u.y);
      if (d<=u.range && betterByDist(d, o, bestD, bestT)) { bestD=d; bestT=o; }
    });
  }
  // R2：没找到移动单位再搜塔，但单个英雄（_waitForTeam）不主动冲塔
  if (!bestT && !(u.isHero && u._waitForTeam)) {
    game.towers.forEach(t => {
      if (t.side===u.side||!t.alive) return;
      const d = Math.hypot(t.x-u.x, t.y-u.y);
      if (d<=u.range+20 && betterByDist(d, t, bestD, bestT)) { bestD=d; bestT=t; }
    });
  }
  // v14.65r 探针（只读）：162.3 分叉定性——小兵低血索敌是否因实时 hp 选错目标
  if (game._mvTrace && !u.isHero && game.time > 162.1 && game.time < 162.5) {
    const cand = [];
    game.units.forEach(o => {
      if (o.side === u.side || !(o.hp > 0)) return;
      const d = Math.hypot(o.x - u.x, o.y - u.y);
      if (d <= u.range) cand.push('r' + (o._ref || -1) + '/' + (o.type || '?') + ':hp' + Math.round(o.hp) + '/hp0' + Math.round(o._hp0F === undefined ? o.hp : o._hp0F) + '/mx' + Math.round(o.maxHp) + '/d' + Math.round(d));
    });
    console.error('SCM', +game.time.toFixed(1), u.side + '#' + u.type + '/L' + u.lane, 'r' + (u._ref || -1),
      'best=' + (bestT ? 'r' + (bestT._ref || -1) + '/' + (bestT.type || bestT.kind || 'T') : 'null'),
      'rng=' + u.range, 'cand=[' + cand.join(' | ') + ']');
  }
  u.atkTimer -= dt;
  if (u.animState==='attack'||u.animState==='cast') { u._animT=(u._animT||0)+dt; if(u._animT>0.25){u.animState='walk';u._animT=0;} }
  if (bestT && bestT!==u.currentTarget){ u.currentTarget=bestT; u.targetSwitchTimer=0.5; }
  if (!bestT) u.currentTarget=null;
  if (bestT && bestD<=u.range+(bestT.type===undefined?20:0)) {
    // v14.50 远程风筝：近战兵贴到自身射程45%以内 → 边退边打（攻速减半；moveSpeed 已含减速debuff）
    const kiteDef = UNIT_TYPES[u.type];
    if (kiteDef && kiteDef.range >= 100 && u.atkType !== 'siege'
        && UNIT_TYPES[bestT.type] && bestT.atkType === 'melee'
        && Math.hypot(bestT.x-u.x, bestT.y-u.y) < u.range*KITE_TRIGGER) {
      const kd = Math.hypot(bestT.x-u.x, bestT.y-u.y) || 1;
      mvAdd(u, ((u.x-bestT.x)/kd) * moveSpeed*0.85 * dt, ((u.y-bestT.y)/kd) * moveSpeed*0.85 * dt);
      const lcK = getRoadY(u.lane, u.x);
      if (Math.abs(lcK-u.y) > 3) mvAdd(u, 0, Math.sign(lcK-u.y)*moveSpeed*dt*0.2);
      u.animState='walk';
      if (u.atkTimer<=0 && u.targetSwitchTimer<=0) {
        doAttack(u,bestT,def);
        u.atkTimer = KITE_ATK_MULT/Math.max(0.05,atkSpd);
        u.animState = u.atkType==='magic'?'cast':'attack';
      }
      return;
    }
    if (!u.firstAttackDone){ u.firstAttackDone=true; u.atkTimer=Math.min(u.atkTimer,0.3); }
    if (u.targetSwitchTimer<=0 && u.atkTimer<=0 && (u.whirlwindActive||0)<=0 && (u.arrowRainWaves||0)<=0) {
      if (u.burnStack && bestT.st) {
        bestT.st.burnStacks=(bestT.st.burnStacks||0)+1;
        bestT.st.burnDps=Math.max(bestT.st.burnDps||0, 5*bestT.st.burnStacks);
        bestT.st.burn=3;
      }
      doAttack(u,bestT,def);
      u.atkTimer=1/atkSpd;
      u.animState = u.atkType==='magic'?'cast':'attack';
    }
  } else {
    let chaseT=null, chaseD=Infinity;
    // R2：英雄补刀走位——优先朝<35%血同路敌兵移动
    if (u.isHero) {
      let lhT=null, lhHp=Infinity;
      game.units.forEach(o => {
        if (o.side===u.side||o.hp<=0||stF0(o,'iceBlock')>0) return;
        if (!nearBase && o.lane!==u.lane) return;
        const d = Math.hypot(o.x-u.x, o.y-u.y);
        if (d < u.range*4+60 && hpDec(o) < o.maxHp*0.35 && cmpEps(hpDec(o), lhHp, HP_EPS) < 0) { lhHp=hpDec(o); lhT=o; }
      });
      if (lhT) { chaseT=lhT; chaseD=Math.hypot(lhT.x-u.x,lhT.y-u.y); }
    }
    if (!chaseT) {
      game.units.forEach(o => {
        if (o.side===u.side||o.hp<=0||stF0(o,'iceBlock')>0) return;
        if (!nearBase && o.lane!==u.lane) return;
        const d = Math.hypot(o.x-u.x, o.y-u.y);
        if (d<chaseD && d<u.range*4+60){ chaseD=d; chaseT=o; }
      });
    }
    if (chaseT && chaseD>u.range) {
      if (game && globalThis.__MVP && u.type === 'skeleton' && game.time > 236.55 && game.time < 236.75) {
        console.error('MVPCH', +game.time.toFixed(2), u.side, 'x=' + u.x.toFixed(1), 'y=' + u.y.toFixed(1), 'dir=' + u.dir,
          'chase=' + (chaseT.type || 'T') + '@' + chaseT.x.toFixed(1) + ',' + chaseT.y.toFixed(1) + '/hp' + Math.round(chaseT.hp),
          'chaseD=' + chaseD.toFixed(1), 'best=' + (bestT ? (bestT.type || 'T') : 'null'));
      }
      // R2塔威胁保护：追击方向有敌方塔时，仅残血目标才追且不进塔射程
      const enemySide = u.side==='my'?'enemy':'my';
      const dx = chaseT.x-u.x;
      const isLowHpTgt = chaseT.hp < chaseT.maxHp*0.10;
      let towerThreat=null;
      game.towers.forEach(t => {
        if (t.side!==enemySide || !t.alive || t.isBase) return;
        const dT = Math.hypot(t.x-u.x, t.y-u.y);
        if ((t.x-u.x)*dx>0 && dT < t.range+50) { if(!towerThreat||dT<towerThreat.d) towerThreat={t,d:dT}; }
      });
      if (towerThreat && !isLowHpTgt) {
        if (u.range <= 40) {
          // 近战英雄：可以追着小兵走到塔射程边缘，但不深入塔射程
          if (towerThreat.d > towerThreat.t.range - 80) {
            mvAdd(u, moveSpeed*dirSignX(u, dx)*dt, 0);
            u.animState='walk';
          } else {
            u.animState='idle'; // 已在塔射程边缘，停住打塔前的敌人
          }
        } else {
          u.animState='idle'; // 远程：不追，原地待命
        }
      } else if (towerThreat && isLowHpTgt) {
        if (towerThreat.d > towerThreat.t.range-30) {
          if (nearBase) { const dy=chaseT.y-u.y,dist=Math.hypot(dx,dy); mvAdd(u, moveSpeed*(dx/dist)*dt, moveSpeed*(dy/dist)*dt*0.7); }
          else mvAdd(u, moveSpeed*dirSignX(u, dx)*dt, 0);
          u.animState='walk';
        } else { mvAdd(u, -moveSpeed*u.dir*dt*1.5, 0); u.animState='walk'; } // 进塔射程立刻撤
      } else {
        if (nearBase) {
          const dy=chaseT.y-u.y, dist=Math.hypot(dx,dy);
          mvAdd(u, moveSpeed*(dx/dist)*dt, moveSpeed*(dy/dist)*dt*0.7);
        } else {
          mvAdd(u, moveSpeed*dirSignX(u, dx)*dt, 0);
          const lc=getRoadY(u.lane,u.x); const dyC=lc-u.y;
          if (Math.abs(dyC)>3) mvAdd(u, 0, Math.sign(dyC)*moveSpeed*dt*0.25);
        }
        u.animState='walk';
      }
    } else if (chaseT && chaseD<=u.range) {
      u.animState='idle';
      const lc=getRoadY(u.lane,u.x); const dyC=lc-u.y;
      if (Math.abs(dyC)>3) mvAdd(u, 0, Math.sign(dyC)*moveSpeed*dt*0.15);
    } else {
      // R2：兵线不足时_holdPosition原地等待，不冒进；否则推进
      if (u.isHero && u._holdPosition) { u.animState='idle'; }
      else if (!u.isHero) {
        // 小兵：前方同路有敌方塔时，朝塔走、到射程内打塔，不盲冲过塔
        const eSide = u.side==='my'?'enemy':'my';
        // v14.67k-4 镜像不变量：推进方向必须由 side 推出，不能用 u.dir
        // （u.dir 是"朝向"，召唤物从宿主继承后可能与我方推进方向相反：
        //   AB 的敌方 dir=-1 与 BA 的我方 dir=-1 同号 ⇒ 侧向不镜像，实测单帧反向 6px）
        const fwd = u.side==='my' ? 1 : -1;
        let nearTower=null, td=Infinity;
        game.towers.forEach(t => {
          if (t.side!==eSide || !t.alive || t.isBase) return;
          const dY = Math.abs(t.y-u.y);
          const dX = (t.x-u.x)*fwd; // 前方为正
          if (dY < 120 && dX > 0 && dX < 500 && dX < td) { td=dX; nearTower=t; }
        });
        if (nearTower) {
          const dToTower = Math.hypot(nearTower.x-u.x, nearTower.y-u.y);
          if (dToTower > u.range+20) {
            mvAdd(u, moveSpeed*fwd*dt, 0);
            u.dir = fwd;
            u.animState='walk';
          } else {
            u.currentTarget = nearTower; // 到射程内，锁塔打
            u.animState='idle';
          }
        } else {
          mvAdd(u, moveSpeed*fwd*dt, 0);
          u.dir = fwd;
          u.animState='walk';
        }
      } else {
        const fwdH = u.side==='my' ? 1 : -1;
        mvAdd(u, moveSpeed*fwdH*dt, 0);
        u.dir = fwdH;
        u.animState='walk';
      }
    }
  }
  clampUnitPos(u);
}

// —— 宏观AI辅助 ——
function findEmptySlot(altars) {
  for (const altar of altars) for (let i=0;i<altar.slots.length;i++)
    if (!altar.slots[i].unlocked) return {altar, idx:i, slot:altar.slots[i]};
  return null;
}
function cheapestReviveCost(altars) {
  let c = Infinity;
  altars.forEach(a=>a.slots.forEach(s=>{ if(s.state==='dead'&&s.reviveCost<c) c=s.reviveCost; }));
  return c===Infinity ? 999 : c;
}
function aiPickBasicType(aliveTypes, side, lane) {
  // v14.64 无先验：手调 bal 表 / 克制分全部下线，只按自对弈拟合出的权重做 softmax 抽样
  // （克制关系仍然存在于伤害公式里，只是不再作为"选型先验"喂给 AI）
  if (!aliveTypes || aliveTypes.length === 0)
    return ['melee','archer','mage','cannon'][Math.floor(aiRnd(side, 'aiFallback')*4)];
  const opts = ['melee','archer','mage','cannon'].map(k=>({key:k}));
  const pick = aiWeightedPick(opts, side, 'type');
  return pick ? pick.key : 'melee';
}
function aiPickRevive(altars) {
  let best=null, bestS=-1;
  altars.forEach((altar)=>altar.slots.forEach((slot,si)=>{
    if (slot.state!=='dead'||slot.reviveTimer>0) return;
    let s = (slot.heroLevel||1)*10;
    if (slot.unitType && !['melee','archer','mage','cannon'].includes(slot.unitType)) s+=20;
    const laneEnemy = game.units.some(o=>o.side!==altar.side && o.hp>0 && o.lane===altar.lane);
    if (laneEnemy) s+=15;
    if (s>bestS){ bestS=s; best={altar,idx:si,slot}; }
  }));
  return best;
}
function COPPER_CLAMP(v){ return Math.max(0, Math.min(2, v||0)); }
function aiPickTransform(altars, side) {
  // v14.64 无先验：基底选择、同型重复惩罚、缺坦/+攻城/野蛮人保底、克制加权 —— 全部下线
  // 现在只有一条规则：把每个"合法转职选项(unit,key)"摊平，按 AI_LEARNED 权重 softmax 抽样 + 15% ε 探索
  const pairs = [];
  altars.forEach((altar)=>altar.slots.forEach((slot,si)=>{
    if (slot.state!=='alive'||(slot.heroLevel||1)<AI_PARAMS.transformMinLevel) return;
    const unit = game.units.find(u => u.isHero && u.hp>0 && u.altarRef
      && u.altarRef.altarIdx===game.altars.indexOf(altar) && u.altarRef.slotIdx===si);
    if (!unit) return;
    const optsT = transformOptionsFor(unit, AI_PARAMS.transformMinLevel);
    if (!optsT || !optsT.length) return;
    // optsT 的元素是 {key,name} 对象，不是字符串：v14.64 首版直接把对象当 key，导致 aiDoTransform 静默失败（扣钱不升兵）
    for (const o of optsT) pairs.push({unit, key:o.key, base:transformRouteOf(unit.type)});
  }));
  if (!pairs.length) return null;
  const pick = aiWeightedPick(pairs, side, 'transform');
  if (!pick) return null;
  return {unit:pick.unit, key:pick.key, countered:false};
}
function aiDoTransform(u, key) {
  const newDef = UNIT_TYPES[key]; if (!newDef) return;
  u.type = key;
  u.transformCount = (u.transformCount || 0) + 1;
  const lvMult = Math.pow(1.15, (u.level||1)-1);
  u.maxHp = Math.round(newDef.hp*lvMult); u.hp = u.maxHp;
  u.atk = Math.round(newDef.atk*lvMult);
  // v13.00 修bug：转职射程需与spawnHero一致乘SCALE+弓手射程成长（原裸赋值导致转职远程射程缩小3倍）
  const isArcherT = ['archer','musketeer','ranger','crossbow'].includes(key);
  const rangeMulT = isArcherT ? (1+((u.level||1)-1)*0.05) : 1.0;
  u.range = newDef.range * rangeMulT * SCALE; // applyUnitSkills随后处理longRange等
  u.atkSpeed = newDef.atkSpeed; u.speed = newDef.speed;
  u.armorType = newDef.armorType; u.atkType = newDef.atkType; u.flatArmor = newDef.armor||0;
  if (u.altarRef) {
    const altar = game.altars[u.altarRef.altarIdx];
    if (altar && altar.slots[u.altarRef.slotIdx]) {
      altar.slots[u.altarRef.slotIdx].unitType = key;
      altar.slots[u.altarRef.slotIdx].transformCount = u.transformCount;
    }
  }
  applyUnitSkills(u);
  bondBindAndApply(u);   // v14.69i 转职改了 atk/range/atkSpeed ⇒ 基底必须跟着换，否则下一帧帧初会把新属性覆盖回旧基底
  pushCombatLog(`⭐ AI ${u.name} 转职为 ${newDef.name}！`, u.side);
}

