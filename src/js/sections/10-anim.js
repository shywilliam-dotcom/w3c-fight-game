// ==================== v14.69i 帧动画渲染层（SPEC §6） ====================
// 只接管"有 manifest 的单位"，其余一律走原立绘/程序化路径；失败静默回退，不白屏。
const ANIM = Object.freeze({ enable:1, scale:0.33, hurtAlpha:0.35, hurtDur:0.08 });
// 素材未过关的单位先回退立绘（置 0 即整单位退回）。v14.72c 解禁 ice；v14.72d 接入刀盾手/弓手（基础兵种 4/4 齐全）。
const ANIM_BLOCK = {};
// v14.72c：fighter 全量重生成（旧集是刀盾造型、与 norm 立绘拳师不是同一角色），idle/walk/attack/death 统一为拳师，
//   walk 六帧 bodyLen 恒 96~97，不再出现 c1/c2 contentH 76/78 的"沉肩"。
// manifest 内联（file:// 下 fetch 会被 CORS 拦，故不放 JSON 文件；数值与 assets/anim/<u>/manifest.json 逐字一致）
const ANIM_MANIFEST = {
  // v14.72e：小兵（场上数量最多的单位）—— 中性灰棕条带 + 渲染层敌方红染，只生成一套素材
  minion: { frameW:128, frameH:128, footY:124,
    fps:{ idle:6, walk:9, attack:11, death:9 },
    loop:{ idle:true, walk:true, attack:false, death:false },
    n:{ idle:4, walk:6, attack:4, death:4 },
    uScale:0.72, tintEnemy:'rgb(255,165,150)' },
  // v14.72f：召唤物（石魔像 / 白骨）—— 中性骨白/岩灰条带，敌方同样交给渲染层 multiply 红染
  golem: { frameW:128, frameH:128, footY:124,
    fps:{ idle:6, walk:9, attack:11, death:9 },
    loop:{ idle:true, walk:true, attack:false, death:false },
    n:{ idle:4, walk:6, attack:4, death:4 },
    uScale:1.0, tintEnemy:'rgb(255,165,150)' },
  skeleton: { frameW:128, frameH:128, footY:124,
    fps:{ idle:6, walk:9, attack:11, death:9 },
    loop:{ idle:true, walk:true, attack:false, death:false },
    n:{ idle:4, walk:6, attack:4, death:4 },
    uScale:1.0, tintEnemy:'rgb(255,165,150)' },
  melee: { frameW:128, frameH:128, footY:124,
    fps:{ idle:6, walk:9, attack:11, death:9 },
    loop:{ idle:true, walk:true, attack:false, death:false },
    n:{ idle:4, walk:6, attack:4, death:4 } },
  archer: { frameW:128, frameH:128, footY:124,
    fps:{ idle:6, walk:9, attack:11, death:9 },
    loop:{ idle:true, walk:true, attack:false, death:false },
    n:{ idle:4, walk:6, attack:4, death:4 } },
  fighter: { frameW:128, frameH:128, footY:124,
    fps:{ idle:6, walk:9, attack:11, death:9 },
    loop:{ idle:true, walk:true, attack:false, death:false },
    n:{ idle:4, walk:6, attack:4, death:4 } },
  musketeer: { frameW:128, frameH:128, footY:124,
    fps:{ idle:6, walk:9, attack:11, cast:11, death:9 },
    loop:{ idle:true, walk:true, attack:false, cast:false, death:false },
    n:{ idle:4, walk:6, attack:4, cast:4, death:4 } },
  ice: { frameW:128, frameH:128, footY:124,
    fps:{ idle:6, walk:9, attack:11, cast:11, death:9 },
    loop:{ idle:true, walk:true, attack:false, cast:false, death:false },
    n:{ idle:4, walk:6, attack:4, cast:4, death:4 } }
};
const ANIM_SHEETS = {};   // type -> { man, img:{state:Image}, ok:{state:bool} }
function loadAnimSheets() {
  if (typeof Image === 'undefined' || typeof document === 'undefined') return;   // comp-sim 沙箱：整段跳过
  for (const t in ANIM_MANIFEST) {
    const man = ANIM_MANIFEST[t];
    const rec = ANIM_SHEETS[t] = { man: man, img: {}, ok: {}, ready: 0 };
    for (const st in man.n) {
      try {
        const im = new Image();
        im.onload = function () { if (this.naturalWidth >= man.frameW) { rec.ok[st] = true; rec.ready++; } };
        im.onerror = function () { rec.ok[st] = false; };                        // 回退：该动作走立绘
        im.src = 'assets/anim/' + t + '/' + st + '.png?v=' + (typeof VERSION !== 'undefined' ? VERSION : 'n');
        rec.img[st] = im;
      } catch (e) { rec.ok[st] = false; }
    }
  }
}
(function () { try { loadAnimSheets(); } catch (e) {} })();

