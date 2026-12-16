// ============ 更新 =====
function updateUnits(game, dt) {
  // v14.65 对称：帧初目标快照（全屏随机类技能只能从这一份镜像同一的候选集里选）
  if (game._simRes) {
    { let _im = 0, _ie = 0; for (const u of game.units) { if (u._mir === undefined) u._mir = (u.side === 'enemy') ? (_ie++) : (_im++); else { if (u.side === 'enemy') _ie++; else _im++; } } } // v14.66l 镜像身份：按本方创建序编号（与坐标无关）
    game._frAllowed = true; // 快照阶段读实时是允许的
    for (const u of game.units) { if (game._frOn) frWrap(u); u._aiRT0 = u._aiRetargetTimer; u._hp0F = u.hp; u._x0F = u.x; u._y0F = u.y; u._slow0F = (u.st && u.st.slow) || 0; u._stun0F = (u.st && u.st.stun) || 0;
          u._st0F = { hp:(u.hp||0), stun:(u.st&&u.st.stun)||0, iceBlock:(u.st&&u.st.iceBlock)||0, vulnerable:(u.st&&u.st.vulnerable)||0, armorReduceT:(u.st&&u.st.armorReduceT)||0, dodge:(u.dodge||0), flatArmor:(u.flatArmor||0), shield:(u.shield||0), holyShieldT:(u.holyShieldT||0) }; u._mvSumX = 0; u._mvSumY = 0; u._mvSetFlag = false; u._aiState0F = u._aiState; u._aiStateTimer0F = u._aiStateTimer; u._aiTarget0F = u._aiTarget; u._aiRetargetTimer0F = u._aiRetargetTimer; u._aiStatePend = undefined; u._aiStateTimerPend = undefined; u._aiTargetPend = undefined; u._aiTargetPendSet = false; u._aiRetargetTimerPend = undefined; u._armorExpiredF = false; u._xPrev = (u._x0F === undefined ? u.x : u._x0F); u._yPrev = (u._y0F === undefined ? u.y : u._y0F); } // 帧初值，供 AIT 探针区分"帧初分叉/帧内被改"
    game._frAllowed = false;
    // 归因实验（__D3OFF=timer）：回到改动前的帧初递减位置，DOT 直写
    if (typeof d3Off === 'function' && d3Off('timer')) {
      const _c0 = game._simCollect;
      game._simCollect = false;
      const sl0 = game.units.slice().sort((a, b) => {
        const ka = (typeof selKeyOf === 'function' ? selKeyOf(a) : ''), kb = (typeof selKeyOf === 'function' ? selKeyOf(b) : '');
        return ka < kb ? -1 : (ka > kb ? 1 : 0);
      });
      for (const u of sl0) tickStatusTimers(u, dt);
      game._simCollect = _c0;
    }
    // v14.67h：帧初 roster 快照——帧内 spawn/death 会改 game.units 成员，导致同帧不同单位看到不同名单（140.8 真因）
    game._roster0F = game.units.slice();
    // v14.69i 羁绊帧初整侧重算：两侧同帧、从不可变基底出发、按 simSeedKey 升序（零坐标键，镜像等变）
    if (BOND.enable) {
      game._bond = [bondTable('my', game._roster0F), bondTable('enemy', game._roster0F)];
      const _bl = game._roster0F.slice().sort((a, b) => {
        const ka = simSeedKey(a), kb = simSeedKey(b);
        return ka < kb ? -1 : (ka > kb ? 1 : 0);
      });
      for (const _bu of _bl) recomputeBond(_bu, _bu.side === 'my' ? game._bond[0] : game._bond[1]);
    }
    lhResolve(game);   // v14.69i 补刀意图帧初解析（_roster0F 已就绪、本帧尚无伤害）
    if (typeof v72FrameInit === 'function') v72FrameInit(game);   // v14.72 机制接口（默认全关=no-op）
    game._snapTick = { u: game.units.slice(), t: game.towers.slice() };
    if (typeof assertMirrorId === 'function') assertMirrorId();
    // v14.65d：整帧都是"伤害收集窗口"——任何 simHurt 只入账，帧末统一按 stableKey 排序应用
    game._simTick = (game._simTick || 0) + 1;
    game._simAgg = new Map();
    game._simTear = null;   // 护甲撕裂批内汇总
    game._cntBuf = null;    // 反击候选批内收集
    game._simStSet = null;  // 状态覆盖写入（iceBlock 起头）
    game._simTear = null;   // statusQueue v1：护甲撕裂批内汇总
    game._simShield = null; // statusQueue v1：本帧护盾授予批内汇总
    game._timerEv = null;   // timerQueue：本帧到期事件
    game._timerSet = null;  // timerQueue：本帧计时器数值写入
    game._simRngCnt = Object.create(null);
    // v14.66l：RNG 消耗对称自查——上一帧各 key 的两侧调用次数必须相同，首个不一致即报警
    if (game._mvTrace && game._simRngBySide) {
      const A = game._simRngBySide.my || {}, B = game._simRngBySide.enemy || {};
      const ks = new Set(Object.keys(A).concat(Object.keys(B)));
      let bad = 0; const heads = [];
      for (const k of ks) {
        const a = A[k] || 0, b = B[k] || 0;
        if (a !== b) { bad++; if (heads.length < 6) heads.push(k + ' my=' + a + ' en=' + b); }
      }
      if (bad) console.error('RNGMISM', +game.time.toFixed(1), 'bad=' + bad, heads.join(' ; '));
    }
    game._simRngBySide = { my: Object.create(null), enemy: Object.create(null) };
    game._simCollect = true;
    // v14.74a timerQueue：帧初只读快照之后，按稳定键统一递减；DOT 伤害入 hpQueue 批内结算，
    // 到期恢复只登记事件，由 simSettle 在批末与 statusQueue 同批提交。
    {
      if (!(typeof d3Off === 'function' && d3Off('timer'))) {
        const sl = game.units.slice().sort((a, b) => {
          const ka = (typeof selKeyOf === 'function' ? selKeyOf(a) : ''), kb = (typeof selKeyOf === 'function' ? selKeyOf(b) : '');
          return ka < kb ? -1 : (ka > kb ? 1 : 0);
        });
        for (const u of sl) tickStatusTimers(u, dt);
      }
    }
  }
  // v14.36 帧内攻击批次：本帧的攻击先记下来，等所有单位都决策完再统一结算
  game._dmgBatch = [];
  // 单位更新（v14.63：逐帧交替遍历方向，作为默认行为）
  // 真因：数组顺序=创建顺序=我方先建，先处理的一方先锁目标/先移动，同帧内形成先手特权，
  // 镜像同阵容实测我方 65%~76% 胜率（应 50%）。逐帧交替可把先手特权在时间轴上抹平。
  game._updFrame = ((game._updFrame || 0) + 1) % 2;
  // v14.65：S1 已把"谁先结算"的偏置消掉，遍历方向不必再交替（交替本身会让镜像局逐帧不一致）
  const _revise = game._revFixed || (!game._simRes && game._updFrame === 1);
  let _updList = _revise ? game.units.slice().reverse() : game.units;
  if (game._hashFixed) {
    // 与阵营/创建顺序完全无关的确定序（键只依赖坐标，双方单位混排）
    _updList = game.units.slice().sort((a, b) =>
      (((a.x * 31 + a.y * 17) | 0) % 997) - (((b.x * 31 + b.y * 17) | 0) % 997));
  }
  _updList.forEach(u => {
    if (u._pending) return;   // v14.67i 出生帧不参战（双向保护）
    // v14.67j 机制指标：追击/交战时间占比（无 RNG、无写入，纯统计）
    if (game._mch && !u._dead && u._aiTarget && u._aiTarget.hp > 0) {
      const k = u.type || 'tower';
      const rr = ((UNIT_TYPES[u.type] && UNIT_TYPES[u.type].range) || 100) * SCALE;
      const dd = Math.hypot(u._aiTarget.x - u.x, u._aiTarget.y - u.y);
      if (game._mchTrace) {
        if (dd <= rr && u._firstInRangeT === undefined) u._firstInRangeT = +game.time.toFixed(2);
        if (u._minD === undefined || dd < u._minD) u._minD = Math.round(dd);
      }
      if (dd > rr * 1.05) game._mch.chase[k] = (game._mch.chase[k] || 0) + dt;
      else game._mch.fight[k] = (game._mch.fight[k] || 0) + dt;
    }
    currentLogSide = u.side || 'neutral';
    if (u.isMonster) { monsterTick(u, dt); return; }
    if (u.shieldT && u.shieldT>0) { u.shieldT-=dt; if (u.shieldT<=0) u.shield=0; }
    // v13.17: 击退冲量位移（平滑衰减，非瞬移）+ 受击闪白计时
    if (u._kbV) {
      mvAdd(u, u._kbV * dt, 0);
      const f = Math.max(0, 1 - (u._kbFriction||5) * dt);
      u._kbV *= f;
      if (Math.abs(u._kbV) < 15) u._kbV = 0;
    }
    if (u._hitFlash && u._hitFlash > 0) u._hitFlash -= dt;
    // 特斯拉电圈：身边50范围每秒20伤害（经过护甲计算，每秒打印一次日志）
    if (u.electricField>0) {
      u._efTimer = (u._efTimer||0) + dt;
      if (u._efTimer >= 1.0) {
        u._efTimer = 0;
        let efHits = 0;
        const efList = [];
        game.units.forEach(o => {
          if (o.side!==u.side && o.hp>0 && Math.hypot(o.x-u.x, o.y-u.y)<50*SCALE) { efList.push(o); efHits++; }
        });
        queueDmgList(u, efList, () => u.electricField, null);
        if (efHits>0) {
          const uName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
          pushCombatLog(`⚡${uName} 电磁力场生效！${efHits}个目标受到${u.electricField}伤害`);
        }
      }
    }
    // 圣骑士低血爆发回血：血量<50%时CD10秒回50%血
    if (u.holyHeal) {
      if (u.holyHealCD>0) u.holyHealCD-=dt;
      else if (u.hp < u.maxHp*0.5) {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp*0.25); u.holyHealCD=15;
        const uName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
        pushCombatLog(`✨${uName} 触发圣光回血！恢复25%生命`);
      }
    }
    // 暗火法：每5秒召唤小骷髅，血量随法师等级成长
    if (u.summonSkeleton>0) {
      u.skeletonTimer -= dt;
      if (u.skeletonTimer<=0) {
        u.skeletonTimer = u.summonSkeleton;
        const skelCount = game.units.filter(o => o.side===u.side && o.type==='skeleton' && o.master===u).length;
        if (skelCount >= 3) return;
        const skelMul = Math.pow(1.15, (u.level||1)-1);
        const skelHp = Math.round(100 * skelMul);
        game.units.push({
          x:u.x - 15*u.dir, y:u.y + (((((game._skelSeq = game._skelSeq || {my:0,enemy:0})[u.side]++) % 5) - 2) / 2) * 10, lane:u.lane, side:u.side, type:'skeleton',
          dir:u.dir, level:u.level||1, atkType:'normal', armorType:'unarmored', master:u,
          hp:skelHp, maxHp:skelHp, atk:Math.round(4*skelMul), atkSpeed:1.0, range:15, speed:60, atkTimer:0,
          currentTarget:null, targetSwitchTimer:0, firstAttackDone:true, st:{}
        }); markPending(game.units[game.units.length-1]);
        if (game && globalThis.__MVP && game.time > 200 && game.time < 240) {
          const _s = game.units[game.units.length - 1];
          console.error('MVPS', +game.time.toFixed(2), u.side, 'mx=' + u.x.toFixed(1), 'mdir=' + u.dir,
            'sx=' + _s.x.toFixed(1), 'sy=' + _s.y.toFixed(1), 'mhp=' + Math.round(u.hp));
        }
        const uName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
        pushCombatLog(`💀${uName} 召唤了小骷髅！(${skelCount+1}/3)`);
      }
    }
    // 换目标计时
    if (u.targetSwitchTimer>0) u.targetSwitchTimer-=dt;
    // 圣骑士大招CD
    if (u.holyUltCD>0) u.holyUltCD-=dt;
    // 圣骑士被动大招：血量低于15%时触发，回血100%+减伤60%持续2秒
    if (u.ultimate==='holyUlt' && u.hp>0 && u.hp/u.maxHp<0.15 && (!u.holyUltCD || u.holyUltCD<=0)) {
      u.hp = u.maxHp;
      u.holyUltCD = 60;
      u.holyShieldT = 2; // 减伤60%持续2秒
      const uName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
      pushCombatLog(`🛡️${uName} 触发圣光庇护！回满血+减伤60%持续2秒`);
    }
    if (u.holyShieldT>0) u.holyShieldT-=dt;
    if (u.dodgeUltCD>0) u.dodgeUltCD-=dt;
    if (u.reflectMagicCD && u.reflectMagicCD>0) u.reflectMagicCD-=dt;
    if (u.arrowRainCD>0) u.arrowRainCD-=dt;
    // 游侠箭雨波次：每0.5秒一次，共4次
    if (u.arrowRainWaves>0) {
      u.arrowRainWaveTimer = (u.arrowRainWaveTimer||0) - dt;
      if (u.arrowRainWaveTimer<=0) {
        u.arrowRainWaveTimer = 0.5;
        u.arrowRainWaves--;
        game.units.forEach(o => {
          if (o.lane===u.arrowRainLane && o.side!==u.side && o.hp>0 &&
              Math.hypot(o.x-u.arrowRainX, o.y-(LANE_Y[u.arrowRainLane]||360))<150*SCALE) {
            simHurt(o, u.arrowRainDmg, u); // v14.65d 走批次汇总
          }
        });
      }
    }
    if (u.rapidFireCD>0) u.rapidFireCD-=dt;
    if (u.fireBlastCD>0) u.fireBlastCD-=dt;
    if (u.arcaneBlinkCD>0) u.arcaneBlinkCD-=dt;
    if (u.pierceCD>0) u.pierceCD-=dt;
    if (u.blizzardCD>0) u.blizzardCD-=dt;
    if (u.whirlwindCD>0) u.whirlwindCD-=dt;
    if (u.airSlugCD>0) u.airSlugCD-=dt;
    if (u.stunBlastCD>0) u.stunBlastCD-=dt;
    if (u.backJumpCD>0) u.backJumpCD-=dt;
    // 野蛮人旋风斩持续伤害：每0.5秒120%攻击，范围80，持续3秒
    if (u.whirlwindActive>0) {
      u.whirlwindActive -= dt;
      u.whirlwindTick = (u.whirlwindTick||0) - dt;
      if (u.whirlwindTick<=0) {
        u.whirlwindTick = 0.5;
        const wwList = [];
        game.units.forEach(o => {
          if (o.lane===u.lane && o.side!==u.side && o.hp>0 && Math.hypot(o.x-u.x, o.y-u.y)<80*SCALE) wwList.push(o);
        });
        queueDmgList(u, wwList, () => u.atk * 1.2, null);
      }
    }
    // 弓手后跳：敌人近身(<40)时后跳200并定身目标，CD8秒
    if (u.backJump>0 && u.backJumpCD<=0) {
      let nearest = null, nd = Infinity;
      game.units.forEach(o => {
        if (o.lane!==u.lane || o.side===u.side || o.hp<=0) return;
        const d = Math.abs(o.x - u.x);
        if (d < nd && d < 40*SCALE) { nd = d; nearest = o; }
      });
      if (nearest) {
        if (typeof mvAdd === 'function' && !d3Off('pos')) mvAdd(u, -u.dir * 200, 0); else u.x -= u.dir * 200; // 后跳（posQueue 帧末提交）
        if (nearest.st) simStun(nearest, 1.5); // 定身
        u.backJumpCD = 8;
        const uName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
        const tName = UNIT_TYPES[nearest.type] ? UNIT_TYPES[nearest.type].name : (nearest.name||'单位');
        pushCombatLog(`🦘${uName} 后跳躲避！定身 ${tName} 1.5秒`);
        aiStat(u.side==='my'?'my':'enemy','skillCast');
      }
    }
    // 法师回血：攻击时给附近血量最低友方回3%血（在攻击逻辑里触发，这里不做）
    // 格斗家冲锋：200范围内直接冲到敌人面前，CD5秒
    if (u.charge>0 && (u.chargeCD<=0)) {
      let nearest = null, nd = Infinity;
      game.units.forEach(o => {
        if (o.lane!==u.lane || o.side===u.side || o.hp<=0) return;
        const d = Math.abs(o.x - u.x);
        if (d < nd && d < u.charge*SCALE) { nd = d; nearest = o; }
      });
      if (nearest) {
        // 直接冲到敌人面前
        // v14.65w：瞬影步冲锋瞬移同样走 mvSet 帧末提交（原直写 u.x，帧内后者读到已冲锋坐标）
        mvSet(u, nearest.x - 50 * u.dir, u.y);
        u.chargeCD = 5;
        const uName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
        pushCombatLog(`💨${uName} 瞬影步冲锋！`);
        aiStat(u.side==='my'?'my':'enemy','skillCast');
      }
    }
    if (u.chargeCD>0) u.chargeCD-=dt;
    // 奥法大招：濒死时无敌1秒，传送回基地，回20%血（CD60秒）
    if (u.ultimate==='arcaneBlink' && u.hp>0 && u.hp < u.maxHp*0.15 && (!u.arcaneBlinkCD || u.arcaneBlinkCD<=0)) {
      u.st.iceBlock = 1;
      // v14.65v：瞬移改为 mvSet 入帧末提交（原来直写 u.x，帧内后面的单位会读到"已传送"的新坐标 → 顺序依赖）
      mvSet(u, u.side==='my' ? (MY_BASE_X - 80) : (EN_BASE_X + 80), u.y);
      u.hp = Math.max(u.hp, u.maxHp*0.20);
      u.arcaneBlinkCD = 60;
      const uName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
      pushCombatLog(`✨${uName} 触发奥术闪现！无敌传送回基地+回20%血`);
    }
    // 火箭炮大招：每20秒发射1枚火箭，全屏随机打击1个目标，造成120%伤害，不占攻击CD
    if (u.type==='rocket' && u.hp>0) {
      if (u.rocketCd===undefined) u.rocketCd=0;
      if (u.rocketCd>0) u.rocketCd-=dt;
      else {
        u.rocketCd = 3 / u.atkSpeed; // 3倍攻击间隔
        // 全屏随机选一个敌方单位（包括防御塔/基地）
        const _uSrc = (game._simRes && game._snapTick) ? game._snapTick.u : game.units;
        const _tSrc = (game._simRes && game._snapTick) ? game._snapTick.t : game.towers;
        // 只对"英雄/塔/基地"类目标开火：小兵、骷髅、傀儡、野怪不入选（否则候选集合随杂兵波动，镜像无法对齐）
        const enemies = _uSrc.filter(o => o.side!==u.side && o.hp>0 && o.isHero);
        const towers = _tSrc.filter(t => t.side!==u.side && t.hp>0);
        const bases = [game.myBase, game.enemyBase].filter(b => b && b.side!==u.side && b.hp>0);
        const allTargets = [...enemies, ...towers, ...bases];
        if (allTargets.length>0) {
          // v14.65 对称：先按镜像不变键排序（两侧镜像目标同键），再用键派生随机取下标
          // 全序：主键镜像不变哈希，次键键字符串本身（两者都与创建顺序无关）
          allTargets.sort((a,b) => {
            const ka = simRankKey(a), kb = simRankKey(b);
            const ha = simHash(ka), hb = simHash(kb);
            if (ha !== hb) return ha - hb;
            return ka < kb ? -1 : (ka > kb ? 1 : 0);
          });
          // 不消耗计数器：镜像那一对英雄拿到同一个随机值 → 选中镜像目标
          const _ri = (simHash('rocketPick|' + simSeedKey(u) + '|' + (game._simTick || 0)) % 1000003) / 1000003;
          const _ti = Math.min(allTargets.length-1, Math.floor(_ri*allTargets.length));
          const target = allTargets[_ti];
          const rocketDmg = u.atk * 1.2;
          const uName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
          const tgtName = target.type ? (UNIT_TYPES[target.type] ? UNIT_TYPES[target.type].name : (target.name||'目标')) : (target.name||'目标');
          pushCombatLog(`🚀${uName} 发射火箭突袭！命中 ${tgtName}，造成${Math.round(rocketDmg)}伤害`);
          queueDmg(u, target, rocketDmg, null);
          // 火箭特效：高抛物线
          game.projectiles.push({ x:u.x, y:u.y-10, tx:target.x, ty:target.y, p:0, color:'#FF4500', style:'rocket', startX:u.x, startY:u.y-10 });
        }
      }
    }
    // 攻城车死亡爆炸：造成2次攻击伤害
    if (u.hp<=0 && u.atkType==='siege' && !u.exploded) {
      u.exploded = true;
      const exList = [];
      game.units.forEach(o => {
        if (o.lane===u.lane && o.side!==u.side && o.hp>0 && Math.hypot(o.x-u.x, o.y-u.y)<80*SCALE) exList.push(o);
      });
      queueDmgList(u, exList, () => u.atk * 2, null);
    }
    // 召唤傀儡：CD由skill配置，血量随法师等级成长
    if (u.summonGolem>0) {
      if (u.golemCD===undefined) u.golemCD=0;
      if (u.golemCD>0) u.golemCD-=dt;
      else {
        const golemExists = game.units.some(o => o.side===u.side && o.type==='golem' && o.master===u);
        if (golemExists) { u.golemCD = 1; return; }
        const golemMul = Math.pow(1.15, (u.level||1)-1);
        const golemHp = Math.round(360 * golemMul);
        game.units.push({
          x:u.x + 20*u.dir, y:u.y, lane:u.lane, side:u.side, type:'golem', name:'奥术傀儡',
          dir:u.dir, level:u.level||1, atkType:'normal', armorType:'heavy', master:u,
          hp:golemHp, maxHp:golemHp, atk:Math.round(24*golemMul), atkSpeed:0.5, range:25, speed:u.speed, atkTimer:0,
          dmgReduce:0.5, st:{}, baseArmor:5, flatArmor:5
        }); markPending(game.units[game.units.length-1]);
        u.golemCD = u.summonGolem;
        const uName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
        pushCombatLog(`🗿${uName} 召唤了奥术傀儡！(生命${golemHp}/攻击${Math.round(24*golemMul)})`);
        aiStat(u.side==='my'?'my':'enemy','skillCast');
      }
    }
    // 奥法群体护盾：CD15秒，给周围5个单位加30%血护盾
    if (u.shieldWall>0) {
      if (u.shieldCD>0) u.shieldCD-=dt;
      else {
        var shieldAmount = Math.round(u.maxHp * u.shieldWall);
        var count = 0;
        game.units.forEach(o => {
          if (count>=5) return;
          if (o.side===u.side && o.hp>0 && Math.hypot(o.x-u.x, o.y-u.y)<150*SCALE) {
            simShieldGrant(o, shieldAmount); // v14.67a 授予入 statusQueue
            count++;
          }
        });
        u.shieldCD = 15;
        if (count>0) {
          const uName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
          pushCombatLog(`🛡️${uName} 释放群体护盾！${count}个单位获得${shieldAmount}点护盾`);
        aiStat(u.side==='my'?'my':'enemy','skillCast');
        }
      }
    }
    // 冰法友方护盾：CD3秒，给1个友方加15%减伤护盾
    if (u.shieldAlly>0) {
      if (u.shieldAllyCD>0) u.shieldAllyCD-=dt;
      else {
        var target = null, bestHpPct = 1;
        game.units.forEach(o => {
          if (o.side===u.side && o.hp>0 && Math.hypot(o.x-u.x, o.y-u.y)<150*SCALE && o!==u) {
            var pct = o.hp/o.maxHp;
            if (pct < bestHpPct) { bestHpPct = pct; target = o; }
          }
        });
        if (target) {
          target.dmgReduce = Math.max(target.dmgReduce||0, u.shieldAlly);
          u.shieldAllyCD = 3;
          const uName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
          const tName = UNIT_TYPES[target.type] ? UNIT_TYPES[target.type].name : (target.name||'单位');
          pushCombatLog(`❄️${uName} 给 ${tName} 加上冰霜护盾！减伤${Math.round(u.shieldAlly*100)}%`);
          aiStat(u.side==='my'?'my':'enemy','skillCast');
        }
      }
    }
    if (u.hp<=0) return;
    if (u.st.polymorphed>0||u.st.iceBlock>0||u.st.stun>0) return;

    // 移动速度：基础速度 × SPEED_MUL（大地图赶路补偿），再受减速debuff影响（-50%）
    let moveSpeed = u.speed * (u.isMonster ? 1 : SPEED_MUL);
    if (u.st.slow>0) moveSpeed *= 0.5;
    // v14.51 野蛮人狂暴追击：击杀后狂暴期间移速 +25%（其余近战不加，保持原设计）
    if (u.rampageCD && u.rampageCD>0) moveSpeed *= RAMPAGE_SPEED;
    // v14.72 M5 脱战移速：只读帧初 _v72LastHurt0F（v72FrameInit 冻结），绝不读实时 hp/实时时间戳
    if (typeof v72SpeedMul === 'function') moveSpeed *= v72SpeedMul(u);

    // 狂暴：血越少攻速越快（最多+60%攻速）
    let atkSpd = u.atkSpeed;
    if (u.berserk) {
      const hpPct = u.hp/u.maxHp;
      atkSpd = u.atkSpeed * (1 + (1-hpPct)*0.6);
    }
    // 斩杀后狂怒：攻速+70%持续3秒
    if (u.rampageCD && u.rampageCD>0) atkSpd *= 1.7;
    // 易伤debuff：攻速降低20%
    if (u.st.vulnerable>0) atkSpd *= 0.8;
    // 冰法被动减速：攻速降低20%
    if (u.st.slow>0) atkSpd *= 0.8;
    // 羁绊：弓手3种齐全 → 全体攻速+10%
    if ((u.side==='my' ? (game.myBuffs||{}) : (game.enemyBuffs||{})).archerMaster) atkSpd *= 1.1;
    // 死亡光环：不惧 → 攻速+20%
    if (u.atkSpdBuff && u.atkSpdBuffT>0) atkSpd *= (1 + u.atkSpdBuff);
    // v14.72 BOSS 击杀奖励：双方同规则攻速 +30%（读帧初 _v72BossBuf0F，不读实时 _bossBuffT）
    if (u._v72BossBuf0F) atkSpd *= (1 + V72.bossBuffRate);
    // 破甲弩手专注射击：同一目标每次攻击攻速+6%，最高300%
    if (u.focusFire>0 && u.focusStacks>0) atkSpd *= (1 + Math.min(3.0, u.focusStacks * u.focusFire));

    // v14.47 决斗面板单位：直接一对一互殴，不走兵线 AI
    if (u._duel) { duelTick(u, dt, moveSpeed, atkSpd, game); return; }
    // ===== 玩家手动操控优先：有手动指令的己方英雄跳过所有AI =====
    if (u.isHero && u.side==='my' && u._playerControlled) {
      playerControlUpdate(u, dt, moveSpeed, atkSpd);
      return;
    }
    // ===== v13.00 效用AI：受控英雄走效用AI；小兵/普通玩家英雄走简单推进 =====
    if (u.isHero && heroUsesUtilityAI(u)) {
      heroAIUpdate(u, dt, moveSpeed, atkSpd);
      return;
    }
    // R2：非AI控制的我方英雄（玩家对局闲置英雄）先跑v12半自动行为；小兵恒走simpleCombatMove
    if (u.isHero && u.side==='my') {
      if (legacyMyHeroAuto(u, dt, moveSpeed, atkSpd)) return;
    }
    simpleCombatMove(u, dt, moveSpeed, atkSpd);
  });
  // v14.74a aiStateQueue：本帧所有决策写入按稳定键统一提交（跨单位读取已在帧初快照隔离）
  if (typeof commitAiStateQueue === 'function') commitAiStateQueue();
  // v14.65 对称：一帧内所有移动意图统一提交（决策看到的都是帧初位置）
  if (game._mvTrace && game.time > 175.4 && game.time < 176.1) {
    for (const u of game.units) {
      if (!u || u.type !== 'crossbow') continue;
      console.error('TMR', +game.time.toFixed(1), u.side, 'timer=' + (+(u.atkTimer || 0).toFixed(3)), 'spd=' + (+(u.atkSpeed || 0).toFixed(2)),
        'stun=' + (+((u.st && u.st.stun) || 0).toFixed(2)), 'spdBuffT=' + (+(u.atkSpdBuffT || 0).toFixed(2)), 'swT=' + (+(u.targetSwitchTimer || 0).toFixed(2)),
        'hp=' + Math.round(u.hp), 'cd=' + (u._aiState || '-'));
    }
  }
  // v14.36 统一结算本帧攻击（排序键与 side / 数组位置无关，只由坐标与等级哈希决定）
  if (game._dmgBatch) {
    const batch = game._dmgBatch;
    game._dmgBatch = []; // 结算期新入队的（一闪范围伤害等）暂存于此，冲批时统一处理
    if (game._simRes) {
      // v14.65 S1 顺序无关结算：批初快照 → 收集意图 → 按目标汇总 → 统一应用 → 批末判死
      if (game._mvTrace) {
        // 排序断言：batch 应按 (side, stableKey) 有序；不满足则打印前 10 条（只报警不改行为）
        let prev = null, bad = 0;
        for (let i = 0; i < batch.length; i++) {
          const e = batch[i]; if (!e.att) continue;
          const k = e.att.side + '|' + simMirrorKey(e.att);
          if (prev !== null && k < prev) bad++;
          prev = k;
        }
        if (bad > 0) {
          console.error('BATCHUNSORTED', +game.time.toFixed(1), 'bad=' + bad, 'len=' + batch.length,
            'head=' + batch.slice(0, 10).map(e => (e.att ? e.att.side + '|' + simMirrorKey(e.att) : '?')).join(' ; '));
        }
      }
      // v14.65j (2a)：入队即按 (side, stableKey, effectIndex) 排序——入队顺序 = units 数组序是顺序依赖的源头
      batch.sort((a, b) => {
        const sa = a.att ? (a.att.side || '') : '', sb2 = b.att ? (b.att.side || '') : '';
        if (sa !== sb2) return sa < sb2 ? -1 : 1;
        const ka = a.att ? simMirrorKey(a.att) : '', kb = b.att ? simMirrorKey(b.att) : '';
        if (ka !== kb) return ka < kb ? -1 : 1;
        const ta = a.tgt ? simMirrorKey(a.tgt) : '', tb = b.tgt ? simMirrorKey(b.tgt) : '';
        if (ta !== tb) return ta < tb ? -1 : 1;
        // v14.68s：同 (att,tgt) 组内必须用镜像不变键定序。effIdx = 入队时的数组长度（随 game.units 序），
        // 两侧不互为镜像 —— 同一目标一帧内既吃「单体直击」又吃「范围/入队条目」时，结算次序会左右翻转。
        const pa = (a.rawDmg === undefined) ? 0 : 1, pb = (b.rawDmg === undefined) ? 0 : 1;
        if (pa !== pb) return pa - pb;                        // 直击恒排在入队条目之前
        const ra = (a.rawDmg === undefined ? -1 : a.rawDmg), rb = (b.rawDmg === undefined ? -1 : b.rawDmg);
        if (ra !== rb) return ra - rb;                        // 同为入队条目时按伤害量（镜像不变）
        // v14.68t：彻底不再用 effIdx 兜底（它 = 入队数组长度，两侧不镜像）。最后一级改用内容哈希，
        // 只依赖已参与比较的镜像不变字段；完全相同的条目在任何次序下效果相同，返回 0 即等价。
        return _dmgTieHash(a) - _dmgTieHash(b);
      });
      for (let i = 0; i < batch.length; i++) {
        const e = batch[i];
        if (!e.att || !e.tgt) continue;
        if (game._mvTrace && game.time > (game._stvA||106.15) && game.time < (game._stvB||106.35)) {
          const rkf = (o2) => o2 ? ((o2.side||'?') + '#' + (o2._ref===undefined?'-':o2._ref) + '/' + (o2.type||'T')) : 'null';
          console.error('BATCHIT', +game.time.toFixed(2), 'i=' + i + '/' + batch.length, 'att=' + rkf(e.att), 'tgt=' + rkf(e.tgt),
            'tgtHp=' + Math.round(e.tgt.hp) + ' alive=' + (e.tgt.alive===false?'0':'1'), 'effIdx=' + (e.effIdx||0));
        }
        // 批初已死 → 跳过；批初活着 → 吃完整批伤害（收集期 hp 不动，天然满足快照语义）
        if (e.tgt.hp !== undefined && e.tgt.hp <= 0) continue;
        if (e.tgt.alive === false) continue;
        if (e.att.hp !== undefined && e.att.hp <= 0) { /* 批初已死者不出手 */ continue; }
        e.att._batchResolving = true;
        if (e.rawDmg !== undefined) applyDmg(e.att, e.tgt, e.rawDmg, e.def);
        else doAttack(e.att, e.tgt, e.def);
        e.att._batchResolving = false;
      }
      // 结算期新入队的伤害（嵌套/连锁）再冲一遍，深度上限 2 防无限链
      let _refill = 0;
      // v14.68u：冲批深度上限按"最大合法链深"给足（每单位 dodgeUlt 一生一次/15s，实测链深≤4）；
      // 旧值 2 会在"两侧 burst 落在不同轮次"时把一侧整批延后到下一帧（77.8s 丢 43 条的直接原因）。
      // 排序键与主批一致（含 v14.68t 的内容哈希末级），彻底清掉残留的 effIdx。
      while (game._dmgBatch && game._dmgBatch.length && _refill < 8) {
        _refill++;
        const b2 = game._dmgBatch; game._dmgBatch = [];
        b2.sort((a, b) => {
          const sa = a.att ? (a.att.side || '') : '', sb2 = b.att ? (b.att.side || '') : '';
          if (sa !== sb2) return sa < sb2 ? -1 : 1;
          const ka = a.att ? simMirrorKey(a.att) : '', kb = b.att ? simMirrorKey(b.att) : '';
          if (ka !== kb) return ka < kb ? -1 : 1;
          const ta = a.tgt ? simMirrorKey(a.tgt) : '', tb = b.tgt ? simMirrorKey(b.tgt) : '';
          if (ta !== tb) return ta < tb ? -1 : 1;
          const pa = (a.rawDmg === undefined) ? 0 : 1, pb = (b.rawDmg === undefined) ? 0 : 1;
          if (pa !== pb) return pa - pb;
          const ra = (a.rawDmg === undefined ? -1 : a.rawDmg), rb = (b.rawDmg === undefined ? -1 : b.rawDmg);
          if (ra !== rb) return ra - rb;
          return _dmgTieHash(a) - _dmgTieHash(b);
        });
        b2.forEach(e => {
          if (!e.att || !e.tgt) return;
          if (e.tgt.hp !== undefined && e.tgt.hp <= 0) return;
          if (e.tgt.alive === false) return;
          e.att._batchResolving = true;
          if (e.rawDmg !== undefined) applyDmg(e.att, e.tgt, e.rawDmg, e.def);
          else doAttack(e.att, e.tgt, e.def);
          e.att._batchResolving = false;
        });
      }
      if (typeof settleReflectBuf === 'function') settleReflectBuf();   // v14.72 反伤候选（默认关）
      settleCounterBuf(); // v14.67b：反击候选按镜像键统一触发
      simSettle();
      game._simCollect = false;
      if (typeof v72Fatigue === 'function') v72Fatigue(game, dt);   // v14.72 疲劳（默认关）
      if (typeof v72BossTick === 'function') v72BossTick(game);    // v14.72 BOSS 刷新（只刷不给 buff）
    } else {
      game._dmgDir = -(game._dmgDir || 1);
      const _dir = game._dmgDir;
      batch.sort((a, b) => _dir * ((a.order - b.order) || (a.att.y - b.att.y)));
      batch.forEach(e => {
        if (!e.att) return;
        if (!e.tgt || (e.tgt.hp !== undefined && e.tgt.hp <= 0) || e.tgt.alive === false) return;
        e.att._batchResolving = true;
        doAttack(e.att, e.tgt, e.def);
        e.att._batchResolving = false;
      });
    }
  }
  // v14.65b 唯一提交点：所有位移（移动/击飞/击退冲量/传送）在伤害结算之后统一应用
  mvCommit();
  // v14.67i 出生帧保护收尾：本帧新生成单位在帧末解除 _pending
  for (const u of game.units) { if (u._pending) u._pending = false; }
  // v14.69i 回城费帧末统一结算：判定在前、写钱包在后；按镜像键定序，杜绝逐单位即时写的到场序依赖
  if (game._recallDebits && game._recallDebits.length) {
    const _rq = game._recallDebits.slice().sort((a, b) =>
      (a.k < b.k ? -1 : a.k > b.k ? 1 : (a.side < b.side ? -1 : a.side > b.side ? 1 : a.cost - b.cost)));
    game._recallDebits.length = 0;
    for (const d of _rq) {
      if (d.player) { game.gold = (game.gold || 0) - d.cost; continue; }
      const avail = game.aiGold[d.side] || 0;
      if (avail >= d.cost) game.aiGold[d.side] = avail - d.cost;
      else { game.aiGold[d.side] = 0; game._recallShort = (game._recallShort || 0) + 1; }
    }
  }
  // v14.65t 探针（只读）：81.9 的 51px 定性——单帧击退 / 技能位移 / 累积
  if (game._mvTrace) {
    const wa = (game._mvpWinA || 81.0), wb = (game._mvpWinB || 82.5);
    if (game.time > wa && game.time < wb) {
      game.units.forEach(u => {
        if (!u.isHero || (u.type !== 'paladin' && u.type !== 'rocket' && u.type !== 'arcane') || u.lane !== 1) return;
        console.error('MVPAL', +game.time.toFixed(1), u.side + '#' + u.type, 'ref=' + (u._ref || -1),
          'prev=' + Math.round(u._xPrev || 0) + ',' + Math.round(u._yPrev || 0),
          'x0F=' + Math.round(u._x0F === undefined ? u.x : u._x0F) + ',' + Math.round(u._y0F === undefined ? u.y : u._y0F),
          'now=' + Math.round(u.x) + ',' + Math.round(u.y),
          'mvSum=' + (+(u._mvSumX || 0).toFixed(1)) + '/' + (+(u._mvSumY || 0).toFixed(1)),
          'kbV=' + (+(u._kbV || 0).toFixed(1)), 'kbF=' + (+(u._kbFriction || 0).toFixed(1)),
          'stun=' + (+((u.st && u.st.stun) || 0).toFixed(2)), 'slow=' + (+((u.st && u.st.slow) || 0).toFixed(2)),
          'tag=' + (u._dbgTag || '-') + ' spd=' + (+(u._dbgSpd || 0).toFixed(1)) + ' ms=' + (+(u._dbgMS || 0).toFixed(1)) + ' beh=' + (u._dbgBeh || '-') + ' gx=' + Math.round(u._dbgGx || 0) + ' dist=' + (+(u._dbgDist || 0).toFixed(0)),
          'st=' + (u._aiState || '-') + ' stT=' + (+(u._aiStateTimer || 0).toFixed(1)),
          'tgt=' + (u.currentTarget ? (u.currentTarget.side + '#' + (u.currentTarget.type || u.currentTarget.kind || 'T')) : '-'));
      });
    }
  }
  if (game._mvTrace && game.time > 195.85 && game.time < 196.35) {
    for (const u of game.units) {
      if (!u || !u.isHero || u.type !== 'paladin') continue;
      const t = u._aiTarget;
      console.error('PALTRACE', +game.time.toFixed(1), u.side, 'slot=' + (u._slotKey===undefined?'-':u._slotKey), 'ref=' + (u._ref||-1),
        'x0F=' + Math.round(u._x0F===undefined?u.x:u._x0F) + ' x=' + Math.round(u.x),
        'dxTot=' + (+((u.x-(u._x0F===undefined?u.x:u._x0F))).toFixed(2)),
        'mvSum=' + (+((u._mvSumX||0)).toFixed(2)) + ' set=' + (u._mvSetFlag ? (u._mvSetTo||'?') : '-'),
        'st=' + (u._aiState||'-') + ' stT=' + (+(u._aiStateTimer||0).toFixed(2)) + ' rtT=' + (+(u._aiRetargetTimer||0).toFixed(2)) + '/rt0=' + (+(u._aiRT0||0).toFixed(2)),
        'hp=' + Math.round(u.hp) + '/hp0=' + Math.round(u._hp0F===undefined?u.hp:u._hp0F),
        'tgt=' + (t ? (simMirrorKey(t) + ' ref=' + (t._ref||-1) + ' slot=' + (t._slotKey===undefined?'-':t._slotKey)) : 'null'));
    }
  }
  if (game._mvTrace && game.time > 196.15 && game.time < 196.25) {
    const rows = [];
    for (const u of game.units) {
      if (!u || !u.isHero) continue;
      rows.push(u.side + '#' + u.type + ' ref=' + (u._ref||-1) + ' slot=' + (u._slotInfo||'-') + ' x=' + Math.round(u.x) + ' hp=' + Math.round(u.hp));
    }
    console.error('USLOT_DUMP', +game.time.toFixed(1), rows.sort().join(' ; '));
  }
  if (game._mvTrace) {
    for (const u of game.units) {
      if (!u || (u.type !== 'ice' && u.type !== 'rocket' && u.type !== 'musketeer')) continue;
      const sl = (u.st && u.st.slow) || 0, su = (u.st && u.st.stun) || 0;
      if (sl > (u._slow0F || 0) + 0.001) console.error('SLOWCHG', +game.time.toFixed(2), u.side + '#' + u.type + '#L' + (u.lane===undefined?-1:u.lane), 'sk=' + simMirrorKey(u), 'slow ' + (+(u._slow0F||0).toFixed(2)) + '->' + (+sl.toFixed(2)), 'hp=' + Math.round(u.hp));
    }
  }
  // 召唤者死亡时召唤物也死亡
  game.units.forEach(u => {
    if ((u.type==='skeleton'||u.type==='golem') && u.master && u.master.hp<=0) u.hp=0;
  });
  // 死亡光环技能（仅基础兵种：刀盾手/弓手/法师/工程车）
  const BASE_TYPES = ['melee','archer','mage','cannon'];
  game.units.forEach(u => {
    if (u.hp<=0 && !u.deathAuraTriggered && BASE_TYPES.includes(u.type)) {
      u.deathAuraTriggered = true;
      const allies = game.units.filter(o => o.side===u.side && o.hp>0 && o.lane===u.lane && Math.hypot(o.x-u.x, o.y-u.y)<80*SCALE);
      if (u.type==='mage') {
        // 牺牲：80范围友方恢复30%生命
        allies.forEach(o => { o.hp = Math.min(o.maxHp, o.hp + o.maxHp*0.3); });
      } else if (u.type==='melee') {
        // 悲壮：80范围友方+30%攻击，8秒
        allies.forEach(o => { o.atkBuff = 0.3; o.atkBuffT = 8; });
      } else if (u.type==='archer') {
        // 不惧：80范围友方+20%攻速，8秒
        allies.forEach(o => { o.atkSpdBuff = 0.2; o.atkSpdBuffT = 8; });
      } else if (u.type==='cannon') {
        // 坚强：80范围友方护盾，吸收工程车生命20%伤害，15秒
        const shieldVal = u.maxHp * 0.2;
        allies.forEach(o => { o.shield = (o.shield||0) + shieldVal; o.shieldT = 15; });
      }
    }
    // 圣骑士死亡技能：被击杀时给附近血量最低友方回满血（大招被动低血时已自动回血，死时大招必在CD）
    if (u.hp<=0 && !u.paladinDeathHeal && u.type==='paladin') {
      u.paladinDeathHeal = true;
      const allies = game.units.filter(o => o.side===u.side && o.hp>0 && o.lane===u.lane && Math.hypot(o.x-u.x, o.y-u.y)<150*SCALE);
      if (allies.length>0) {
        allies.sort((a,b) => (a.hp/a.maxHp) - (b.hp/b.maxHp));
        const target = allies[0];
        target.hp = target.maxHp;
        const palName = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].name : (u.name||'单位');
        const tgtName = UNIT_TYPES[target.type] ? UNIT_TYPES[target.type].name : (target.name||'单位');
        pushCombatLog(`✨${palName} 牺牲！圣光降临，${tgtName} 回满血！`);
      }
    }
  });
  // v12.10: 死亡消散粒子
  game.units.forEach(u => {
    if (u.hp <= 0) {
      const c = (UNIT_TYPES[u.type] && UNIT_TYPES[u.type].color) || '#aaa';
      spawnDeathBurst(u.x, u.y, c, u.isHero ? 14 : 7);
    }
  });
  // v13.00 修复：英雄死亡处理必须在 filter 之前（否则死亡单位已被滤除，onHeroDeath永不触发、英雄永不复活）
  game.units.forEach(u => {
    if (u.isHero && u.hp <= 0 && !u._deathHandled) {
      u._deathHandled = true;
      onHeroDeath(u);
      if (heroUsesUtilityAI(u)) {
        const eSide = u.side==='my' ? 'enemy' : 'my';
        const dive = game.towers.some(t => t.side===eSide && !t.isBase && Math.hypot(t.x-u.x, t.y-u.y) < 600*GEO);
        if (dive) aiStat(u.side, 'towerDiveDeath');
      }
    }
  });
  game.units = game.units.filter(u=>u.hp>0);
}

