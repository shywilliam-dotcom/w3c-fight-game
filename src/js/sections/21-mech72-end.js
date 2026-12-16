// ======================= /v14.72 接口层 =======================

// 即死/斩杀：收集阶段走汇总（等价于"打掉剩余全部血量"），否则即时置零
function simLethal(att, tgt) {
  if (game && game._simRes && game._simCollect) { simHurt(tgt, Math.max(1, tgt.hp), att); return; }
  tgt.hp = 0;
  if (att) barbarianRampage(att);
}
function doAttack(att, tgt, def) {
  // v14.36 顺序无关结算：帧内所有攻击先入队，帧末按"与阵营/数组位置无关"的确定性序统一结算
  // 目的：消除"谁排在 game.units 前面谁先出手"的先手特权（实测先手方胜率 0.917、后手方 0.2）
  if (game && game._dmgBatch && !att._batchResolving) {
    game._dmgBatch.push({ att, tgt, def,
      order: ((att.x * 31 + att.y * 17 + (att.level || 1) * 7) | 0) % 997 });
    if (game._mvTrace && game.time > 175.4 && game.time < 176.1) {
      const q = { my: 0, enemy: 0 }; game._dmgBatch.forEach(e => { if (e.att && e.att.side) q[e.att.side]++; });
      console.error('ATKQ', +game.time.toFixed(1), att.side, 'att=' + (att.type || att.kind || '?') + '#' + (att.lane === undefined ? -1 : att.lane),
        'def=' + (tgt.type || tgt.kind || '?') + '#' + (tgt.lane === undefined ? -1 : tgt.lane),
        'atkTimer=' + (+(att.atkTimer || 0).toFixed(3)), 'atkSpeed=' + (+(att.atkSpeed || 0).toFixed(2)),
        'stun=' + (+((att.st && att.st.stun) || 0).toFixed(2)), 'spdBuff=' + (+(att.atkSpdBuff || 1).toFixed(2)),
        'qMy=' + q.my, 'qEn=' + q.enemy, 'hp=' + Math.round(att.hp));
    }
    return;
  }
  // v14.14：目标已死则这次攻击无效（此前没有校验，单位会对着尸体挥刀，白丢一次攻击）
  if (!tgt) return;
  // v14.42 野怪没有 UNIT_TYPES 条目 → 兜底一份 def，避免 def.color 空指针
  if (!def || !UNIT_TYPES[att.type]) {
    def = def || { color: (att.kind==='red' ? '#C0392B' : '#2471A3'), range: att.range || 78, name: att.name || '野怪' };
  }
  if (tgt.hp !== undefined && tgt.hp <= 0) { if (att.side) aiStat(att.side, 'corpseHit'); return; }
  if (tgt.alive === false) { if (att.side) aiStat(att.side, 'corpseHit'); return; }
  currentLogSide = att.side || 'neutral';
  if(DEBUG && att._atkLogThrottle===undefined) att._atkLogThrottle=0;
  if(DEBUG){ att._atkLogThrottle++; if(att._atkLogThrottle%20===0) dlog('attack', (att.name||att.type)+' -> '+(tgt.name||tgt.type||'tower'), {side:att.side}); }
  // 奥战法：目标在近战范围(<30)时，交替使用魔法攻击和普通攻击
  if (att.type === 'arcane' && tgt.type !== undefined) {
    const dist = Math.hypot(att.x - tgt.x, att.y - tgt.y);
    // v14.49 阈值与近战同基准（旧值 30 比近战射程 56 还近，等于永不触发）
    const meleeContact = 15 * (1 + ((att.level||1)-1)*0.05) * SCALE + (att.size||10) + (tgt.size||10);
    // 目标本身就是近战兵、且已贴到它自己的近战射程内 → 进入"法杖交替"模式
    const meleeOnTop = (tgt.atkType === 'melee')
      ? Math.max(meleeContact, (tgt.range || meleeContact) + (att.size||10) + (tgt.size||10))
      : meleeContact;
    if (dist <= meleeOnTop) {
      att._arcaneAlt = !att._arcaneAlt;
      if (att._arcaneAlt) {
        att.atkType = 'magic';
      } else {
        att.atkType = 'normal';
      }
    } else {
      att.atkType = 'magic'; // 远程时默认魔法攻击
    }
  }
  let dmg = att.atk;
  // 羁绊：四基础兵种齐全 → 全体攻击+15%
  if ((att.side==='my' ? (game.myBuffs||{}) : (game.enemyBuffs||{})).fullRoster) dmg *= 1.15;
  // 死亡光环：悲壮 → 攻击+30%
  if (att.atkBuff && att.atkBuffT>0) dmg *= (1 + att.atkBuff);
  if (att.crit && simRnd(att,tgt,'crit')<att.crit) {
    dmg*=2;
    att._isCrit = true;
  } else { att._isCrit = false; }
  // v14.72 M2 法术 3 件套首击必暴击：倍率读帧初 _v72FsUsed0F（不读实时），
  // 打标放在"已确定出手"的这一点（此刻 doAttack 已进入伤害分支，不存在前摇/丢目标导致的空打）。
  if (typeof v72FirstStrikeMul === 'function') {
    const _fsMul = v72FirstStrikeMul(att);
    if (_fsMul !== 1) { dmg *= _fsMul; att._isCrit = true; }
    if (typeof v72MarkAttack === 'function') v72MarkAttack(att);
  }
  if (att.holyStrike && simRnd(att,tgt,'holy')<att.holyStrike) dmg*=1.5;
  if (att.instantKill && simRnd(att,tgt,'instantKill')<att.instantKill && tgt.type!==undefined) {
    tgt._lastHitBy = att; simLethal(att, tgt); spawnProj(att,tgt,'#FFD700');
    const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
    const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
    pushCombatLog(`💀${attName} 即死秒杀了 ${tgtName}！`);
    return;
  }
  // 斩杀：目标血量<5%时直接击杀
  if (att.execute && tgt.type!==undefined && tgt.hp < tgt.maxHp*att.execute) {
    tgt._lastHitBy = att; simLethal(att, tgt); spawnProj(att,tgt,'#FF4500');
    const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
    const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
    pushCombatLog(`⚔️${attName} 斩杀了 ${tgtName}！回血+攻+攻速`);
    // 狂战：回10%血，攻+10%持续15秒，攻速+70%持续3秒
    if (att.hp>0) {
      // v14.69b：斩杀回血改为帧末杀手统一结算（simSettle → barbarianRampage），此处只记 buff，
      // 避免"批内先解析者先回血 → 抬高对手斩杀线"的顺序依赖（R1/021j50@764 真因）
      att.atkBuff = 0.1;
      att.atkBuffT = 15;
      att.rampageCD = 3; // 攻速加成持续3秒
    }
    return;
  }
  let targets=[tgt];
  if (att.multiTarget && simRnd(att,tgt,'multi')<att.multiTarget && tgt.type!==undefined) {
    const _mt = game._mtT ? { t: game.time, att, tgt, cands: [], kept: [], rej: [] } : null;
    game.units.forEach(o => {
      const pass = (o.lane===att.lane && o.side!==att.side && o.hp>0 && o!==tgt &&
          Math.hypot(o.x-att.x, o.y-att.y)<att.range+30);
      if (_mt) {
        const row = { o, pass, hpLive: o.hp, hp0F: (o._hp0F === undefined ? null : o._hp0F), pend: !!o._pending, lane: o.lane, side: o.side, x: o.x, x0F: (o._x0F === undefined ? null : o._x0F), d: +Math.hypot(o.x-att.x, o.y-att.y).toFixed(2) };
        _mt.cands.push(row);
        if (pass) _mt.kept.push(o); else _mt.rej.push(row);
      }
      if (pass) targets.push(o);
    });
    if (_mt) { _mt.isTgtInCand = _mt.cands.some(r => r.o === tgt); _mt.nTargets = targets.length; game._mtT.push(_mt); }
  }
  // 刀盾手：固定概率攻击2次（不连锁，和破甲弩手的连锁连击不同）
  let strikeCount = 1;
  if (att.doubleAttack>0) {
    targets.forEach(t => applyDmg(att,t,dmg,def));
    if (simRnd(att,tgt,'doubleAtk') < att.doubleAttack) {
      strikeCount = 2;
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      pushCombatLog(`⚔️${attName} 发动二连击！第2次攻击`);
      targets.forEach(t => applyDmg(att,t,dmg,def));
    }
  }
  // 破甲弩手：连锁连击，每次攻击都有概率再触发一次，无最大次数限制
  // 保底机制：未触发连击时，下次连击概率+10%，触发后清零
  else if (att.doubleStrike>0) {
    const dsChance = att.doubleStrike + (att.doubleStrikeBonus||0);
    // 先打第一次
    targets.forEach(t => applyDmg(att,t,dmg,def));
    // 然后循环检查连击，每次连击单独打印
    let comboNum = 0;
    while (simRnd(att,tgt,'chain'+comboNum) < dsChance && comboNum < 30) { // 安全上限30次防止死循环
      comboNum++;
      strikeCount++;
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      const tgtName = tgt.type ? (UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'目标')) : '目标';
      pushCombatLog(`🔗${attName} 触发连击第${comboNum}次！`);
      targets.forEach(t => applyDmg(att,t,dmg,def));
    }
    if (comboNum === 0) {
      // 未触发连击，保底+10%
      att.doubleStrikeBonus = Math.min(0.5, (att.doubleStrikeBonus||0) + 0.10);
    } else {
      // 触发了连击，保底清零
      att.doubleStrikeBonus = 0;
    }
  } else {
    // 没有连击技能，正常打一次
    targets.forEach(t => applyDmg(att,t,dmg,def));
  }
  // 破甲弩手专注射击：同一目标每次攻击（含连击）叠加攻速，换目标清零
  if (att.focusFire>0 && tgt.type!==undefined) {
    if (att.focusTarget !== tgt) {
      att.focusTarget = tgt;
      att.focusStacks = 0;
    }
    att.focusStacks += strikeCount; // 连击也加快叠加
  }
  // 护甲撕裂：每次攻击降低目标0.5护甲，持续5秒，可叠加50层（下限-25）——写入走 statusQueue
  if (att.armorReduce>0 && tgt.type!==undefined && tgt.st) {
    simArmorTear(tgt, att.armorReduce * strikeCount);
    if (typeof timerQueueSet === 'function' && !d3Off('timer')) timerQueueSet(tgt, 'armorReduceT', 5); else tgt.st.armorReduceT = 5; // 5秒后恢复（timerQueue）
    const projArmor = Math.max(-25, stF0(tgt, 'flatArmor') - simTearOf(tgt));
    // 每跨越5层打印一次（处理连击跳层）
    const layers = Math.round(((tgt.baseArmor||0) - projArmor) / 0.5);
    const nextThreshold = (att._armorLogThreshold || 5);
    if (layers >= nextThreshold && layers <= 50) {
      att._armorLogThreshold = nextThreshold + 5;
      const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'目标');
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'攻击者');
      const dmgPct = projArmor < 0
        ? '+' + Math.round((2-Math.pow(0.94,-projArmor)-1)*100) + '%'
        : Math.round((1-(projArmor*0.06)/(1+projArmor*0.06))*100) + '%减伤';
      pushCombatLog(`【护甲撕裂】${attName} 将 ${tgtName} 护甲降到 ${projArmor.toFixed(1)}（${layers}层），受到伤害${dmgPct}`);
    }
  }

  if (tgt.type!==undefined) {
    if (att.polymorpth && simRnd(att,tgt,'poly')<att.polymorpth) {
      if (typeof simStateSet === 'function' && !d3Off('status')) simStateSet(tgt, 'polymorphed', 2); else tgt.st.polymorphed=2;
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
      pushCombatLog(`🐑${attName} 把 ${tgtName} 变成羊了！2秒不能攻击`);
    }
    if (att.burnDps>0) { tgt.st.burn=3; tgt.st.burnDps=att.burnDps; tgt.st.burnBy=att; }
    // 攻城车通用dot：灼烧5/s持续3秒
    if (att.atkType==='siege') { tgt.st.burn=3; tgt.st.burnDps=Math.max(tgt.st.burnDps||0, 5); }
    if (att.poison>0 && simRnd(att,tgt,'poison')<att.poison) {
      tgt.st.poison=3; tgt.st.poisonDps=att.poisonDps; tgt.st.poisonStacks=Math.min(4,(tgt.st.poisonStacks||0)+1); tgt.st.poisonBy=att;
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
      pushCombatLog(`☠️${attName} 对 ${tgtName} 施加剧毒！(${tgt.st.poisonStacks}层)`);
    }
    // 特斯拉昏迷
    if (att.stun>0 && simRnd(att,tgt,'stun')<att.stun) simStun(tgt, 1.5);
    // 冰法易伤debuff：对已有易伤目标再次施加时额外50%伤害
    if (att.vulnerable>0 && simRnd(att,tgt,'vuln')<att.vulnerable) {
      // v14.68w：改读帧初快照（§47 纪律）。旧值读 tgt.st.vulnerable 活值，而下方 1985 行是即时写，
      // 同帧内"谁先打到谁先写"，批结算按 side 分块冲刷 → 两侧看到的状态不同：R8/012j0 @415 ice#h9
      // 只有 my 侧吃到这记额外 50%（17.5），dhp=-2.188 的 B 类破缺根因。
      if (stF0(tgt,'vulnerable')>0) {
        applyDmg(att, tgt, att.atk*0.5, def); // 额外50%攻击伤害
        const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
        const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
        pushCombatLog(`💔${attName} 对已有易伤的 ${tgtName} 造成额外50%伤害！`);
      }
      if (typeof simStateSet === 'function' && !d3Off('status')) simStateSet(tgt, 'vulnerable', 3); else tgt.st.vulnerable=3;
    }
    // 圣骑士：10%概率击晕1秒
    if (att.strikeStun>0 && simRnd(att,tgt,'strikeStun')<att.strikeStun) {
      simStun(tgt, 1);
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
      pushCombatLog(`💫${attName} 击晕 ${tgtName}1秒！`);
    }
    // 攻城车：10%概率击退主要目标（v13.17改为平滑冲量位移，而非瞬移）
    if (att.knockback>0 && simRnd(att,tgt,'knock')<att.knockback) {
      tgt._kbV = att.dir * 520; // 初始冲量速度（世界单位/秒）
      tgt._kbFriction = 5;      // 摩擦衰减
      tgt._hitFlash = 0.14;     // 击退伴随受击闪白
      spawnHitSparks(tgt.x, tgt.y, '#FFE082', 6);
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
      pushCombatLog(`💨${attName} 击退了 ${tgtName}！`);
    }
  }
  if (att.splash && simRnd(att,tgt,'splash')<att.splash) {
    const cand = splashCandidates(att, tgt, 50*SCALE, SPLASH_MAX_EXTRA, true);
    const splashHit = applySplashList(att, cand, dmg*0.5, def, 'splash');
    if (splashHit>0) {
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      pushCombatLog(`💥${attName} 溅射命中${splashHit}个目标！`);
    }
  }
  if (att.splashRange>0 && tgt.type!==undefined) {
    const candR = splashCandidates(att, tgt, att.splashRange, SPLASH_MAX_EXTRA, true);
    const splashHit = applySplashList(att, candR, dmg*0.6, def, 'splashRange');
    if (splashHit>0) {
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      pushCombatLog(`🌊${attName} 大范围溅射命中${splashHit}个目标！`);
    }
  }
  if (att.aoe>0 && tgt.type!==undefined) {
    const candA = splashCandidates(att, att, 60*SCALE, att.aoe-1, true);
    applySplashList(att, candA, dmg*0.8, def, 'aoe');
  }
  // 特斯拉连锁闪电：跳chainLightning个目标，伤害递减，目标间距离限制120
  if (att.chainLightning>0 && tgt.type!==undefined) {
    let hit=[tgt];
    let cur=tgt;
    let chainCount = 0;
    for(let i=1;i<att.chainLightning;i++){
      let next=null,nd=Infinity;
      game.units.forEach(o=>{
        if(o.lane===att.lane&&o.side!==att.side&&o.hp>0&&hit.indexOf(o)<0){
          const d=Math.hypot(o.x-cur.x, o.y-cur.y);
          if(d<120&&d<nd){nd=d;next=o;}
        }
      });
      if(!next) break;
      applyDmg(att,next,dmg*Math.pow(0.7,i),def);
      game.projectiles.push({x:cur.x,y:cur.y,tx:next.x,ty:next.y,p:0,color:'#B388FF',style:'bolt',startX:cur.x,startY:cur.y});
      // 连锁闪电每目标15%概率眩晕
      if (att.stun>0 && simRnd(att,next,'stunS')<att.stun) simStun(next, 1.5);
      hit.push(next); cur=next; chainCount++;
    }
    if (chainCount>0) {
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      pushCombatLog(`⚡${attName} 连锁闪电跳跃${chainCount}次！`);
    }
  }
  // 法师回血：攻击时100%给附近血量最低友方回3%血
  if (att.healAlly>0) {
    let lowest = null, lowestPct = 1.1;
    game.units.forEach(o => {
      if (o.side===att.side && o.hp>0 && o!==att && Math.hypot(o.x-att.x, o.y-att.y)<150*SCALE) {
        const pct = o.hp/o.maxHp;
        if (pct < lowestPct) { lowestPct = pct; lowest = o; }
      }
    });
    if (lowest) {
      lowest.hp = Math.min(lowest.maxHp, lowest.hp + lowest.maxHp * att.healAlly);
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      const tgtName = UNIT_TYPES[lowest.type] ? UNIT_TYPES[lowest.type].name : (lowest.name||'单位');
      pushCombatLog(`💚${attName} 治疗了 ${tgtName}，恢复${Math.round(lowest.maxHp*att.healAlly)}血`);
    }
  }
  // 6级大招（攻击时释放，占用1次攻击）
  // v13.00: 大招策略门控——仅团战扎堆/残血英雄/英雄目标才放，不浪费在单个小兵
  let ultUsed = false;
  if (att.ultimate && tgt.type!==undefined && (att._forceUlt || ultCastWarranted(att, tgt))) {
    att._forceUlt = false; // 手动大招指令消费掉
    // 旋风斩（野蛮人）：CD60秒，持续6秒，每秒120%伤害范围80
    if (att.ultimate==='whirlwind') {
      if (!att.whirlwindCD || att.whirlwindCD<=0) {
        att.whirlwindActive = 6; // 持续6秒
        att.whirlwindCD = 60;
        ultUsed = true;
        const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
        pushCombatLog(`🌀${attName} 释放旋风斩！持续6秒范围伤害`);
      }
    }
    // 圣骑士大招：被动，血量低于15%时触发，回血100%+减伤60%持续2秒（60秒CD）
    if (att.ultimate==='holyUlt') {
      // 被动触发在update里检测，这里不主动释放
    }
    // 格斗家大招：躲闪时50%概率无敌1秒+周围120范围100%伤害
    if (att.ultimate==='dodgeUlt') {
      if (!att.dodgeUltCD || att.dodgeUltCD<=0) {
        simIceBlock(att, 1); // v14.67e：覆盖写入入批
        game.units.forEach(o => {
          if (o.lane===att.lane && o.side!==att.side && o.hp>0 &&
              Math.hypot(o.x-att.x, o.y-att.y)<120*SCALE) applyDmg(att,o,att.atk,def); // v14.66j 一闪伤害基数统一 atk（原 dmg 含双倍，与受害侧 tgt.atk 不一致）
        });
        att.dodgeUltCD = 15;
        ultUsed = true;
        const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
        pushCombatLog(`⚡${attName} 释放一闪！无敌1秒+范围伤害`);
      }
    }
    // 游侠大招：箭雨，目标周围150范围内4次伤害，每0.5秒一次（40秒CD）
    if (att.ultimate==='arrowRain') {
      if (!att.arrowRainCD || att.arrowRainCD<=0) {
        att.arrowRainWaves = 4;
        att.arrowRainWaveTimer = 0;
        att.arrowRainX = tgt.x;
        att.arrowRainLane = att.lane;
        att.arrowRainDmg = dmg * 1.2;
        att.arrowRainCD = 40;
        ultUsed = true;
        const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
        pushCombatLog(`🏹${attName} 释放箭雨！4波×120%伤害`);
      }
    }
    // 弩手大招：连发5次，每次20%连击（15秒CD）
    if (att.ultimate==='rapidFire') {
      if (!att.rapidFireCD || att.rapidFireCD<=0) {
        const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
        const tgtName = tgt.type ? (UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'目标')) : '目标';
        pushCombatLog(`⭐${attName} 释放大招【连发】！5次攻击开始`);
        for (let i=0;i<5;i++) {
          pushCombatLog(`💥${attName} 连发第${i+1}击`);
          applyDmg(att,tgt,dmg,def);
          if (simRnd(att,tgt,'rapid')<0.20) {
            pushCombatLog(`🔗${attName} 连发触发连击！`);
            applyDmg(att,tgt,dmg,def);
          }
        }
        // 大招连发也叠加专注射击和护甲撕裂
        if (att.focusFire>0) {
          if (att.focusTarget !== tgt) { att.focusTarget = tgt; att.focusStacks = 0; }
          att.focusStacks += 5;
        }
        if (att.armorReduce>0 && tgt.st) {
          simArmorTear(tgt, att.armorReduce * 5);
          if (typeof timerQueueSet === 'function' && !d3Off('timer')) timerQueueSet(tgt, 'armorReduceT', 5); else tgt.st.armorReduceT = 5;
        }
        att.rapidFireCD = 15;
        ultUsed = true;
      }
    }
    // 火法大招：对目标900%伤害（20秒CD）
    if (att.ultimate==='fireBlast') {
      if (!att.fireBlastCD || att.fireBlastCD<=0) {
        applyDmg(att,tgt,dmg*9,def);
        att.fireBlastCD = 20;
        ultUsed = true;
        const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
        pushCombatLog(`🔥${attName} 释放暗炎爆发！900%伤害`);
      }
    }
    // 弹幕（攻城车基础）
    if (att.ultimate==='barrage') {
      let extra=0;
      game.units.forEach(o => {
        if (extra>=2) return;
        if (o.lane===att.lane && o.side!==att.side && o.hp>0 && o!==tgt &&
            Math.hypot(o.x-att.x, o.y-att.y)<att.range+50) { applyDmg(att,o,dmg*0.7,def); extra++; }
      });
    }
    // 火枪手大招：穿透射击，直线400内最多5个单位（35秒CD）
    if (att.ultimate==='pierceShot') {
      if (!att.pierceCD || att.pierceCD<=0) {
        let hit=0;
        game.units.forEach(o => {
          if (hit>=5) return;
          if (o.lane===att.lane && o.side!==att.side && o.hp>0 &&
              Math.hypot(o.x-att.x, o.y-att.y)<400*SCALE) { applyDmg(att,o,dmg*3,def); hit++; }
        });
        att.pierceCD = 35;
        ultUsed = true;
        const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
        pushCombatLog(`🎯${attName} 释放穿透射击！直线5目标300%伤害`);
      }
    }
    // 冰法大招：暴风雪，180范围80伤害+冰冻3秒+减速5秒+易伤（60秒CD）
    if (att.ultimate==='blizzardNova') {
      const _blizOn = game._mvTrace && game.time < 180;
      const _bcd0 = (att.blizzardCD || 0);
      if (!att.blizzardCD || att.blizzardCD<=0) {
        const _hits = [], _skip = [];
        if (_blizOn) console.error('BLIZ_CAST', +game.time.toFixed(2), 'side=' + att.side + '#' + att.type + '#L' + (att.lane===undefined?-1:att.lane),
          'cd0=' + (+_bcd0.toFixed(2)), 'tgtKey=' + simMirrorKey(tgt),
          'cx=' + Math.round(tgt.x), 'tgtx0=' + Math.round(tgt._x0F === undefined ? tgt.x : tgt._x0F),
          'cy=' + Math.round(tgt.y), 'R=540');
        game.units.forEach(o => {
          const _inNow = Math.hypot(o.x-tgt.x, o.y-tgt.y)<180*SCALE;
          const _inF = Math.hypot((o._x0F===undefined?o.x:o._x0F)-tgt.x, (o._y0F===undefined?o.y:o._y0F)-tgt.y)<180*SCALE;
          const _hpJ = o.hp;
          if (o.lane===att.lane && o.side!==att.side && o.hp>0 && _inNow) {
            const _sb = ((o.st&&o.st.stun)||0), _sbl = ((o.st&&o.st.slow)||0), _sv = ((o.st&&o.st.vulnerable)||0);
            applyDmg(att,o,80*Math.pow(1.1,(att.level||1)-1),def);
            if (o.st) { simStun(o, 3); if (typeof simStateSet === 'function' && !d3Off('status')) { simStateSet(o,'slow',5); simStateSet(o,'vulnerable',5); } else { o.st.slow=5; o.st.vulnerable=5; } }
            if (_blizOn) _hits.push(simMirrorKey(o) + ' hp0=' + Math.round(o._hp0F===undefined?_hpJ:o._hp0F) + ' hpJ=' + Math.round(_hpJ) +
              ' inF=' + _inF + ' stun:' + (+_sb.toFixed(1)) + '->3 slow:' + (+_sbl.toFixed(1)) + '->5 vul:' + (+_sv.toFixed(1)) + '->5');
          } else if (_blizOn && o.lane===att.lane && o.side!==att.side) {
            _skip.push(simMirrorKey(o) + ' hpJ=' + Math.round(_hpJ) + ' inNow=' + _inNow + ' inF=' + _inF);
          }
        });
        if (_blizOn) console.error('BLIZ_HIT', +game.time.toFixed(2), 'side=' + att.side, 'hits=[' + _hits.join(' | ') + ']', 'skipped=[' + _skip.join(' | ') + ']');
        att.blizzardCD = 60;
        ultUsed = true;
        const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
        pushCombatLog(`❄️${attName} 释放暴风雪！范围冰冻+减速+易伤`);
      }
    }
    // 攻城炮大招：下2次攻击200%伤害+击飞+丢失目标（40秒CD）
    if (att.ultimate==='airSlug') {
      if (!att.airSlugCD || att.airSlugCD<=0) {
        att.airSlugStacks = 2;
        att.airSlugCD = 40;
      }
    }
    // 特斯拉大招：下3次攻击必晕2秒+丢失目标（40秒CD）
    if (att.ultimate==='stunBlast') {
      if (!att.stunBlastCD || att.stunBlastCD<=0) {
        att.stunBlastStacks = 3;
        att.stunBlastCD = 40;
      }
    }
  }
  // 攻城炮大招层数：消耗层数造成200%伤害+击飞+丢失目标
  if (att.airSlugStacks && att.airSlugStacks>0) {
    att.airSlugStacks--;
    applyDmg(att,tgt,dmg*2,def);
    if (tgt.st) { simStun(tgt, 1); tgt.currentTarget=null; tgt.targetSwitchTimer=1.5; }
    mvAdd(tgt, att.dir * 30, 0); // 击飞（v14.65b：位移走帧末统一提交，避免两侧先后差）
  }
  // 特斯拉大招层数：消耗层数必晕2秒+丢失目标
  if (att.stunBlastStacks && att.stunBlastStacks>0) {
    att.stunBlastStacks--;
    if (tgt.st) { simStun(tgt, 2); tgt.currentTarget=null; tgt.targetSwitchTimer=2; }
  }
  // 主动大招占用1次攻击，不执行普通攻击
  if (ultUsed) { aiStat(att.side==='my'?'my':'enemy', 'ultCast'); return; }
  spawnProj(att,tgt,def.color||'#fff');
}