// 取当前应显示的帧序号（0..n-1）
function animFrameIndex(man, st, u) {
  const n = man.n[st];
  if (!n) return -1;
  if (st === 'attack' || st === 'cast') {
    // 与仿真打击窗口同步：0.25s 内跑完整条序列（末帧正好落在伤害结算附近）
    const p = Math.min(0.9999, Math.max(0, (u._animT || 0) / 0.25));
    return Math.floor(p * n);
  }
  if (man.loop[st]) {
    if (u._animOff === undefined) u._animOff = (u.x * 0.017 + u.y * 0.011) % 1;
    return Math.floor((game.time * man.fps[st] + u._animOff * man.fps[st]) % n);
  }
  return Math.min(n - 1, Math.floor(((u._animT || 0) * man.fps[st])));
}

// 白闪 scratch（单张 128×128 复用，避免每帧建 canvas）
let _hurtCv = null, _hurtCx = null;
function hurtTintedFrame(img, fx, fy, fw, fh) {
  if (!_hurtCv) { _hurtCv = document.createElement('canvas'); _hurtCv.width = fw; _hurtCv.height = fh; _hurtCx = _hurtCv.getContext('2d'); }
  if (_hurtCv.width !== fw || _hurtCv.height !== fh) { _hurtCv.width = fw; _hurtCv.height = fh; }
  _hurtCx.clearRect(0, 0, fw, fh);
  _hurtCx.globalCompositeOperation = 'source-over';
  _hurtCx.drawImage(img, fx, fy, fw, fh, 0, 0, fw, fh);
  _hurtCx.globalCompositeOperation = 'source-in';      // 只保留 alpha 形状，铺成纯白
  _hurtCx.fillStyle = '#FFFFFF'; _hurtCx.fillRect(0, 0, fw, fh);
  _hurtCx.globalCompositeOperation = 'source-over';
  return _hurtCv;
}

// 阵营染色缓存（纯渲染态）：按 (帧图, 帧序号, 色调) 缓存，敌方小兵只染这一层，不碰 HUD / 血条 / 补刀白条
function sideTintedFrame(img, sx, fw, fh, rgb) {
  img._tint = img._tint || {};
  const k = rgb + '@' + sx;
  if (img._tint[k]) return img._tint[k];
  const cv = document.createElement('canvas'); cv.width = fw; cv.height = fh;
  const cx = cv.getContext('2d');
  cx.drawImage(img, sx, 0, fw, fh, 0, 0, fw, fh);
  cx.globalCompositeOperation = 'multiply';      // 只压暗偏色，保留原图明暗层次
  cx.fillStyle = rgb; cx.fillRect(0, 0, fw, fh);
  cx.globalCompositeOperation = 'destination-in'; // 还原 alpha 轮廓（透明区不会被填）
  cx.drawImage(img, sx, 0, fw, fh, 0, 0, fw, fh);
  cx.globalCompositeOperation = 'source-over';
  img._tint[k] = cv; return cv;
}

