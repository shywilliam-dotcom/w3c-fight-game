// ============ 祭坛系统（英雄制） ============
// 主基地即祭坛：点击基地打开全屏选英雄界面（澄海3C式酒馆）
const ALTAR_SLOTS = [
  {x:MY_BASE_X, y:LANE_Y[1], lane:1}   // 基地=祭坛（中路坐标）
];
const EN_ALTAR_POS = [
  {x:EN_BASE_X, y:LANE_Y[1], lane:1}
];
const HEROES_PER_ALTAR = 16; // 4×4=16格（预留，实际名额上限12）
const ALTAR_SLOT_W = 100, ALTAR_SLOT_H = 100; // 栏位尺寸（加大便于点击）
// 英雄名额系统：初始最多4个英雄，每有1个英雄满10级 +1名额，上限12
const BASE_HERO_LIMIT = 4;
const MAX_HERO_LIMIT = 12;
function unlockedHeroCount(side) {
  let c = 0;
  for (const a of game.altars) if (a.side === side) for (const s of a.slots) if (s.unlocked) c++;
  return c;
}
function heroSlotsLimit(side) {
  let maxed = 0;
  for (const a of game.altars) if (a.side === side) for (const s of a.slots) if (s.unlocked && (s.heroLevel || 1) >= HERO_SLOT_LEVEL) maxed++;
  return Math.min(MAX_HERO_LIMIT, BASE_HERO_LIMIT + maxed);
}
// 统一获取祭坛16个栏位的中心坐标（4×4排列），渲染和点击共用，避免不一致
function getAltarSlotPositions(altar) {
  const pos = [];
  const cols = 4, rows = 4;
  const gapX = ALTAR_SLOT_W + 14, gapY = ALTAR_SLOT_H + 10;
  const totalW = cols*gapX, totalH = rows*gapY;
  const ox = altar.x - totalW/2 + ALTAR_SLOT_W/2;
  const oy = altar.y - 210 - totalH + ALTAR_SLOT_H/2; // 从基地上方往上排
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      pos.push({x: ox + c*gapX, y: oy + r*gapY});
    }
  }
  return pos;
}
// 自动分配英雄路：优先分配到当前英雄最少的一路（兼顾AI与玩家召唤默认）
function assignHeroLane(side) {
  const counts = [0,0,0];
  for (const a of game.altars) if (a.side===side) for (const s of a.slots) if (s.unlocked) {
    if (typeof s.lane==='number') counts[s.lane] = (counts[s.lane]||0)+1;
  }
  // 同时统计场上存活英雄当前所在路（实时改路）
  for (const u of game.units) if (u.isHero && u.side===side && u.hp>0 && typeof u.lane==='number') counts[u.lane] = (counts[u.lane]||0)+1;
  let best = 1, min = counts[1];
  if (counts[0] < min) { best=0; min=counts[0]; }
  if (counts[2] < min) { best=2; min=counts[2]; }
  return best;
}

// 经验升级曲线：本级所需经验 = 200 + (lv-1)*120 + (lv-1)^2*20
function expToLevel(lv) {  return 200 + (lv-1)*120 + (lv-1)*(lv-1)*20;
}
const MAX_HERO_LEVEL = 10;
const EXP_SHARE_RANGE = Math.round(1500 * GEO); // 经验均分范围（大战场×3后）
const MINION_LEVEL_INTERVAL = 40; // 小兵每40秒升1级（对齐英雄升级中位节奏）

// 复活费用 = 造价 × 30% × (1 + 等级×10%)
function getReviveCost(unitType, level) {
  const def = UNIT_TYPES[unitType];
  if (!def) return 50;
  return Math.round(def.cost * 0.3 * (1 + level * 0.1));
}
// 复活时间（v14.21 改为按"局内时间"涨，对齐王者荣耀口径）
// 王者官方：初始 8s → 4分钟 20s → 20分钟 46s → 35分钟后封顶 60s，且与等级无关
// 本作一局 600~700s（约为王者节奏的 1/1.8），映射为：开局 8s，600 秒封顶 24s
// 为什么不再按等级：8+3Lv 那版全场都是 23s 罚站，实测胜率只有 0.083（12局赢1局）；
// 时间驱动的好处是前期几乎不罚站、越到后期代价越重，这才是王者的曲线形状
function getReviveTime(level) {
  // v14.22 结论：王者式"纯按局内时间、与等级无关"的曲线在本作不适用（实测 8→18s 胜率 0.167、
  // 8→24s 胜率 0.083，都低于按等级的 0.333）。原因是王者双方等级基本同步，罚站对两边一样；
  // 而本作等级差长期 -3.9，只有"按等级罚站"才能惩罚强者（敌方 Lv8 罚 26s、我方 Lv4 罚 16s），
  // 给劣势方喘息窗口。所以保留按等级，但已把整体时长比原版拉长 25%
  return 6 + level * 2.5;
}

// 创建祭坛
function createAltar(x, y, lane, side) {
  const slots = [];
  for (let i = 0; i < HEROES_PER_ALTAR; i++) {
    slots.push({
      unlocked: false,
      unitType: null,
      heroId: null,
      state: 'empty', // empty(未解锁) / alive(存活) / dead(阵亡待复活) / reviving(复活中)
      reviveTimer: 0,
      reviveCost: 0,
      lane: 1 // 英雄默认路（可随时在全屏界面调整）
    });
  }
  return {x, y, lane, side, slots, hp:3000, maxHp:3000, alive:true, armorType:'fort'};
}