function barbarianRampage(att) {
  // v14.51 野蛮人击杀后狂暴：攻速+70%/移速+25%/回10%血，持续3秒（只有野蛮人有 execute 斩杀）
  if (!att || att.type !== 'barbarian' || att.hp <= 0) return;
  const wasRaging = (att.rampageCD || 0) > 0.2;
  att.hp = Math.min(att.maxHp, att.hp + att.maxHp*0.1);
  att.atkBuff = 0.1; att.atkBuffT = 15;
  att.rampageCD = 3;
  if (!wasRaging) pushCombatLog(`🔥野蛮人 击杀触发狂暴！攻速+70%、移速+25%、回血10%`);
}
function onKillUnit(att, tgt) {
  // v14.65：击杀收益从 applyDmg 里抽出来，改由批末统一结算（同批同时死亡也各算各的账）
  if (!att || !tgt) return;
  if (tgt.side === att.side) {
    // v14.69i 反补归属批末定：同帧若还有跨阵营击杀者，反补让位（先到先得会随批内顺序翻面，破坏镜像经济）
    if (!tgt._killDenyAtt) tgt._killDenyAtt = att;
    return;
  }
  if (tgt._killSettled) return;
  tgt._killSettled = true;
    // v14.42 野怪：英雄击杀 → 金币 + 经验 + buff，营地进入重生计时
    if (tgt.isMonster && att.isHero && !att.isMonster) {
      // v14.72 BOSS v1：击杀不给金/经验/野区 buff。jungleKill 是单边收益，最后一击天然唯一 → 必破 A=B。
      if (!tgt._v72Boss) jungleKill(att, tgt);
    }
    // 只有英雄击杀单位才给金币和经验（小兵击杀不给，塔击杀不给）
    if (UNIT_TYPES[tgt.type] && att.isHero) {
      if (tgt.side === att.side) {
        // v14.15 反补（deny）：击杀己方单位 → 0 金币 0 经验，唯一作用是阻断对方这笔收益
        aiStat(att.side, 'deny');
        if(DEBUG) dlog('deny', (att.name||att.type)+' deny '+(tgt.name||tgt.type));
      } else {
        // 正补：基础收益 50% 造价 + 补刀奖励 50%（= 王者的"补刀额外+50%经济"，合计 75% 造价）
        const goldRate = tgt.type==='minion' ? 0.75 : 0.10;
        const tgtCost = tgt.type==='minion' ? (20 * (1 + (tgt.level||1-1)*0.1)) : UNIT_TYPES[tgt.type].cost;
        const reward = Math.round(tgtCost * goldRate);
        // 金币进击杀者所属阵营的钱包（此前无论谁击杀都进玩家 game.gold，等于敌方击杀也给玩家送钱）
        // 观察模式或双 AI 控制时，我方也是 AI，钱必须进 AI 钱包（否则我方击杀的钱全进玩家口袋，AI 无经济）
        const aiWallet = (att.side === 'my') ? (!!game.aiControlBoth || !!game._watchMode) : true;
        if (game.incomeSrc) game.incomeSrc[att.side].kill += reward;
        if (aiWallet) { game.aiGold[att.side] = (game.aiGold[att.side]||0) + reward; }
        else { game.gold += reward; }
        if(DEBUG) dlog('gold', 'kill reward +' + reward + ' by ' + att.name + ' on ' + (tgt.name||tgt.type), {gold:game.gold});
        // 经验：英雄等级×60，小兵等级×30（每100秒小兵升级）
        const expGain = tgt.isHero ? (tgt.level || 1) * 60 : (tgt.level || 1) * 30;
        giveExp(att, tgt.x, tgt.y, expGain);
      }
    }
    // 暗火法击杀后立刻召唤一个骷髅
    if (att.type==='darkfire' && att.hp>0) {
      const lv = att.level||1;
      const skelCount = game.units.filter(o => o.side===att.side && o.type==='skeleton' && o.master===att).length;
      if (skelCount < 3) {
        game.units.push({
          x: att.x - 15*att.dir, y: att.y, lane: att.lane, side: att.side,
          type:'skeleton', dir: att.dir, level: lv, name: '白骨', master: att,
          hp: 100*Math.pow(1.15,lv-1), maxHp: 100*Math.pow(1.15,lv-1),
          atk: 8*Math.pow(1.15,lv-1), speed: 30, range: 15, atkSpeed: 1.0,
          atkType:'normal', armorType:'unarmored', atkTimer: 0, firstAttackDone:false,
          st:{}
        }); markPending(game.units[game.units.length-1]);
      }
    }
}