function update(dt) {
  if (duelAnim && !duelAnim.done) updateDuel(dt);
  if (game.gameOver) return;
  // v13.15 修复：未点"开始对战"前不推进任何战斗(prepTime/出兵/时间)，杜绝"不点也自动开始"
  if (!game.started) return;

  // AI决策：只有开始后才运行
  if (game.started) {
    game._aiSnap = { my: game.units.filter(u => u.isHero && u.hp > 0 && u.side === 'my'),
                     enemy: game.units.filter(u => u.isHero && u.hp > 0 && u.side === 'enemy') };
    if (game._watchMode || game.aiControlBoth) { aiDecide('my', dt); aiDecide('enemy', dt); } // 模拟观战/双控：双方AI
    else { aiDecide('enemy', dt); } // 正常模式：只有敌方AI，己方玩家控制
  }

  // 准备阶段：倒计时，不出兵不交战
  if (game.prepTime > 0) {
    game.prepTime -= dt;
    if (game.prepTime <= 0) game.prepTime = 0;
    return;
  }

  game.time += dt;
  updateStrategy(dt); // v14.6 全局战略层：每 12s 重估三路态势

  // 30秒通告赏金开启
  if (!game.bountyAnnounced && game.time >= 30) {
    game.bountyAnnounced = true;
  }

  // v14.16 玩家底薪同步：每 10 秒 10 金（观察模式下由 aiDecide 给 AI 钱包，这里仍发玩家钱包不影响）
  game.baseGoldT = (game.baseGoldT || 0) + dt;
  if (game.baseGoldT >= BASE_GOLD_INTERVAL) {
    game.baseGoldT -= BASE_GOLD_INTERVAL;
    game.gold += BASE_GOLD_AMOUNT;
  }

  // v14.27 出兵改为"波次制"（业界标准，WC3/DotA 同款）
  // 旧：每2秒三路各1个 = 每分钟90个兵，这个节拍过密，原来靠"20兵上限"在强行给兵线泄压，
  //     结果就是"兵死得快才刷得出来"的假象。去掉上限后这个节拍会直接变成兵海推平（实测268秒结束）。
  // 新：每30秒一波，每路2个（每方每波6个），不设数量上限，死了照刷。
  game.minionTimer = (game.minionTimer||0) + dt;
  if (game.minionTimer >= MINION_WAVE_INTERVAL) {
    game.minionTimer -= MINION_WAVE_INTERVAL;
    game._denyWaveN = 0;   // v14.69i 反补每波上限重置
    for (let lane = 0; lane < 3; lane++) {
      for (let k = 0; k < MINION_WAVE_SIZE; k++) {
        spawnMinion('my', lane);
        spawnMinion('enemy', lane);
      }
    }
  }

  // 英雄缓慢回血：每5秒回0.5%最大生命
  game.heroRegenTimer = (game.heroRegenTimer||0) + dt;
  if (game.heroRegenTimer >= 5) {
    game.heroRegenTimer = 0;
    game.units.forEach(u => {
      if (u.isHero && u.hp > 0 && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.005);
      }
    });
  }

  // 基地附近回血光环：每秒回5%最大生命，范围=法师射程(135)
  game.baseRegenTimer = (game.baseRegenTimer||0) + dt;
  if (game.baseRegenTimer >= 1) {
    game.baseRegenTimer = 0;
    const BASE_REGEN_RANGE = 135; // 法师攻击距离
    const BASE_REGEN_RATE = 0.05; // 5%每秒
    // v13.00: 从塔列表解析基地（原 game.myBase/enemyBase 从未赋值，导致回血环失效）
    const myBaseT = game.towers.find(t=>t.isBase&&t.side==='my');
    const enBaseT = game.towers.find(t=>t.isBase&&t.side==='enemy');
    [myBaseT, enBaseT].forEach(base => {
      if (!base || base.hp <= 0) return;
      game.units.forEach(u => {
        if (u.side !== base.side || u.hp <= 0 || u.hp >= u.maxHp) return;
        const d = Math.hypot(u.x - base.x, u.y - base.y);
        if (d <= BASE_REGEN_RANGE) {
          u.hp = Math.min(u.maxHp, u.hp + u.maxHp * BASE_REGEN_RATE);
          if (u.isHero) u._regenCircle = true;
        }
      });
    });
  }

  // 羁绊检测（每秒更新一次）
  game.buffTimer = (game.buffTimer||0) - dt;
  if (game.buffTimer <= 0) {
    game.buffTimer = 1;
    const checkBuff = (side) => {
      const types = new Set();
      game.units.forEach(u => { if (u.side===side && u.hp>0) types.add(u.type); });
      game.barracks.forEach(b => { if (b.side===side && b.alive) types.add(b.unitType); });
      return {
        fullRoster: ['melee','archer','mage','cannon'].every(t => types.has(t)),
        meleeMaster: ['barbarian','paladin','fighter'].every(t => types.has(t)),
        archerMaster: ['musketeer','ranger','crossbow'].every(t => types.has(t)),
        mageMaster: ['arcane','ice','fire'].every(t => types.has(t)),
        siegeMaster: ['siege','rocket','tesla'].every(t => types.has(t)),
      };
    };
    game.myBuffs = checkBuff('my');
    game.enemyBuffs = checkBuff('enemy');
  }

  // AI升级已移除（兵营系统废弃）

  // 祭坛更新（复活倒计时、自动复活）
  updateAltars(dt);

  updateUnits(game, dt);
  updateCamps(game, dt);
  // v13.00: 英雄死亡处理已移至 updateUnits 内 filter 之前，此处不再重复遍历

  // 塔攻击（v14.31 单目标锁定制，按主人的口径 = 王者荣耀规则）
  // 规则：
  //   1. 塔同时只锁一个人：进入范围后被锁定的第一个单位（不分兵/英雄），锁定后一直打它
  //   2. 目标死了 → 重新挑"离塔最近"的单位锁定（不做队列，不记进入顺序）
  //   3. 任何敌方英雄在范围内主动发起攻击动作（打塔、打兵、打人）→ 塔立刻转火它
  //   4. 英雄只是路过、什么都没打 → 塔正锁着别人时完全不管它
  game.towers.forEach(t => {
    if (!t.alive) return;
    t.atkTimer-=dt;
    // 当前范围内的敌方单位
    const nowIn = new Set();
    game.units.forEach(u => {
      if (u.isMonster) return;   // v14.42 塔不管野怪
      if (u.side===t.side || u.hp<=0 || u.st.iceBlock>0) return;
      if (Math.hypot(u.x-t.x, u.y-t.y) <= t.range) nowIn.add(u);
    });
    // 本帧新进入的活动单位（用于"先打第一个进来的"）
    const newlyIn = [];
    nowIn.forEach(u => { if (!t._inRange || !t._inRange.has(u)) newlyIn.push(u); });
    t._inRange = nowIn;
    // 目标失效（死/离开范围）→ 重新锁定：优先刚进来的那个，否则就近
    if (!t._target || t._target.hp <= 0 || !nowIn.has(t._target)) {
      let pick = null, pickD = Infinity;
      const pool = newlyIn.length ? newlyIn : Array.from(nowIn);
      pool.forEach(u => {
        const d = Math.hypot(u.x-t.x, u.y-t.y);
        if (d < pickD) { pickD = d; pick = u; }
      });
      t._target = pick;
    }
    // 3. 英雄在范围内动手 → 立刻转火（覆盖当前锁定）
    let aggro = null, aggroD = Infinity;
    nowIn.forEach(u => {
      if (u.isHero && (u._aggroT||0) > 0) {
        const d = Math.hypot(u.x-t.x, u.y-t.y);
        if (d < aggroD) { aggroD = d; aggro = u; }
      }
    });
    if (aggro) t._target = aggro;
    if (t.atkTimer<=0) {
      const best = (t._target && t._target.hp > 0 && nowIn.has(t._target)) ? t._target : null;
      if (best) { simHurt(best, t.atk, t); t.atkTimer=1.0;
        game.projectiles.push({x:t.x,y:t.y-20,tx:best.x,ty:best.y,p:0,color:t.side==='my'?'#4FC3F7':'#EF5350'});
      } else t.atkTimer=0.1;
    }
  });
  // 塔仇恨衰减
  game.units.forEach(u => { if (u._aggroT > 0) u._aggroT = Math.max(0, u._aggroT - dt); });

  // 弹道
  game.projectiles.forEach(p=>p.p+=dt*3);
  game.projectiles = game.projectiles.filter(p=>p.p<1);

  // v12.10: 特效系统更新
  updateParticles(dt);
  updateDamageNums(dt);
  updateShake(dt);

  // 塔死亡（击杀敌方塔奖励300金+100经验）
  game.towers.forEach(t => {
    if (t.alive && t.hp<=0) {
      t.alive=false;
      AudioKit.play('tower');
      // v14.8 破塔奖励（对标王者荣耀：摧毁防御塔 120金 + 团队奖励，外塔/内塔/高地递增）
      // 同时该路兵线升级为"超级兵"（王者规则：破高地后该路出超级兵；这里按每破一塔+15%叠加，最多3层）
      {
        const laneOfT = nearestLaneByY(t.y);
        const ownerSide = t.side;                 // 塔的归属方（被打掉的一方）
        const breaker = ownerSide === 'my' ? 'enemy' : 'my';
        if (game.superBuff && game.superBuff[breaker]) {
          // v14.69i 档位改静态（由塔自身 _tid 的 L<lane>T<k> 决定）：同帧多塔同破不再依赖数组序
          const _tm = /T(\d)/.exec(t._tid || '');
          const lv = _tm ? Math.min(3, Number(_tm[1]) + 1) : 3;   // 基座（_tid='B'）按最高档
          game.superBuff[breaker][laneOfT] = Math.max(game.superBuff[breaker][laneOfT] || 0, lv);  // 单调不减
          // 王者金字塔式奖励：外塔 120 / 内塔 160 / 高地 200（团队共享）
          const reward = lv === 1 ? 120 : (lv === 2 ? 160 : 200);
          // v14.69i 贡献均分：参与过攻塔的敌方英雄每人 floor(R/N)，余数作废；不足 1 金不发
          const _keys = t._dmgBy ? Array.from(t._dmgBy.keys()).sort() : [];
          const _n = _keys.length;
          const _share = _n > 0 ? Math.floor(reward / _n) : 0;
          const _paid = _share >= 1 ? _share * _n : 0;
          if (_paid > 0) {
            game._towerGoldQ = game._towerGoldQ || [];
            for (const k of _keys) game._towerGoldQ.push({ k: k, side: t._dmgBy.get(k), amt: _share });
          } else if (_n > 0 && game._towerGoldQ) { /* 不足 1 金，不发 */ }
          if (game.incomeSrc && _paid > 0) game.incomeSrc[breaker].tower += _paid;
          if (false) console.error('TGRD', +game.time.toFixed(1), t._tid || '?', 'lane=' + laneOfT,
            'n=' + _n, 'share=' + _share, 'paid=' + _paid, 'keys=' + _keys.join('/'));
          // v14.9 塔残骸减速（对标王者：塔被摧毁后对附近小兵减速 5 秒，防一波推穿）
          // 王者分档 外塔25%/内塔50%/高地75%，本作沿用全局统一的 50% 减速档（st.slow 效果为移速×0.5）
          let slowedN = 0;
          game.units.forEach(u => {
            if (u.type !== 'minion' || u.side !== breaker || u.hp <= 0 || !u.st) return;
            if (Math.hypot(u.x - t.x, u.y - t.y) > 700*GEO) return;
            if (typeof simStateSet === 'function' && !d3Off('status')) simStateSet(u, 'slow', 5); else u.st.slow = Math.max(u.st.slow, 5);
            slowedN++;
          });
          aiStat(breaker, 'towerSlowMinions', slowedN);
          if (DEBUG) dlog('gold', 'tower broken reward', { side: breaker, lane: laneOfT, reward: reward });
          aiStat(breaker, 'towerKillGold', _paid);   // v14.69i 记实发额
        }
      }
      if(t.side==='enemy') {
        game.gold+=300;
        if(DEBUG) dlog('gold', 'tower destroyed +300', {gold:game.gold});
        // 给附近我方英雄100经验
        const nearbyHeroes = game.units.filter(u => u.isHero && u.side==='my' && u.hp>0 && Math.hypot(u.x-t.x, u.y-t.y) <= EXP_SHARE_RANGE);
        if (nearbyHeroes.length > 0) {
          nearbyHeroes.forEach(h => giveExp(h, t.x, t.y, 100 / nearbyHeroes.length));
        }
      }
      if(t.side==='my') {
        const nearbyHeroes = game.units.filter(u => u.isHero && u.side==='enemy' && u.hp>0 && Math.hypot(u.x-t.x, u.y-t.y) <= EXP_SHARE_RANGE);
        if (nearbyHeroes.length > 0) {
          nearbyHeroes.forEach(h => giveExp(h, t.x, t.y, 100 / nearbyHeroes.length));
        }
      }
    }
  });

  // v14.69i 塔破奖金统一入账：按 simSeedKey 升序一次性写钱包（判定在前、写状态在后）
  if (game._towerGoldQ && game._towerGoldQ.length) {
    const _q = game._towerGoldQ.slice().sort((a, b) =>
      (a.k < b.k ? -1 : a.k > b.k ? 1 : (a.side < b.side ? -1 : a.side > b.side ? 1 : a.amt - b.amt)));
    game._towerGoldQ.length = 0;
    for (const e of _q) {
      if (typeof game.aiGold[e.side] !== 'number') continue;
      game.aiGold[e.side] += e.amt;
      if (false) console.error('TGPAY', +game.time.toFixed(1), e.side, e.k, '+' + e.amt);
    }
  }
  // 胜负
  const myB = game.towers.find(t=>t.isBase&&t.side==='my');
  const enB = game.towers.find(t=>t.isBase&&t.side==='enemy');
  if (myB && !myB.alive) endGame(false);
  if (enB && !enB.alive) endGame(true);

  // HUD
  document.getElementById('gold-display').textContent = Math.floor(game.gold);
  const m=Math.floor(game.time/60), s=Math.floor(game.time%60);
  document.getElementById('time-display').textContent = m+':'+String(s).padStart(2,'0');
  document.getElementById('my-towers').textContent = game.towers.filter(t=>t.side==='my'&&t.alive).length;
  document.getElementById('enemy-towers').textContent = game.towers.filter(t=>t.side==='enemy'&&t.alive).length;
  document.getElementById('unit-count').textContent = game.units.length + '(战' + game.units.filter(u=>u.type!=='skeleton'&&u.type!=='golem').length + '/召' + game.units.filter(u=>u.type==='skeleton'||u.type==='golem').length + ')';
  document.getElementById('minion-level').textContent = Math.floor(game.time/MINION_LEVEL_INTERVAL)+1;
}

function endGame(win) {
  if(DEBUG && !game.gameOver) dlog('endgame', win ? 'VICTORY' : 'DEFEAT', {time:game.time});
  if (!game.gameOver) AudioKit.play(win ? 'win' : 'lose');
  game.gameOver = true;
  game.gameOverWin = win;
  s1SettleMatch(win === true ? 'my' : win === false ? 'enemy' : 'draw');   // S1 §2.3：draw 显式归零
}