// 帧动画绘制；返回 true 表示已接管（调用方须 return）
function drawAnimUnit(u, doFlip, animX, animY, animScale, animRot) {
  if (!ANIM.enable) return false;
  if (ANIM_BLOCK[u.type]) return false;
  const rec = ANIM_SHEETS[u.type];
  if (!rec) return false;
  const man = rec.man;
  let st = u.animState || 'idle';
  if (!man.n[st]) st = 'idle';
  if (st === 'cast' && !rec.ok.cast) st = 'attack';                 // 无 cast 条带的单位（fighter）借攻击序列
  if (!rec.ok[st]) return false;                                    // 未加载成功 → 回退立绘
  const img = rec.img[st];
  if (!img || !img.complete || !img.naturalWidth) return false;
  const i = animFrameIndex(man, st, u);
  if (i < 0) return false;
  const fw = man.frameW, fh = man.frameH;
  const col = Math.min(i, Math.max(0, Math.floor(img.naturalWidth / fw) - 1));
  const S = ANIM.scale * (man.uScale || 1);
  const my = u.side === 'my';

  // 脚下阵营光环（与立绘路径同口径）
  ctx.save();
  ctx.beginPath(); ctx.ellipse(u.x, u.y + 24, 42, 15, 0, 0, Math.PI*2);
  ctx.fillStyle = my ? 'rgba(79,195,247,0.35)' : 'rgba(239,83,80,0.35)'; ctx.fill();
  ctx.strokeStyle = my ? '#4FC3F7' : '#EF5350'; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(u.x + (doFlip ? -animX*3 : animX*3), u.y + animY*3);
  if (doFlip) ctx.scale(-1, 1);
  ctx.rotate(animRot);
  ctx.scale(animScale*3, animScale*3);
  // 锚点：帧内脚线 footY 对齐到本地 y=+4（与立绘路径的脚底位置一致）
  const dx = -fw/2*S, dy = 4 - man.footY*S, dw = fw*S, dh = fh*S;
  const tintRgb = (!my && man.tintEnemy) ? man.tintEnemy : null;   // 敌方阵营染：只此一格生效
  if (tintRgb) {
    const tc = sideTintedFrame(img, col*fw, fw, fh, tintRgb);
    ctx.drawImage(tc, 0, 0, fw, fh, dx, dy, dw, dh);
  } else {
    ctx.drawImage(img, col*fw, 0, fw, fh, dx, dy, dw, dh);
  }
  // 受击白闪（纯渲染态：靠 hp 下降沿计时，不写任何仿真字段）
  if (u._rHp !== undefined && u.hp < u._rHp) u._rHitT = game.time;
  u._rHp = u.hp;
  if (u._rHitT !== undefined && game.time - u._rHitT <= ANIM.hurtDur) {
    const tin = hurtTintedFrame(img, col*fw, 0, fw, fh);
    ctx.globalAlpha = ANIM.hurtAlpha;
    ctx.drawImage(tin, 0, 0, fw, fh, dx, dy, dw, dh);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // 名字 / 等级 / 血条（与立绘路径同口径，只是不再 early-return 掉立绘逻辑）
  if (u.isHero) {
    ctx.fillStyle = my ? '#4FC3F7' : '#EF5350';
    ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(u.name, u.x, u.y - 132);
    ctx.fillStyle = '#FFD700'; ctx.font = 'bold 12px sans-serif';
    ctx.fillText('Lv.' + u.level, u.x, u.y - 118);
    const hpW = 50, hpH = 5;
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(u.x-hpW/2, u.y-60, hpW, hpH);
    ctx.fillStyle = my ? '#4CAF50' : '#F44336';
    ctx.fillRect(u.x-hpW/2, u.y-60, hpW * Math.max(0, u.hp/u.maxHp), hpH);
    ctx.strokeStyle = '#333'; ctx.lineWidth = 1; ctx.strokeRect(u.x-hpW/2, u.y-60, hpW, hpH);
  } else {
    ctx.fillStyle = my ? '#4FC3F7' : '#EF5350';
    ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(u.name || (UNIT_TYPES[u.type] && UNIT_TYPES[u.type].name) || '单位', u.x, u.y - 134);
  }
  ctx.textAlign = 'start';
  return true;
}

function initGame() {
  // 恢复主题
  try {
    const savedTheme = localStorage.getItem('td_theme_v14');
    if (savedTheme && THEMES[savedTheme] && savedTheme !== currentTheme) applyTheme(savedTheme);
    else if (currentTheme) applyTheme(currentTheme);
  } catch(e) {}
  dlog('init', 'initGame start');
  game.started = false;
  game = { gold:500, time:0, speed:1, selectedType:null, _simRes: SIM_RES.on,
    towers:[], barracks:[], units:[], projectiles:[], gameOver:false,
    goldAcc:0, upgradeMenu:null, selectedUnit:null,
    prepTime:3, bountyAnnounced:false, aiGold:{my:500, enemy:500}, aiBuildCD:{my:0, enemy:0}, aiReviveCD:{my:0, enemy:0},
    altars:[], autoRevive:false, heroIdCounter:0, minionTimer:0,
    heroMenuOpen:false,
    aiStats:{my:{},enemy:{}}, incomeSrc:{my:{fixed:0,kill:0,tower:0}, enemy:{fixed:0,kill:0,tower:0}}, aiGoldBaseT:{my:0,enemy:0}, baseGoldT:0, aiControlBoth:false,
    // S1 经济层（v14.69a）：独立账本 aiBonus / 利息回合计数 / 单局 streak（§7.5d(1)：startMatch 无条件归零）
    aiBonus:{my:0, enemy:0}, roundNo:{my:0, enemy:0}, streak:{my:0, enemy:0}, s1Log:{my:[], enemy:[]} };
  usedNames.clear();
  // v12.10: 重置特效系统
  particles.length = 0;
  damageNums.length = 0;
  shakeTime = 0; shakeDur = 0; shakeIntensity = 0;
  if (!grassPatternCanvas) buildGrassTexture();
  if (decorations.length === 0) buildDecorations();

  // 我方基地（1个，横跨三路，y=1080=360×3）
  game.towers.push({ x:MY_BASE_X, y:LANE_Y[1], side:'my', isBase:true, hp:2600, maxHp:2600,
    atk:150, armor:30, flatArmor:30, baseArmor:30, atkType:'chaos', atkTimer:0, range:Math.round(450*GEO), alive:true, armorType:'fort' });
  // 敌方基地
  game.towers.push({ x:EN_BASE_X, y:LANE_Y[1], side:'enemy', isBase:true, hp:2600, maxHp:2600,
    atk:150, armor:30, flatArmor:30, baseArmor:30, atkType:'chaos', atkTimer:0, range:Math.round(450*GEO), alive:true, armorType:'fort' });

  // 每边10个塔，攻击力降至17（原50的1/3）
  // v14.8: 塔血 3000 → 1200。原血量下小兵对塔只有 4 DPS，破一座塔需要 8 波兵，
  // 这是"前期 120 秒双方零塔损、比赛打成 900 秒僵持"的直接原因。
  const TOWER_HP = 3000;   // v14.18 复原：v14.8.1 曾降到 2200，塔太脆导致全队无脑前压、英雄不回兵线补刀
  const tRange = Math.round(600 * GEO); // 200×3×GEO
  const tAtk = 17; // 降低至1/3，避免英雄对塔完全没战斗力
  // 我方塔：[x, y] 绝对坐标（×3）
  // v14.43 塔位随 GEO 等比放大（原来写死坐标，地图一大就全挤在左边）
  MY_TOWER_POS.forEach(([tx, ty, lane]) => {
    game.towers.push({ x:tx, y:ty, lane:lane, side:'my', isBase:false,
      hp:TOWER_HP, maxHp:TOWER_HP, atk:tAtk, armor:0, flatArmor:0, baseArmor:0, atkType:'chaos', atkTimer:0, range:tRange, alive:true, armorType:'fort' });
  });
  // 敌方严格镜像（x 镜像后 y 与 lane 不变，getRoadY 左右对称所以落点也对称）
  MY_TOWER_POS.forEach(([tx, ty, lane]) => {
    game.towers.push({ x:WORLD_W-tx, y:ty, lane:lane, side:'enemy', isBase:false,
      hp:TOWER_HP, maxHp:TOWER_HP, atk:tAtk, armor:0, flatArmor:0, baseArmor:0, atkType:'chaos', atkTimer:0, range:tRange, alive:true, armorType:'fort' });
  });

  // v14.67k：塔的镜像不变身份（供 tieKeyOf 用）。基座 'B'；路塔按"镜像回本方坐标后由外到内"编号 L<lane>T<k>。
  // 不能只用 type#lane：同路三座塔在 eff 并列时会退化成数组序。
  (function assignTowerIds(){
    for (const sd of ['my','enemy']) {
      const list = game.towers.filter(t => t.side === sd);
      for (const t of list) t._mx = (sd === 'enemy') ? (WORLD_W - t.x) : t.x;   // 镜像回我方坐标系
      for (const t of list) if (t.isBase) t._tid = 'B';
      const lanes = [...new Set(list.filter(t => !t.isBase).map(t => t.lane))];
      for (const ln of lanes) {
        list.filter(t => !t.isBase && t.lane === ln)
            .sort((a, b) => b._mx - a._mx)      // 由外（离本方基地远）到内
            .forEach((t, k) => { t._tid = 'L' + ln + 'T' + k; });
      }
      for (const t of list) delete t._mx;
    }
  })();

  // v14.8 破塔兵线强化（每破一塔 +25%，最多3层 → 超级兵）
  game.superBuff = { my: {0:0,1:0,2:0}, enemy: {0:0,1:0,2:0} };
  // v14.42 野区营地
  game.camps = [];
  CAMP_DEFS.forEach(d => {
    const camp = { key: d.key, kind: d.kind, x: d.x, y: d.y, alive: true, timer: 0, unit: null };
    game.camps.push(camp);
    spawnCampMonster(camp);
  });

  // 初始化祭坛：每方3个，每路1个
  ALTAR_SLOTS.forEach(s => {
    game.altars.push(createAltar(s.x, s.y, s.lane, 'my'));
  });
  EN_ALTAR_POS.forEach(s => {
    game.altars.push(createAltar(s.x, s.y, s.lane, 'enemy'));
  });

  document.getElementById('game-over').style.display = 'none';
}

// AI决策：阵容搭配/复活优先级/自动转职/经济管理（v13.00 重写）
// v14.69i：回城费——判定函数只读，不写钱包（写状态与判定彻底分离）
function recallCostOf(u) { return AI_PARAMS.recallCostBase + (u.level || 1) * AI_PARAMS.recallCostPerLevel; }
function recallAffordable(u) {
  if (!AI_PARAMS.recallCostEnable) return true;
  const need = recallCostOf(u);
  if (u._playerControlled && u.side === 'my') return (game.gold || 0) >= need;
  return s1Gold(u.side) >= need;
}