// v14.66h statusQueue 雏形（只读侧）：防御态判定一律读帧初快照 _st0F，
// 避免帧内被先处理的单位改写后，后处理的攻击者读到"已被冻结/易伤"的新值（顺序依赖）
function stF0(u, f, dflt) {
  // v14.66i：有帧初快照时，字段缺失 = 帧初没有该状态 = 0，绝不回退实时值
  if (u && u._st0F) return (u._st0F[f] !== undefined ? u._st0F[f] : (dflt || 0));
  return (u && u.st && u.st[f] !== undefined) ? u.st[f] : (dflt || 0);
}
// v14.66n FRAMEREAD：帧内只读审计（只读不改行为）——帧内(收集窗口)读到实时 hp/x/y/st 即记一条
function frHit(u, f) {
  if (!game || !game._frOn) return;
  // 采样：每 1/120 次读才抓栈（抓栈很贵，采样足以覆盖全部站点）
  if ((game._frCnt = (game._frCnt || 0) + 1) % 120 !== 0) return;
  const frames = (new Error().stack || '').split('\n').slice(2).map(x => x.trim())
    .filter(x => x.indexOf('Object.get') < 0 && x.indexOf('frHit') < 0).slice(0, 2).map(x => x.replace(/^at /, ''));
  const site = frames.join(' < ').replace(/\s+/g, ' ').slice(0, 130);
  const key = f + '|' + site;
  // v14.67a 分档：A 档（判定/伤害数值）才报警，B/C 档只计数，避免噪声淹没真问题
  const FR_A_FIELDS = { hp: 1, flatArmor: 1, shield: 1, dodge: 1, vulnerable: 1, iceBlock: 1, stun: 1 };
  const fnName = site.split(' (')[0].split(':')[0];
  const isA = !!FR_A_FIELDS[f] && (fnName === 'applyDmg' || fnName === 'predictNextHit' || fnName === 'simSettle');
  if (!isA && !game._frAll) { (game._frMuted = game._frMuted || new Set()).add(key); return; }
  if (!game._frSeen) game._frSeen = new Set();
  if (game._frSeen.has(key)) return;
  game._frSeen.add(key);
  if (game._frSeen.size > 300) return;
  console.error('FRAMEREAD', +game.time.toFixed(1), (u.side || '?') + '#' + (u._ref === undefined ? '-' : u._ref) + '/' + (u.type || '?'), f, 'at', site);
}
function frWrap(u) {
  if (!u || u._frWrapped) return;
  u._frWrapped = true;
  const mk = (obj, f) => {
    let v = obj[f];
    try {
      Object.defineProperty(obj, f, {
        configurable: true, enumerable: true,
        get() { if (game && game._frOn && game._simCollect && !game._frAllowed) frHit(u, f); return v; },
        set(nv) { v = nv; }
      });
    } catch (e) {}
  };
  ['hp', 'x', 'y'].forEach(f => mk(u, f));
  if (u.st) ['iceBlock', 'stun', 'slow', 'vulnerable', 'armorReduceT', 'polymorphed', 'burn', 'poison', 'poisonTick'].forEach(f => mk(u.st, f));
  ['holyShieldT', 'shield', 'dodge', 'flatArmor', 'counterCD', 'dodgeUltCD'].forEach(f => mk(u, f));
}
function applyDmg(att, tgt, dmg, def) {
  if (!isTargetable0F(tgt)) return;
  if (game && game._mchTrace && att && att.isHero && att._firstFireT === undefined) att._firstFireT = +game.time.toFixed(2);   // v14.67i 出生帧保护
  currentLogSide = att.side || 'neutral';
  if (game && game._mvTrace && game.time > (game._atkA||106.2) && game.time < (game._atkB||106.4)
      && att && tgt && (att.isHero || tgt.isHero)) {
    const ln = (new Error().stack || '').split('\n')[2] || '';
    const at = (ln.match(/at ([^ ]+)/) || [])[1] || '?';
    console.error('ATKEXEC', +game.time.toFixed(3),
      'att=' + (att.side||'?') + '#' + (att._ref===undefined?'-':att._ref) + '/' + (att.type||'?'),
      'tgt=' + (tgt.side||'?') + '#' + (tgt._ref===undefined?'-':tgt._ref) + '/' + (tgt.type||'?'),
      'dmg=' + (+dmg.toFixed(1)) + ' at=' + at.slice(0,60),
      'attX=' + Math.round(att.x) + ' tgtX=' + Math.round(tgt.x),
      'attTgt=' + (att._aiTarget ? ((att._aiTarget.side||'?') + '#' + (att._aiTarget._ref===undefined?'-':att._aiTarget._ref)) : 'null'),
      'tst=' + 'ice' + (+(((tgt.st&&tgt.st.iceBlock)||0)).toFixed(2)) + ' stun' + (+(((tgt.st&&tgt.st.stun)||0)).toFixed(2))
        + ' dodge' + (+((tgt.dodge||0)).toFixed(2)) + ' vuln' + (+(((tgt.st&&tgt.st.vulnerable)||0)).toFixed(1))
        + ' dmgReduce' + (+((tgt.dmgReduce||0)).toFixed(2)) + ' hp' + Math.round(tgt.hp));
  }
  // v14.25 塔仇恨：英雄只要在塔范围内对塔方单位发起攻击，塔立刻把它列为第一目标（标准 MOBA 塔仇恨）
  // 英雄单纯路过、不打人 → 塔不会管它，照打小兵
  if (att && att.isHero && !att.isTower) att._aggroT = 2.0;
  // v14.42 野怪被打了才反击（未挑衅时守在营地，不主动咬路过的人）
  if (tgt && tgt.isMonster) tgt._aggroT = 7;
  // 魔兽攻防相克：用目标的armorType
  const tgtArmor = tgt.armorType || (tgt.type===undefined ? 'fort' : 'unarmored');
  let mul = (ATK_MUL[att.atkType] && ATK_MUL[att.atkType][tgtArmor]) || 1.0;
  let fd = dmg * mul;
  const _stvp = (game && game._mvTrace && game.time > (game._stvA||106.15) && game.time < (game._stvB||106.35) && att && tgt && (att.isHero || tgt.isHero))
    ? { base: +dmg.toFixed(2), mul: +mul.toFixed(3), dRoll: null, dThr: 0, ice0F: -1, iceNow: -1, vuln0F: -1, vulnNow: -1, vulnMul: 1, armorMul: 1, flat0F: -1, flatNow: -1 } : null;
  // 护甲值免伤（魔兽争霸3公式）
  // 护甲>=0: 减伤% = armor*0.06/(1+armor*0.06)
  // 护甲<0: 受到伤害 = 2 - 0.94^(-armor)
  if (!att.armorPierce) {
    const flatArmor = stF0(tgt, 'flatArmor'); // v14.67b：读帧初，写入在批末
    if (flatArmor >= 0) {
      const reduce = (flatArmor * 0.06) / (1 + flatArmor * 0.06);
      fd = fd * (1 - reduce);
      if (_stvp) _stvp.armorMul = +(1 - reduce).toFixed(3);
    } else {
      fd = fd * (2 - Math.pow(0.94, -flatArmor));
    }
  }
  // v14.69i 羁绊·近战 2 件套：近战单位受伤 −6%（静态查帧初表，不写单位状态）
  {
    const _bt = bondOf(tgt.side);
    if (_bt.meleeTaken && BOND.fam[tgt.type] === 'melee') fd = fd * (1 - _bt.meleeTaken);
  }
  if (tgt.type===undefined || tgt.maxHp && tgt.unitType===undefined && tgt.side && !tgt.st) {
    // 防御塔/基地/兵营（建筑类，无st属性）
    if (att.buildingDamage) fd *= att.buildingDamage;
    // v14.69i 羁绊·攻城 2 件套：攻城族对建筑伤害 +8%（静态查表）
    if (att && BOND.fam[att.type] === 'siege') { const _bb = bondOf(att.side); if (_bb.siegeBld) fd = fd * (1 + _bb.siegeBld); }
    // v14.69i 塔破奖金贡献表：只记"敌方英雄"，键用零坐标 simSeedKey（镜像等变），不记小兵
    if (att && att.isHero && !att.isTower && att.side !== tgt.side && fd > 0) {
      if (!tgt._dmgBy) tgt._dmgBy = new Map();
      tgt._dmgBy.set(simSeedKey(att), att.side);
    }
    if (game._mch) { const k = att.type || 'tower'; game._mch.out[k] = (game._mch.out[k] || 0) + fd; }
    simHurt(tgt, fd, att);
    // v12.10: 建筑受击伤害数字 + 基地受击震屏
    if (fd > 0.5 && tgt.x !== undefined) {
      addDamageNum(tgt.x + (Math.random()-0.5)*30, tgt.y - 120, fd, att._isCrit, false, att.side==='my'?'#FFD54F':'#FF8A80');
      spawnHitSparks(tgt.x, tgt.y - 60, att.side==='my'?'#FFD54F':'#FF8A80', 3);
      if (tgt.isBase) addShake(3, 0.15);
    }
  } else {
    if (stF0(tgt,'iceBlock')>0) return; // v14.66h 读帧初
    // 野蛮人格挡弓手类攻击（穿刺攻击）
    if (tgt.parryArcher && att.atkType==='pierce' && simRnd(att,tgt,'parry')<tgt.parryArcher) {
      const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      pushCombatLog(`🛡️${tgtName} 招架了 ${attName} 的穿刺攻击！`);
      return;
    }
    // 眩晕时无法闪避；v14.50 只有物理类攻击(近战/普通/穿刺)能闪避，法术/攻城爆炸无法闪避
    const dodgeable = (att.atkType==='melee'||att.atkType==='normal'||att.atkType==='pierce');
    const _stun0 = stF0(tgt,'stun'); // v14.66h 读帧初
    const dodgeChance = Math.min(0.40, stF0(tgt, 'dodge')); // v14.67c：读帧初（dodge 只在生成/升级时写，帧内不变；此处只为清 FRAMEREAD A 档）
    if (_stvp) { _stvp.dThr = +dodgeChance.toFixed(3); }
    const _dRoll = (dodgeable && dodgeChance>0 && _stun0<=0 && !tgt._beingCountered) ? simRnd(att,tgt,'dodge') : null;
    if (game._mvTrace && (att.type==='paladin'||att.type==='fighter'||tgt.type==='fighter'||tgt.type==='paladin')
        && game.time > (game._stvA||106.15) && game.time < (game._stvB||106.35)) {
      console.error('DODGE', +game.time.toFixed(2), 'att=' + (att.side||'?') + '#' + (att._ref===undefined?'-':att._ref) + '/' + (att.type||'T'),
        'tgt=' + (tgt.side||'?') + '#' + (tgt._ref===undefined?'-':tgt._ref) + '/' + (tgt.type||'T'),
        'dodgeable=' + (dodgeable?1:0) + ' roll=' + (_dRoll===null?'-':(+_dRoll.toFixed(4))) + ' thr=' + (+(dodgeChance||0).toFixed(3))
        + ' hit=' + ((_dRoll!==null && _dRoll<dodgeChance)?1:0) + ' stun=' + (+(((tgt.st&&tgt.st.stun)||0)).toFixed(2))
        + ' countered=' + (tgt._beingCountered?1:0));
    }
    if (_stvp) { _stvp.dRoll = +(_dRoll===null?-1:_dRoll).toFixed(4); _stvp.dodgeBranch = (dodgeable && dodgeChance>0 && tgt.st.stun<=0 && !tgt._beingCountered && _dRoll<dodgeChance); }
    if (dodgeable && dodgeChance>0 && _stun0<=0 && !tgt._beingCountered && _dRoll<dodgeChance) {
      const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      // 闪避反击：格斗家闪避后立刻反击，每秒最多一次
      const counterReach = 15 * (1 + ((tgt.level||1)-1)*0.05) * SCALE + (tgt.size||10) + (att.size||10);
      const inContact = Math.hypot(att.x-tgt.x, att.y-tgt.y) <= counterReach;
      const _cntOk = (tgt.dodgeCounter && stF0(att, 'hp') > 0 && inContact && stF0(tgt, 'counterCD') <= 0);
      if (game._cntT) game._cntT.push({ ph: 'A', t: game.time, by: tgt, on: att, mkBy: (typeof simMirrorKey === 'function' ? simMirrorKey(tgt) : ''), mkOn: (typeof simMirrorKey === 'function' ? simMirrorKey(att) : ''),
        dupOn: (() => { const k = simMirrorKey(att); let n = 0; for (const o of game.units) if (o.hp > 0 && o.side === att.side && o.type === att.type && simMirrorKey(o) === k) n++; return n; })(),
        dupBy: (() => { const k = simMirrorKey(tgt); let n = 0; for (const o of game.units) if (o.hp > 0 && o.side === tgt.side && o.type === tgt.type && simMirrorKey(o) === k) n++; return n; })(),
        dist: +Math.hypot(att.x-tgt.x, att.y-tgt.y).toFixed(2), reach: +counterReach.toFixed(2),
        cd0: +stF0(tgt, 'counterCD').toFixed(3), cdLive: +((tgt.counterCD || 0)).toFixed(3),
        dc0: +stF0(tgt, 'dodge').toFixed(4), dcLive: +(((tgt.st && tgt.st.dodge) || 0)).toFixed(4),
        roll: (_dRoll === null ? null : +_dRoll.toFixed(4)), thr: +dodgeChance.toFixed(4),
        hasCtr: !!tgt.dodgeCounter, attHp0: +stF0(att, 'hp').toFixed(2), inContact: !!inContact,
        order: (game._cntBuf ? game._cntBuf.length : 0), admitted: !!_cntOk,
        byCdLiveAfter: null });
      if (_cntOk) {
        // v14.67b：帧内只收集候选，不即时反击；帧末按镜像键统一结算
        const counterDmg = tgt.atk * 1.0;
        (game._cntBuf = game._cntBuf || []).push({ by: tgt, on: att, dmg: counterDmg, def, _ord: (game._cntBuf ? game._cntBuf.length : 0) });
        pushCombatLog(`👊${tgtName} 闪避了 ${attName} 的攻击并反击！反击伤害${Math.round(counterDmg)}`);
      } else {
        pushCombatLog(`💨${tgtName} 闪避了 ${attName} 的攻击！`);
      }
      // 格斗家大招：躲闪时50%概率无敌1秒+周围120范围100%伤害
      if (tgt.ultimate==='dodgeUlt' && (!tgt.dodgeUltCD || tgt.dodgeUltCD<=0) && simRnd(att,tgt,'dodgeUlt')<0.5) {
        simIceBlock(tgt, 1); // v14.67e：覆盖写入入批
        const _duList = [];
        game.units.forEach(o => {
          const _oHp = stF0(o, 'hp'); // 帧初 hp 判活（快照口径，避免读到本帧已结算的死亡）
          if (o.lane===tgt.lane && o.side!==tgt.side && _oHp>0 &&
              Math.hypot(o.x-tgt.x, o.y-tgt.y)<120*SCALE) _duList.push(o);
        });
        _duList.sort((a, b) => { const ka = simMirrorKey(a), kb = simMirrorKey(b); return ka < kb ? -1 : (ka > kb ? 1 : 0); });
        _duList.forEach(o => queueDmg(tgt, o, tgt.atk, def, true));
        tgt.dodgeUltCD = 15;
        pushCombatLog(`⚡${tgtName} 触发一闪！无敌1秒+范围伤害`);
      }
      return;
    }
    if (tgt.dmgReduce && !att.armorPierce) fd *= (1-tgt.dmgReduce);
    // 圣骑士被动大招减伤60%
    if (stF0(tgt,'holyShieldT')>0) fd *= 0.4; // v14.66k 读帧初（结算在单位循环内命中，读实时会被本帧递减抢先）
    // 易伤debuff：受到伤害+30%
    if (_stvp) { _stvp.vuln0F = +((tgt._st0F&&tgt._st0F.vulnerable)||0).toFixed(2); _stvp.vulnNow = +(((tgt.st&&tgt.st.vulnerable)||0)).toFixed(2); _stvp.flat0F = +(((tgt._st0F&&tgt._st0F.flatArmor)||0)).toFixed(2); _stvp.flatNow = +(((tgt.flatArmor)||0)).toFixed(2); _stvp.ice0F = +(((tgt._st0F&&tgt._st0F.iceBlock)||0)).toFixed(2); _stvp.iceNow = +(((tgt.st&&tgt.st.iceBlock)||0)).toFixed(2); }
    if (stF0(tgt,'vulnerable')>0) fd *= 1.3; // v14.66h 读帧初
    if (_stvp && tgt.st.vulnerable>0) _stvp.vulnMul = 1.3;
    // 刀盾手被动1：反射20%穿刺伤害（不成长）
    if (tgt.reflectPierce && att.atkType==='pierce' && stF0(att, 'hp') > 0) {
      const reflectDmg = fd * tgt.reflectPierce;
      simHurt(att, reflectDmg, tgt);
      const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      pushCombatLog(`🛡️${tgtName} 盾牌反射 ${attName} ${Math.round(reflectDmg)} 穿刺伤害！`);
    }
    // 刀盾手被动2：反射一次魔法攻击，CD10秒
    if (tgt.reflectMagic && att.atkType==='magic' && (!tgt.reflectMagicCD || tgt.reflectMagicCD<=0) && stF0(att, 'hp') > 0) {
      simHurt(att, fd, tgt); // 完全反射这次魔法伤害
      tgt.reflectMagicCD = tgt.reflectMagic; // CD=10秒
      const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      pushCombatLog(`✨${tgtName} 魔法反射！将 ${attName} 的 ${Math.round(fd)} 魔法伤害全部反弹！`);
      fd = 0; // 自己不受伤害
    }
    // v14.54 野蛮人对残血目标增伤：血量<35%时伤害×1.8（主目标与群杀副目标同享，让成片砍真正收得掉）
    if (att.type==='barbarian' && !tgt.isTower && tgt.maxHp>0 && stF0(tgt, 'hp')/tgt.maxHp < 0.35) fd *= 1.8;
    // 护盾吸收：v14.67a 起读帧初 + 不在帧内扣减，真实吸收统一在 simSettle（statusQueue v1）
    if (stF0(tgt, 'shield') > 0) {
      absorbed = Math.min(stF0(tgt, 'shield'), fd); // 仅日志投影，不改 fd、不改 shield
    }
    if (_stvp) {
      console.error('STVP', +game.time.toFixed(3),
        'att=' + (att.side||'?') + '#' + (att._ref===undefined?'-':att._ref) + '/' + (att.type||'?') + 'hp' + Math.round(att.hp),
        'tgt=' + (tgt.side||'?') + '#' + (tgt._ref===undefined?'-':tgt._ref) + '/' + (tgt.type||'?') + 'hp' + Math.round(tgt.hp),
        'base=' + _stvp.base + ' mul=' + _stvp.mul,
        'dodge:roll=' + (_stvp.dRoll===null?'-':_stvp.dRoll) + ' thr=' + _stvp.dThr + ' hit=' + (_stvp.dodgeBranch?1:0),
        'ice=' + _stvp.ice0F + '->' + _stvp.iceNow + ' vuln=' + _stvp.vuln0F + '->' + _stvp.vulnNow + '(x' + _stvp.vulnMul + ')',
        'flatArmor=' + _stvp.flat0F + '->' + _stvp.flatNow + '(x' + _stvp.armorMul + ')',
        'dodgeStat=' + (+((tgt._st0F&&tgt._st0F.dodge)||0).toFixed(2)) + '->' + (+((tgt.dodge||0)).toFixed(2)),
        'stun=' + (+(((tgt.st&&tgt.st.stun)||0)).toFixed(2)) + '/' + (+((tgt._stun0F||0)).toFixed(2)),
        'FINAL=' + (+fd.toFixed(1)) + ' crit=' + (att._isCrit?1:0) + ' atkBuff=' + (+((att.atkBuff||0)).toFixed(2)));
    }
    tgt._lastHitBy = att; // v14.51 记录击杀者
    if (game._mch) { const k = att.type || 'tower'; game._mch.out[k] = (game._mch.out[k] || 0) + fd; }
    simHurt(tgt, fd, att);
    // v14.65 收集阶段 hp 不动，狂暴改由 simSettle 在判死后触发
    if (!(game._simRes && game._simCollect) && tgt.hp <= 0) barbarianRampage(att);
    // v12.10: 单位受击伤害数字 + 命中火花
    // v13.17: 受击闪白 + 暴击震屏（打击感）
    if (fd > 0.5 && tgt.x !== undefined && tgt.y !== undefined) {
      tgt._hitFlash = 0.12; // 受击闪白
      addDamageNum(tgt.x, tgt.y - 30, fd, att._isCrit, false, att.side==='my'?'#FFD54F':'#FF8A80');
      if (att._isCrit) {
        // 暴击：更强火花 + 轻微震屏
        spawnHitSparks(tgt.x, tgt.y, '#FFD700', 10);
        spawnHitSparks(tgt.x, tgt.y, '#FFFFFF', 6);
        addShake(2.5, 0.12);
      } else if (att.atkType === 'melee') {
        spawnHitSparks(tgt.x, tgt.y, '#FFE082', 3);
      } else if (att.atkType === 'magic') {
        spawnHitSparks(tgt.x, tgt.y, '#CE93D8', 3);
      }
    }
    // 普通攻击日志（仅单位对单位，1v1显示用）
    if (tgt.type && att.type && fd > 0) {
      const attName = UNIT_TYPES[att.type] ? UNIT_TYPES[att.type].name : (att.name||'单位');
      const tgtName = UNIT_TYPES[tgt.type] ? UNIT_TYPES[tgt.type].name : (tgt.name||'单位');
      if (att._isCrit) {
        pushCombatLog(`💥暴击！${attName} 攻击 ${tgtName}，造成${Math.round(fd)}伤害`);
      } else {
        pushCombatLog(`${attName} 攻击 ${tgtName}，造成${Math.round(fd)}伤害`);
      }
    }
    // 羁绊：刀盾3种齐全 → 全体反弹10%直接伤害
    if ((tgt.side==='my' ? (game.myBuffs||{}) : (game.enemyBuffs||{})).meleeMaster && stF0(att, 'hp') > 0 && fd>0) {
      simHurt(att, fd * 0.1, tgt);
    }
    // 冰法被动：攻击冰法的单位攻速降低20%，持续3秒
    if (tgt.type==='ice' && att.st) {
      if (game._mvTrace && game.time > 168 && game.time < 178) {
        console.error('ICESLOW', +game.time.toFixed(2), 'att=' + att.side + '#' + att.type + '#L' + (att.lane===undefined?-1:att.lane),
          'tx=' + Math.round(att.x), 'slowWas=' + (+(att.st.slow||0).toFixed(2)),
          'tgt=' + tgt.side + '#' + tgt.type + '#L' + (tgt.lane===undefined?-1:tgt.lane), 'tgtx=' + Math.round(tgt.x));
      }
      if (typeof simStateSet === 'function' && !d3Off('status')) simStateSet(att, 'slow', 3); else att.st.slow = Math.max(att.st.slow || 0, 3); // v14.74a：statusQueue 取 max，不覆盖暴风雪 5s
    }
    onKillUnit(att, tgt);
  }
}

function spawnProj(a,t,c) {
  // 根据攻击类型决定投射物样式
  const atkType = UNIT_TYPES[a.type] ? UNIT_TYPES[a.type].atkType : 'normal';
  const isRanged = a.range > 25; // 远程才发投射物
  if (!isRanged) return; // 近战不发投射物，靠近战攻击判定
  let style = 'orb'; // orb=光球(法师), arrow=箭, bullet=火枪, shell=攻城炮弹
  if (a.type==='archer'||a.type==='ranger'||a.type==='crossbow') style='arrow';
  else if (a.type==='musketeer') style='bullet';
  else if (['cannon','siege','rocket'].includes(a.type)) style='shell';
  else if (a.type==='tesla') style='bolt';
  game.projectiles.push({ x:a.x, y:a.y-5, tx:t.x, ty:t.y, p:0, color:c, style:style, startX:a.x, startY:a.y-5 });
}

// ============================================================
// v13.00 效用AI（Utility AI）系统
// 所有阈值/权重集中在 AI_PARAMS，禁止魔法数字散落
// ============================================================
const AI_PARAMS = {
  // —— 微观行为阈值 ——
  retreatMeleePct: 0.30,     // 近战撤退血线（更激进）
  retreatRangedPct: 0.20,    // 远程撤退血线
  retreatHit2Pct: 0.30,      // 被2+敌人攻击时的撤退血线
  retreatLowHeroPct: 0.15,   // 附近有敌方英雄时的硬撤退线
  retreatHealReturnPct: 0.80,// 回多少血才重返战场
  baseRegenRange: Math.round(135*GEO),       // 基地回血圈半径
  // 补刀
  lastHitRangeMul: 7,        // 补刀搜索范围 = 自身射程×N
  lastHitSiegePct: 0.65,     // 攻城类补刀放宽血线
  lastHitNormalPct: 0.75,   // v14.18 放宽：0.55→0.75，更多兵进补刀池（清兵=稳定收入）
  lastHitScoreBase: 80,      // 补刀行为基础分（提高刷兵优先级）
  // 集火/追击
  focusHeroRangeMul: 2,      // 集火搜索范围 = 射程×N
  gankLowHpPct: 0.22,        // 可gank的英雄血线
  gankNeedAllies: 2,         // gank所需友方英雄数
  executeHeroPct: 0.08,      // 可越塔强杀的英雄血线（降低乱冲塔）
  towerDiveBackSpeedMul: 1.5,// 进塔后回撤速度倍率
  towerBackoffHpPct: 0.50,   // 仅当血量低于此值才从塔前回撤（否则有兵线就推）
  towerDiveNeedMinions: 3,   // 重构B：进敌方塔射程所需的兵线数（硬安全规则）
  diveEntryMinions: 3,       // 进塔门槛
  diveExitMinions: 0,        // 出塔门槛：兵线清到这个数以下+敌方英雄≥我方才撤
  pushClearMinions: 1,        // R17：塔前有≥这个数的敌方小兵时，PUSH先清兵再锁塔
  pushClearMargin: Math.round(300*GEO),       // R17：塔射程外再扩这个距离算"塔前"区域
  // 团战
  teamFightAllies: 3,
  teamFightEnemies: 3,
  // 推塔
  pushTowerMinions: 3,
  pushTowerMaxHeroes: 2,   // v14.17 同时推塔的英雄上限，其余留线补刀
  pushMinionCrowdRange: Math.round(1200*GEO), // v14.18 这个距离内有敌方小兵就不推塔（先清兵）
  pushTowerAllies: 1,
  pushTowerHpPct: 0.50,
  // 防守
  defendThreatRange: Math.round(600*GEO),
  // 默认推进
  advanceMinionsNeeded: 3,
  // —— 目标评分权重 ——
  scoreKillable: 50, scoreHero: 30, scoreTower: 10, scoreTowerWithWave: 30,
  scoreMinion: 5, scoreLowHpMax: 40, scoreProxMax: 20, scoreBounty: 15,
  scoreSafe: 20, scoreAllyFocus: 15,
  maxSearchRange: Math.round(900*GEO),
  // —— 迟滞/重定位 ——
  retargetInterval: 0.5,
  hysteresisMargin: 8,
  behaviorHoldSec: 1.0,
  // —— 大招释放策略 ——
  ultMinCluster: 3,           // 3+敌人扎堆才放AOE大招
  ultExecuteHeroPct: 0.30,    // 敌方英雄<30%可放斩杀大招
  ultClusterRange: Math.round(150*GEO),
  // —— 宏观AI ——
  earlyPhaseEnd: 60, midPhaseEnd: 180,
  earlyTargetHeroes: 7,
  transformCostMul: 1.2,
  transformMinLevel: 3,
  aiBuildInterval: 6,
  aiReviveInterval: 1.5,
  reserveReviveCount: 1       // 至少保留N个英雄的复活费
  ,
  // —— 全局战力优势门控（经济=双方差距：均势farm/劣势保命/优势趁胜追击）——
  advPushThreshold: 5,        // 优势度≥此值 → 趁胜追击（压制英雄/推进/推塔）
  advDefendThreshold: 6,      // 劣势度≥此值 → 加强保命与防守
  advHeroKillScore: 62,       // 优势期压制/驱赶敌方英雄的行为分
  advFarmScore: 62,           // v14.18 清兵基础分：30→62（高于兵线附近被压到 45 的推塔分，补兵才压得住推塔）
  advTowerPushScore: 94,      // 优势期推塔加成
  // —— 回城系统（非必要不回；该回就回，战死更亏）——
  recallTime: 5,              // 回城读条秒数（安全位置读条；受击即打断→先跑远再读）
  recallCostBase: 10,         // 回城费基础
  recallCostPerLevel: 5,      // 回城费 = base + 等级×perLevel（保命要花钱）
  recallCostEnable: 1,        // v14.69i：付不起就不许读条回城（杜绝 clamp 成 0 的白嫖）
  recallMinDist: Math.round(600*GEO),         // 距基地>此值才走读条回城流程；近的直接走回省钱
  recallThreatDist: 500       // 附近敌方英雄威胁判定距离（进入即不安全，先跑）
};

// 埋点helper：容错，双方字典缺键自动初始化
function aiStat(side, key, n) {
  if (n === undefined) n = 1;
  if (!game.aiStats) return;
  const d = (side === 'my') ? game.aiStats.my : game.aiStats.enemy;
  if (!d) return;
  d[key] = (d[key] || 0) + n;
}

// 门控：哪些英雄走效用AI
// v14.35 改为"只要不是玩家正在接管的，一律走效用AI"——
// 原来的写法让我方未接管的英雄掉进 legacyMyHeroAuto（半自动弱AI），
// 出现"同一套规则下我方英雄明显不如敌方聪明"的不对称
function heroUsesUtilityAI(u) {
  if (u.side === 'my' && u._playerControlled) return false; // 玩家接管中：走 playerControlUpdate
  return true;
}

// —— 工具函数 ——
function isMeleeUnit(u) { return u.range <= 40; }
function isSiegeUnit(u) { return ['cannon','rocket','tesla','siege'].includes(u.type); }
// v14.13 全局观：识别敌方核心（发育最好那个），对它施加压制而不是平均对待
function _aiSnapOf(side) {
  const sn = game._aiSnap;
  if (sn && Array.isArray(sn[side])) return sn[side];
  return game.units;
}
function enemyCarrySet(side) {
  const foe = side === 'my' ? 'enemy' : 'my';
  let best = null, bestV = -1;
  for (const u of _aiSnapOf(foe)) {
    if (!u.isHero || u.side !== foe || u.hp <= 0) continue;
    const v = (u.level || 1) * 3 + (u.kills || 0);
    if (v > bestV) { bestV = v; best = u; }
  }
  return best;
}
function isEnemyCarry(h, side) {
  if (!h || !h.isHero) return false;
  const carry = enemyCarrySet(side);
  if (!carry) return false;
  if (carry !== h) return false;
  // 只有真正拉开差距时才算核心（避免均势期误判）
  return (carry.level || 1) >= 5;
}

function isHighThreatHero(t) { return ['mage','arcane','ice','fire','archer','musketeer','ranger','crossbow'].includes(t.type); }

// 粗估自己下一击伤害（用于补刀/斩杀判断）
function predictNextHit(u, tgt) {
  let dmg = u.atk;
  if (ATK_MUL[u.atkType] && ATK_MUL[u.atkType][tgt.armorType||'unarmored']) dmg *= ATK_MUL[u.atkType][tgt.armorType||'unarmored'];
  const fa = stF0(tgt, 'flatArmor'); // v14.67b：与 applyDmg 同源
  if (fa >= 0) dmg *= (1 - (fa*0.06)/(1+fa*0.06)); else dmg *= (2 - Math.pow(0.94,-fa));
  if (u.buildingDamage && (tgt.type===undefined)) dmg *= u.buildingDamage;
  return dmg;
}

// 目标位置是否在敌方塔射程威胁内
function towerThreatAt(u, x, y) {
  const eSide = u.side==='my' ? 'enemy' : 'my';
  let worst = 0;
  game.towers.forEach(t => {
    if (t.side!==eSide || !t.alive) return;
    if (Math.hypot(t.x-x, t.y-y) < t.range) worst++;
  });
  return worst;
}
// 重构B：统计当前是否有足够友方小兵在敌方塔射程内（兵线支援判定）
function waveInEnemyTowerRange(u) {
  const eSide = u.side==='my' ? 'enemy' : 'my';
  let count = 0;
  game.towers.forEach(t => {
    if (t.side!==eSide || !t.alive) return;
    game.units.forEach(o => {
      if (o.side===u.side && !o.isHero && o.hp>0 && Math.hypot(o.x-t.x,o.y-t.y) < t.range) count++;
    });
  });
  return count;
}
// 重构B：找最近的"正在被兵线攻击"的敌方塔（塔下≥3友方小兵）
function findPushingTower(u) {
  const eSide = u.side==='my' ? 'enemy' : 'my';
  let bestT=null, bestN=0, bd=Infinity;
  game.towers.forEach(t => {
    if (t.side!==eSide || !t.alive) return;
    let n=0;
    game.units.forEach(o => { if (o.side===u.side && !o.isHero && o.hp>0 && Math.hypot(o.x-t.x,o.y-t.y)<t.range) n++; });
    if (n>=AI_PARAMS.towerDiveNeedMinions) {
      const d = Math.hypot(t.x-u.x, t.y-u.y);
      if (!bestT || selBetter(u, t, bestT, -d, -bd)) { bd = d; bestT = t; bestN = n; }
    }
  });
  return bestT ? {t:bestT, n:bestN, d:bd} : null;
}
// 重构B：数敌方处于死亡/复活等待的英雄数（团灭雪球信号）
function enemyDeadHeroCount(side) {
  const eSide = side==='my' ? 'enemy' : 'my';
  let n=0;
  (game.altars||[]).forEach(a => {
    if (a.side!==eSide) return;
    (a.slots||[]).forEach(s => { if (s.state==='dead') n++; });
  });
  return n;
}

// 行为→埋点键名
function behStatKey(b) {
  switch(b) {
    case 'RETREAT_BASE': return 'retreat';
    case 'LAST_HIT': return 'lastHit';
    case 'FOCUS_HERO': return 'focusHero';
    case 'TEAM_FIGHT': return 'teamFight';
    case 'PUSH_TOWER': return 'pushTower';
    case 'DEFEND': return 'defend';
    case 'ADVANCE': return 'advance';
    case 'JUNGLE': return 'jungleBeh';
  }
  return null;
}

// 每0.5秒一次的目标评分
function scoreTarget(u, tgt, behavior) {
  const isTower = (tgt.type === undefined);
  const dist = Math.hypot(tgt.x-u.x, tgt.y-u.y);
  let s = 0;
  if (!isTower) {
    const thp = hpDec(tgt), pct = thp/tgt.maxHp;
    if (predictNextHit(u,tgt) >= thp) s += AI_PARAMS.scoreKillable;   // 能击杀
    s += (1-pct) * AI_PARAMS.scoreLowHpMax;                              // 血越少越优先
    s += tgt.isHero ? AI_PARAMS.scoreHero : AI_PARAMS.scoreMinion;       // 类型分
    s += AI_PARAMS.scoreBounty;                                          // 赏金
  } else {
    s += AI_PARAMS.scoreTower;
    if (behavior==='PUSH_TOWER' || isSiegeUnit(u)) s += AI_PARAMS.scoreTowerWithWave;
  }
  s += AI_PARAMS.scoreProxMax * (1 - Math.min(1, dist/AI_PARAMS.maxSearchRange)); // 距离
  if (towerThreatAt(u, tgt.x, tgt.y) <= 0) s += AI_PARAMS.scoreSafe;    // 路径安全
  let allyFocus = 0;
  // allyFocus 读 currentTarget：这是渲染/战斗派生的实时字段，不属 aiStateQueue 五字段，
  // 保持实时读取可避免 v14.74a 在 3_13 出现 cap 僵持；队列字段本身仍走帧初快照。
  roster0F().forEach(o => { if (o.side===u.side && o.isHero && o.currentTarget===tgt) allyFocus++; });
  if (allyFocus>0) s += AI_PARAMS.scoreAllyFocus;
  return s;
}

// 按行为选目标
function chooseTarget(u, ctx, behavior) {
  if (behavior==='RETREAT_BASE') return null;
  // v14.52 野蛮人英雄「转身补刀」：附近有可斩杀/低血目标就优先补掉 → 立刻触发狂暴
  // 原来英雄走的是 chooseTarget/applyHeroBehavior，simpleCombatMove 里那段
  // "野蛮人优先<15%血目标"对英雄完全无效，导致野蛮人在场也不打小兵、0 击杀 0 狂暴。
  if (u.type==='barbarian' && u.execute) {
    let bestE=null, bestPri=-1, bestHp=Infinity;
    for (const o of roster0F()) {
      if (o.side===u.side || o.hp<=0 || o.isTower) continue;
      const d = Math.hypot(o.x-u.x, o.y-u.y);
      const f = hpDec(o)/(o.maxHp||1);
      const isMin = o.type==='minion';
      let pri = -1;
      if (f < (u.execute||0.05) && d <= 600) pri = 4;          // 斩杀线：最优先
      else if (isMin && d <= 700) pri = 3;                      // 视野内小兵：就吃兵
      else if (f <= 0.25 && d <= 500) pri = 2;                  // 残血目标：可补刀
      if (pri < 0) continue;
      if (!bestE || selBetter(u, o, bestE, pri * 1e6 - hpDec(o), bestPri * 1e6 - bestHp)) {
        bestPri = pri; bestHp = hpDec(o); bestE = o;
      }
    }
    // 粘性目标：已经在打的小兵/残血别被 0.5s 重选甩掉（原来刚逼近射程就被换成远处目标，永远差最后 20px）
    const curT = aiTargetNow(u);
    if (bestPri < 4 && curT && curT.hp>0 && curT.side!==u.side && !curT.isTower
        && Math.hypot(curT.x-u.x, curT.y-u.y) <= 700
        && (curT.type==='minion' || hpDec(curT)/(curT.maxHp||1) <= 0.25)) return curT;
    if (bestE) return bestE;
  }
  // v14.42 打野：只挑野怪，全图取最近的（不能沿用 maxSearchRange=900 的敌人池，
  // 否则"打分说可打(2400内)"但"目标池说没有(900外)"→ 英雄站在兵线上发呆、永远打不到野）
  if (behavior==='JUNGLE') {
    let bestJ=null, bjD=Infinity;
    (game.camps||[]).forEach(c => {
      const m = c.unit;
      if (!c.alive || !m || m.hp <= 0) return;
      const d = Math.hypot(m.x-u.x, m.y-u.y);
      if (!bestJ || selBetter(u, m, bestJ, -d, -bjD)) { bjD = d; bestJ = m; }
    });
    return bestJ;
  }
  // 重构B硬锁塔：PUSH_TOWER且有兵线 → 直接选被推的塔，跳过小兵/英雄竞争
  if (behavior==='PUSH_TOWER') {
    const pi = findPushingTower(u);
    let tgtTower = null;
    if (pi) tgtTower = pi.t;
    else if (ctx.allyMinions.length>=AI_PARAMS.pushTowerMinions || isSiegeUnit(u)) {
      let bd=Infinity;
      game.towers.forEach(t => {
        if (t.side===u.side || !t.alive) return;
        const d = Math.hypot(t.x-u.x, t.y-u.y);
        if (!tgtTower || selBetter(u, t, tgtTower, -d, -bd)) { bd = d; tgtTower = t; }
      });
    }
    if (tgtTower) {
      // R17：先清兵再锁塔——仅当塔前敌方小兵≥我方波次（我方波次将被清光）时，快速清敌兵让我方波次存活扛塔
      const enemSide = u.side==='my'?'enemy':'my';
      let enemyMinionsNear = [], allyMinionsNear = 0;
      roster0F().forEach(o => {
        if (!o.isHero && o.hp>0 && Math.hypot(o.x-tgtTower.x,o.y-tgtTower.y) < tgtTower.range+AI_PARAMS.pushClearMargin) {
          if (o.side===enemSide) enemyMinionsNear.push(o);
          else allyMinionsNear++;
        }
      });
      if (enemyMinionsNear.length >= Math.max(AI_PARAMS.pushClearMinions, allyMinionsNear)) {
        // 选血最低的敌兵快速清掉（补刀/清兵最后一击计入补刀）
        let low=null;
        enemyMinionsNear.forEach(o=>{ if(!low||hpDec(o)<hpDec(low)) low=o; });
        if (low) return low;
      }
      return tgtTower;
    }
  }
  let pool = null;
  if (behavior==='LAST_HIT') {
    pool = ctx.enemyMinions.map(e=>e.o);
    // v14.15 反补：己方小兵血量<50% 且敌方英雄在附近（对方可能补到）时才去补掉它
    if (COUNTER_P.enableDeny) {
      for (const e of ctx.allyMinions) {
        const m = e.o;
        if (m.type !== 'minion' || m.hp <= 0) continue;
        if (m.hp / m.maxHp > COUNTER_P.denyHpPct) continue;
        let foeNear = false;
        for (const o of roster0F()) {
          if (o.isHero && o.side !== u.side && o.hp > 0 && Math.hypot(o.x-m.x, o.y-m.y) < COUNTER_P.denyRange) { foeNear = true; break; }
        }
        if (foeNear) pool.push(m);
      }
    }
  }
  else if (behavior==='FOCUS_HERO') pool = ctx.enemyHeroes.length ? ctx.enemyHeroes.map(e=>e.o) : ctx.myEnemies.map(e=>e.o);
  else pool = ctx.myEnemies.map(e=>e.o);
  // v14.65b：全序比较器（分数降序 → 镜像距离升序 → 稳定键升序 → 键派生随机），彻底摆脱数组顺序
  if (game._mvTrace && u.type==='paladin' && game.time > 195.9 && game.time < 196.5) {
    console.error('POOLD', +game.time.toFixed(1), 'side=' + u.side, 'u=' + simMirrorKey(u), 'beh=' + behavior,
      'pool=[' + pool.map(t => simMirrorKey(t) + '|' + selKeyOf(t) + '|hp' + Math.round(t.hp) + '|s' + Math.round(scoreTarget(u, t, behavior))).join(' ; ') + ']');
  }
  if (game._mvTrace && (u.type==='paladin' || u.type==='fighter') && game.time > (game._aivalA||106.2) && game.time < (game._aivalB||106.4)) {
    const rk = (o) => (o._ref===undefined?'-':o._ref);
    const en = (ctx.enemyHeroes.map(e=>e.o)).concat(ctx.enemyMinions.map(e=>e.o));
    console.error('AIVAL', +game.time.toFixed(1), u.side + '#' + u.type + 'r' + rk(u),
      'orderIdx=' + game.units.indexOf(u), 'beh=' + behavior,
      'st=' + (u._aiState||'-') + '/0F=' + (u._aiState0F||'-'),
      'tgt0F=' + (u._aiTarget0F ? (u._aiTarget0F._ref===undefined?(u._aiTarget0F.type||'?')+'#0' : (u._aiTarget0F.side||'?')+'#'+(u._aiTarget0F._ref===undefined?'0':u._aiTarget0F._ref)) : 'null'),
      'tgtNow=' + (u._aiTarget ? ((u._aiTarget._ref===undefined?(u._aiTarget.type||'?')+'#0' : (u._aiTarget.side||'?')+'#'+(u._aiTarget._ref===undefined?'0':u._aiTarget._ref))) : 'null'),
      'poolN=' + pool.length,
      'pool=[' + pool.map(t => (t.side||'?') + '#' + rk(t) + '/' + (t.type||'?') + ':sk=' + selKeyOf(t)
         + ':s=' + Math.round(scoreTarget(u,t,behavior))
         + ':hp=' + Math.round(t.hp) + '/0F' + Math.round(t._hp0F===undefined?t.hp:t._hp0F)
         + ':dx=' + Math.round((t._x0F===undefined?t.x:t._x0F) - (u._x0F===undefined?u.x:u._x0F))
         + ':dxN=' + Math.round(t.x - u.x)).join(' ; ') + ']',
      'shield=' + (+((u.shield||0)).toFixed(1)) + ' shT=' + (+((u.shieldT||0)).toFixed(1)) + ' shCD=' + (+((u.shieldCD||0)).toFixed(1)) + ' sw=' + (u.shieldWall||0),
      'enH=[' + ctx.enemyHeroes.map(e => (e.o.side||'?') + '#' + rk(e.o) + ':' + (e.o._aiState||'-') + '/0F' + (e.o._aiState0F||'-')).join(',') + ']');
  }
  const _poolPick = selPickBest(u, pool, t => scoreTarget(u, t, behavior));
  if (game && globalThis.__MVP && u.type === 'rocket' && game.time > 237.15 && game.time < 237.25) {
    console.error('MVPPOOL', +game.time.toFixed(2), u.side, 'beh=' + behavior, 'ux=' + u.x.toFixed(1), 'uy=' + u.y.toFixed(1),
      'pool=' + pool.map(t => (t.side || '?') + '/' + (t.type || 'T') + ':x' + t.x.toFixed(1) + ',y' + (t.y === undefined ? '-' : t.y.toFixed(1))
        + ':hp' + Math.round(t.hp) + ':s' + scoreTarget(u, t, behavior).toFixed(2) + ':k' + selKeyOf(t)).join(' | '),
      'pick=' + (_poolPick.t ? (_poolPick.t.side + '/' + (_poolPick.t.type || 'T') + '@' + _poolPick.t.x.toFixed(1)) : 'null') + ' s=' + _poolPick.s.toFixed(2));
  }
  let best = _poolPick.t, bestS = _poolPick.s;
  if (game._mvTrace && (u.type==='paladin'||u.type==='fighter') && game.time > (game._stvA||106.15) && game.time < (game._stvB||106.35)) {
    const rkf = (o) => o ? ((o.side||'?') + '#' + (o._ref===undefined?'-':o._ref) + '/' + (o.type||'T')) : 'null';
    const top = [...pool].sort((a,b)=>scoreTarget(u,b,behavior)-scoreTarget(u,a,behavior)).slice(0,4)
      .map(t => rkf(t) + ':s' + Math.round(scoreTarget(u,t,behavior)) + ':k' + selKeyOf(t) + ':hp' + Math.round(t.hp) + '/0F' + Math.round(t._hp0F===undefined?t.hp:t._hp0F)).join(' | ');
    console.error('ATKSEL', +game.time.toFixed(2), u.side + '#' + u.type + 'r' + (u._ref===undefined?'-':u._ref),
      'beh=' + behavior, 'oldTgt=' + rkf(u._aiTarget), 'old0F=' + rkf(u._aiTarget0F),
      'PICK=' + rkf(_poolPick.t) + '(' + Math.round(bestS) + ')', 'top=[' + top + ']');
  }
  // 推塔/推进时，有兵线才加入塔目标
  if (behavior==='PUSH_TOWER' || behavior==='ADVANCE' || behavior==='DEFEND') {
    const waveOk = ctx.allyMinions.length>=AI_PARAMS.pushTowerMinions || isSiegeUnit(u);
    if (behavior!=='DEFEND' && waveOk) {
      // v14.17 补刀优先：射程内有"这一刀必死"的敌方小兵时，推塔不再锁塔
      // （原来无条件 +60 锁塔，正是英雄"看着残血兵被别人补掉还继续砍塔"的直接原因）
      const canLastHit = ctx.enemyMinions.some(e => e.d <= u.range*AI_PARAMS.lastHitRangeMul && predictNextHit(u, e.o) >= e.o.hp);
      const _towerPick = selPickBest(u, game.towers.filter(t => t.side !== u.side && t.alive), t => {
        let s = scoreTarget(u, t, behavior);
        if (behavior === 'PUSH_TOWER' && !canLastHit) s += 60; // 没有必杀兵时才锁塔
        return s;
      });
      const bestTower = _towerPick.t, btS = _towerPick.s;
      if (bestTower && btS>bestS) { best=bestTower; bestS=btS; }
    }
  }
  return best;
}

// 全局战力优势度：存活英雄总等级+数量 之差（正=我方占优；经济优势=双方差距拉开）
function powerAdvantage(u) {
  let myP = 0, enP = 0;
  game.units.forEach(o => {
    if (!o.isHero || o.hp<=0) return;
    const p = (o.level || 1) + 4; // 每个存活英雄基础4分，再叠等级
    if (o.side===u.side) myP += p; else enP += p;
  });
  return myP - enP;
}

// 行为打分
function behaviorScores(u, ctx) {
  const hpPct = hpDec(u)/u.maxHp;
  const melee = isMeleeUnit(u);
  const adv = powerAdvantage(u);          // 全局战力优势度（正=我方占优）
  const scores = {};
  // 1. RETREAT_BASE
  let ret = 0;
  const retLine = melee ? AI_PARAMS.retreatMeleePct : AI_PARAMS.retreatRangedPct;
  if (hpPct < AI_PARAMS.retreatLowHeroPct && ctx.enemyHeroes.length>0) ret = 100;
  else if (hpPct < retLine) ret = 60 + (1 - hpPct/retLine)*30;
  else if (hpPct < AI_PARAMS.retreatHit2Pct && ctx.aggro>=2) ret = 55;
  if (hpPct > AI_PARAMS.retreatHealReturnPct) ret = Math.min(ret, 10); // 血满了不再撤
  scores.RETREAT_BASE = ret;
  // 2. LAST_HIT / 在线刷兵（重构A：放宽为低血即打，不必一击必杀）
  {
    const isSiege = isSiegeUnit(u);
    const threshold = isSiege ? AI_PARAMS.lastHitSiegePct : AI_PARAMS.lastHitNormalPct;
    const reach = u.range * AI_PARAMS.lastHitRangeMul;
    let best = 0;
    ctx.enemyMinions.forEach(e => {
      const m = e.o;
      if (e.d > reach) return;
      let s = 0, mh = hpDec(m);
      if (mh/m.maxHp <= threshold) {
        // 低血即打（刷兵+抢最后一击）；能一击必杀额外加分
        // v14.14 实测：改成"只打确定致死的兵"会让英雄离开兵线，经验（按击杀点1500内平分）反而少拿 → 已回退
        s = AI_PARAMS.lastHitScoreBase + (1 - mh/m.maxHp)*40;
        if (predictNextHit(u,m) >= mh) s += 20;
      } else {
        // v14.18 清兵不再受"优势期"门控：只要兵在射程内就清（原来优势期满血/七成血兵一律不打，
        // 英雄只能去推塔，补刀机会全让给守方的英雄）
        s = AI_PARAMS.advFarmScore;
      }
      best = Math.max(best, s);
    });
    scores.LAST_HIT = best;
  }
  // 3. FOCUS_HERO
  {
    let best = 0;
    ctx.enemyHeroes.forEach(e => {
      if (e.d > u.range*AI_PARAMS.focusHeroRangeMul*2.5) return;
      const h = e.o, pct = hpDec(h)/h.maxHp;
      let s = 0;
      if (pct < AI_PARAMS.executeHeroPct) s = 78;                       // 极残斩杀（可越塔）
      else if (pct < AI_PARAMS.gankLowHpPct && ctx.allyHeroes.length>=AI_PARAMS.gankNeedAllies) s = 85; // 低血集火
      else if (pct < 0.18 && e.d < u.range*2.8) s = 66;                 // 近身残血单收割
      else if (isHighThreatHero(h)) s = 35;                             // 高威胁(弓/法)
      if (isEnemyCarry(h, u.side)) s += COUNTER_P.carryBonus;           // 全局观：优先压制敌方核心
      // 优势趁胜追击：我方整体明显占优 → 压制/驱赶敌方英雄（破坏对方经济）
      if (adv >= AI_PARAMS.advPushThreshold && hpPct > 0.55 && ctx.allyHeroes.length >= ctx.enemyHeroes.length) {
        s = Math.max(s, AI_PARAMS.advHeroKillScore);
      }
      best = Math.max(best, s);
    });
    scores.FOCUS_HERO = best;
  }
  // 4. TEAM_FIGHT
  scores.TEAM_FIGHT = (ctx.allyHeroes.length>=AI_PARAMS.teamFightAllies && ctx.myEnemies.length>=AI_PARAMS.teamFightEnemies) ? 45 : 0;
  // 5. PUSH_TOWER（有兵线+队友时整体压上，打破战线僵持）
  {
    let s = 0;
    // 全局推塔信号：任一敌方塔下≥3兵线 → 附近英雄压向该塔（兵线安全规则已保护）
    const pushInfo = findPushingTower(u);
    if (pushInfo && pushInfo.d < 1600 && hpPct > AI_PARAMS.pushTowerHpPct) {
      s = isSiegeUnit(u) ? 95 : 90;
    }
    // 团灭雪球：≥2敌方英雄阵亡/复活中 → 全部存活英雄强推最近敌方塔
    if (enemyDeadHeroCount(u.side)>=2 && hpPct>AI_PARAMS.pushTowerHpPct) {
      s = Math.max(s, 95);
    }
    // 优势门控：我方整体明显占优 → 趁胜推进/推塔（打破僵持滚雪球）
    if (adv >= AI_PARAMS.advPushThreshold && hpPct > AI_PARAMS.pushTowerHpPct) {
      s = Math.max(s, AI_PARAMS.advTowerPushScore);
    }
    // v14.18 补兵第一优先级：身边(1200内)有敌方小兵时不推塔
    // 理由：破塔只有 120~200 金，一个兵 20~30 金，补三四个兵就顶一座塔，
    //       而且清兵是随时有的稳定收入，推塔要冒风险还要离开兵线
    if (s > 0) {
      let nearestM = Infinity;
      ctx.enemyMinions.forEach(e => { if (e.d < nearestM) nearestM = e.d; });
      if (nearestM < AI_PARAMS.pushMinionCrowdRange) s = Math.min(s, 45);
    }
    // v14.17 分带轮转：最多 pushTowerMaxHeroes 名英雄同时推塔，其余留在兵线补刀
    // （原来"优势门控"让全队一起推塔，导致推塔方英雄集体离开兵线、补刀长期被守方吃掉）
    if (s > 0) {
      let pushingAllies = 0;
      game.units.forEach(o => {
        if (o !== u && o.isHero && o.side === u.side && o.hp > 0 && (o._aiState0F === undefined ? o._aiState : o._aiState0F) === 'PUSH_TOWER') pushingAllies++;
      });
      if (pushingAllies >= AI_PARAMS.pushTowerMaxHeroes) s = Math.min(s, 40);
    }
    if (ctx.allyMinions.length >= AI_PARAMS.pushTowerMinions && hpPct < AI_PARAMS.pushTowerHpPct) s = 0; // 残血不推
    else if (s===0 && ctx.allyMinions.length >= AI_PARAMS.pushTowerMinions) {
      if (isSiegeUnit(u)) s = 95;
      else s = 55;
      if (ctx.enemyHeroes.length > ctx.allyHeroes.length) s = Math.min(s, 40);
    }
    scores.PUSH_TOWER = s;
  }
  // 6. DEFEND（仅当敌方逼近己方基地/最后防线才回防，避免战线锁死）
  {
    const ownBaseX = u.side==='my' ? MY_BASE_X : EN_BASE_X;
    let baseThreat = 0;
    ctx.myEnemies.forEach(e => { if (Math.abs(e.o.x - ownBaseX) < 800) baseThreat++; });
    const ownHalf = (u.side==='my') ? u.x < WORLD_W/2 : u.x > WORLD_W/2;
    let s = 0;
    if (baseThreat>=2) s = 65;                 // 敌人压到基地前才回防
    else if (ownHalf && ctx.enemyHeroes.length > ctx.allyHeroes.length+1) s = 30;
    // v14.24 我方塔前兵线堆积 → 回防清线（原来 DEFEND 只看"基地方圆800"，堆在塔前的兵线根本没人管）
    // 这是补刀经济差的直接源头：敌方兵堆在我方塔前，敌方英雄在旁边慢慢补，我方英雄全在前场推塔
    let towerCrowd = 0;
    game.towers.forEach(t => {
      if (t.side !== u.side || !t.alive) return;
      game.units.forEach(o => {
        if (o.side !== u.side && o.type === 'minion' && o.hp > 0
            && Math.hypot(o.x - t.x, o.y - t.y) < t.range * 1.8) towerCrowd++;
      });
    });
    if (towerCrowd >= 3) s = Math.max(s, 96);  // 高于推塔 90~95，先清自家塔前的兵
    scores.DEFEND = s;
  }
  // 7. ADVANCE 默认
  scores.ADVANCE = 20;
  // v14.6 全局战略层：把战术分数乘上战略意图（止损 / 集中 / 换塔）
  const st = game.strategy && game.strategy[u.side];
  if (st) {
    if (st.mode === 'FOCUS') {
      if (u.lane === st.focusLane) { scores.ADVANCE += 18; scores.PUSH_TOWER += 12; }
      else { scores.RETREAT_BASE = Math.max(scores.RETREAT_BASE, 22); scores.PUSH_TOWER = Math.min(scores.PUSH_TOWER, 30); }
    } else if (st.mode === 'TRADE') {
      if (u.lane === st.weakLane) { scores.RETREAT_BASE = Math.max(scores.RETREAT_BASE, 48); scores.PUSH_TOWER = Math.min(scores.PUSH_TOWER, 15); }
      if (u.lane === st.focusLane) { scores.PUSH_TOWER += 14; scores.ADVANCE += 10; }
    } else if (st.mode === 'CONSOLIDATE') {
      // v14.34 收缩止损不再"全队放弃推塔"：那是死亡螺旋（劣势判定→全队挂机挨打→更劣势）
      // 业界做法（LOL/DotA）：劣势方守家 + 留一路分带施压。这里 focusLane 的英雄负责分带，其余回防
      scores.DEFEND += 18;
      if (u.lane === st.focusLane) {
        scores.ADVANCE = Math.max(scores.ADVANCE, 30);
        scores.PUSH_TOWER = Math.max(scores.PUSH_TOWER, 34);
      } else {
        scores.PUSH_TOWER = Math.min(scores.PUSH_TOWER, 18);
        scores.ADVANCE = Math.min(scores.ADVANCE, 26);
      }
    } else if (st.mode === 'BALANCED' && u.lane === st.focusLane && st.p[st.focusLane] > 0.1) {
      scores.ADVANCE += 6;
    }
  }
  // 9. JUNGLE（v14.42 野区野怪）：英雄没 buff、血够、附近有活营地时去刷
  // 分值刻意压在补刀(80)/推塔(90)/守家(96)之下 —— 野区只吃"没事可做"的空档，
  // 不能变成全队放假去打野（那是王者里最典型的"打野把人打没了"）
  {
    let j = 0;
    const hasBuff = (u.atkBuffT > 0) || (u.atkSpdBuffT > 0);
    if (!hasBuff && hpPct > 0.55) {
      let camp = null, cd = Infinity;
      (game.camps || []).forEach(c => {
        if (!c.alive) return;
        const d = Math.hypot(c.x - u.x, c.y - u.y);
        if (!camp || betterByDist(d, c, cd, camp)) { cd = d; camp = c; }
      });
      if (camp && cd < Math.round(2400*GEO)) {
        j = 76;
        if (cd < Math.round(900*GEO)) j += 8;
        // 真空档：附近 700 内既没有敌人也没有可补刀的己方兵 → 打野就是最优解
        let quiet = true;
        game.units.forEach(o => {
          if (o === u || o.hp <= 0) return;
          if (o.side === u.side) return;
          if (Math.hypot(o.x - u.x, o.y - u.y) < 700*GEO) quiet = false;
        });
        if (quiet) j += 14;
        // 同队已经有人在刷这片营地 → 减半，避免扎堆
        let mates = 0;
        game.units.forEach(o => {
          if (o.isHero && o.side === u.side && o !== u && o.hp > 0
              && Math.hypot(o.x - camp.x, o.y - camp.y) < 500*GEO) mates++;
        });
        if (mates >= 1) j *= 0.5;
        // 己方塔前被打崩（3 个以上敌兵压塔那档）时绝不去打野
        if ((scores.DEFEND || 0) >= 90) j = 0;
      }
    }
    scores.JUNGLE = j;
  }
  return scores;
}

// 收集英雄周边上下文
// v14.67h：帧内遍历统一走帧初 roster（spawn 出来的单位本帧不进入，死亡单位靠 hp<=0 判活跳过）
function roster0F() { return game._roster0F || game.units; }
// v14.67i：出生帧保护（A 方案，双向）——帧内新生成单位本帧不参战、不可被选中/伤害/波及
function isTargetable0F(u) { return !!u && !u._dead && !u._pending && !(u.hp <= 0); }
function markPending(u) {
  // v14.67i 硬纪律：打标必须可验证——传进来不是对象（典型：game.units.push() 返回的长度）立即报警
  if (!u || typeof u !== 'object') {
    console.error('MARKPEND_BAD', typeof u, String(u));
    game._markBad = (game._markBad || 0) + 1;   // 该局标 INVALID_RUN，不计入统计
    return u;
  }
  if (u.type === 'skeleton' || u.type === 'golem' || u.type === 'minion') {
    u._pending = true;
    game._markCnt = (game._markCnt || 0) + 1;
    game._markLast = u.type;
  }
  return u;
}
function aiContext(u) {
  const myEnemies=[], myAllies=[], jungleTargets=[];
  roster0F().forEach(o => {
    if (o._pending || o.hp<=0 || stF0(o,'iceBlock')>0) {
      if (game._mvTrace && o.type==='crossbow' && game.time > 184.7 && game.time < 185.0) {
        console.error('CTXSKIP', +game.time.toFixed(1), 'viewer=' + u.side + '#' + u.type, 'o=' + o.side + '#crossbow',
          'sk=' + simMirrorKey(o), 'hp=' + Math.round(o.hp) + '/hp0=' + Math.round(o._hp0F===undefined?o.hp:o._hp0F),
          'iceBlock=' + (+(((o.st&&o.st.iceBlock)||0)).toFixed(2)), 'alive=' + o.alive);
      }
      return;
    }
    const d = Math.hypot(o.x-u.x, o.y-u.y);
    if (game._mvTrace && u.type==='musketeer' && o.type==='crossbow' && game.time > 184.6 && game.time < 185.1) {
      const df = Math.hypot((o._x0F===undefined?o.x:o._x0F)-(u._x0F===undefined?u.x:u._x0F), (o._y0F===undefined?o.y:o._y0F)-(u._y0F===undefined?u.y:u._y0F));
      console.error('CTXD', +game.time.toFixed(1), 'viewer=' + u.side, 'uX0=' + Math.round(u._x0F===undefined?u.x:u._x0F),
        'oX0=' + Math.round(o._x0F===undefined?o.x:o._x0F), 'd=' + d.toFixed(2), 'dF=' + df.toFixed(2), 'max=' + AI_PARAMS.maxSearchRange);
    }
    if (d > AI_PARAMS.maxSearchRange) return;
    if (o.isMonster) { jungleTargets.push({o,d}); return; }
    if (o.side!==u.side) myEnemies.push({o,d});
    else if (o!==u) myAllies.push({o,d});
  });
  let aggro = 0;
  myEnemies.forEach(e => { if (e.d < u.range*2.5) aggro++; });
  return {
    myEnemies, myAllies, aggro, jungleTargets,
    enemyHeroes: myEnemies.filter(e=>e.o.isHero),
    allyHeroes: myAllies.filter(a=>a.o.isHero),
    allyMinions: myAllies.filter(a=>a.o.type==='minion'),
    enemyMinions: myEnemies.filter(e=>e.o.type==='minion')
  };
}

