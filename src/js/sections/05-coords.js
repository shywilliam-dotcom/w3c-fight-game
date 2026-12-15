// ============ 大战场坐标系统 ============
// v14.43 地图扩容：基准设计尺寸仍是 4200×2160，GEO 是全局几何倍率
// 只用一处改倍率就能整张地图放大（塔位/野区/营地/路宽/AI 距离都从这里派生）
const GEO = 1.8;                // 全局几何倍率（基准 4200x2160）
const SPEED_MUL = 1.0;          // 赶路补偿：1.0 = 不补偿。实测 1.25 会让先手方优势被放大（补刀差 +7.8%→+41%、野怪 19:13→24:5），
                                // 故保持单位原速；地图放大后单局约 440s（7.3 分钟），仍在 MOBA 常见区间内
const WORLD_W = Math.round(4200 * GEO), WORLD_H = Math.round(2160 * GEO);
const SCALE = 3;
let zoom = 0.50;            // 视野缩放：<1 拉远看更多地图，>1 拉近看细节（默认0.56=较0.7缩小20%看更多地图）
const ZOOM_MIN = Math.round((0.45 / GEO) * 100) / 100, ZOOM_MAX = 1.2; // v14.43: 视野下限随 GEO 同步放开，保证大地图仍能拉远看全景
let zoomManual = false;    // 用户是否手动调过 zoom（避免竖屏自适应覆盖）
let viewX = 0, viewY = Math.round(480 * GEO);
// 视口边界限制
function clampView() {
  viewX = Math.max(0, Math.min(viewX, WORLD_W - VIEW_W/zoom));
  viewY = Math.max(0, Math.min(viewY, WORLD_H - VIEW_H/zoom));
  if(DEBUG) dlog('view', 'clampView -> ' + Math.round(viewX) + ',' + Math.round(viewY));
}
function setZoom(z) {
  zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
  zoomManual = true;
  clampView();
  if(DEBUG) dlog('view', 'setZoom -> ' + zoom.toFixed(2));
  render();
}
// 战场坐标→屏幕坐标
function toScreenX(x) { return x - viewX; }
function toScreenY(y) { return y - viewY; }
// 屏幕坐标→战场坐标
function toWorldX(x) { return x + viewX; }
function toWorldY(y) { return y + viewY; }

const LANE_Y = [390, 1080, 1770].map(v => Math.round(v * GEO)); // 三路y坐标（×3×GEO）
const LANE_NAMES = ['上路','中路','下路'];
// v14.45 主城后撤：150 → 100 基准（世界 270 → 180），敌方镜像 4050 → 4100。
// 目的：基地原来是三路交汇口，守方要同时挡三个方向；后撤后基地门前多出一段三路合流的
// 咽喉走廊，守方可以集中一点防守，攻方仍要从三条路分别压上来。
const MY_BASE_X = Math.round(100 * GEO);   // ×3×GEO
const EN_BASE_X = Math.round(4100 * GEO);  // ×3×GEO

// 计算道路上任意x处的中心y坐标（处理弯道，所有坐标×3）
// v14.43 参数化弯道：直道起止、控制点全部由 GEO 派生，地图放大后曲线形状严格等比
const ROAD_STRAIGHT_X0 = Math.round(1140 * GEO);  // 直道起点（我方弯道终点）
const ROAD_STRAIGHT_X1 = Math.round(3060 * GEO);  // 直道终点（敌方弯道起点）
const ROAD_BEND_MY = Math.round(600 * GEO);       // 我方弯道控制点 x
const ROAD_BEND_EN = Math.round(3600 * GEO);      // 敌方弯道控制点 x
function bezierSolveX(a, b, c, x) {
  // x(t) = a(1-t)^2 + 2b t(1-t) + c t^2，反解 t（取 [0,1] 内那支）
  const A = c - 2*b + a, B = 2*(b - a), C = a - x;
  const D = B*B - 4*A*C;
  if (D <= 0) return 0;
  const t1 = (-B + Math.sqrt(D)) / (2*A), t2 = (-B - Math.sqrt(D)) / (2*A);
  const pick = (t1 >= 0 && t1 <= 1) ? t1 : t2;
  return Math.max(0, Math.min(1, pick));
}
// v14.45b 路面折线缓存：画面上的路必须与 getRoadY（单位实际走的线）完全一致。
// 弯道形状已经改过两次，用 quadraticCurveTo 手写控制点必然与逻辑线漂移，这里直接按 getRoadY 采样。
let _lanePolyCache = null;
function lanePolyline(lane) {
  if (!_lanePolyCache) _lanePolyCache = [[], [], []];
  if (_lanePolyCache[lane].length) return _lanePolyCache[lane];
  const pts = [];
  const step = Math.max(6, Math.round(12 * GEO));
  for (let x = MY_BASE_X; x <= EN_BASE_X; x += step) pts.push([x, getRoadY(lane, x)]);
  pts.push([EN_BASE_X, getRoadY(lane, EN_BASE_X)]);
  _lanePolyCache[lane] = pts;
  return pts;
}
function getRoadY(lane, x) {
  const laneY = LANE_Y[lane];
  const baseY = LANE_Y[1];
  if (x >= ROAD_STRAIGHT_X0 && x <= ROAD_STRAIGHT_X1) return laneY; // 直道
  if (x < ROAD_STRAIGHT_X0) {
    // v14.45 我方弯道：P0(MY_BASE_X,baseY) P1(ROAD_BEND_MY,baseY) P2(ROAD_STRAIGHT_X0,laneY)
    // 控制点 y 也压在中路上 → 靠近基地那半段三条路几乎重合（合流咽喉），
    // 到 t 较大（接近直道）才展开成三条独立兵线。守方能在基地门口集中防守。
    const t = bezierSolveX(MY_BASE_X, ROAD_BEND_MY, ROAD_STRAIGHT_X0, x);
    return baseY + (laneY - baseY) * t * t;
  } else {
    // 敌方弯道（严格镜像）：P0(ROAD_STRAIGHT_X1,laneY) P1(ROAD_BEND_EN,baseY) P2(EN_BASE_X,baseY)
    const t = bezierSolveX(ROAD_STRAIGHT_X1, ROAD_BEND_EN, EN_BASE_X, x);
    return baseY + (laneY - baseY) * (1 - t) * (1 - t);
  }
}

// v14.4 野区走廊：英雄可在路间野区穿行转线，兵线仍锁三路（王者式）
// v14.38 真·左右镜像：两侧野区同宽（各 1140）且各自靠近自家基地（x→4200-x）
// 原 [480,1620]/[1960,3680] 宽度 1140 vs 1720 不对称
const WILD_BANDS = [{x0:480, x1:1620}, {x0:2580, x1:3720}].map(b => ({x0:Math.round(b.x0*GEO), x1:Math.round(b.x1*GEO)}));
function inWildBand(x) { return WILD_BANDS.some(b => x >= b.x0 && x <= b.x1); }
function nearestLaneByY(y) {
  let b = 0, md = Infinity;
  for (let i = 0; i < 3; i++) { const d = Math.abs(LANE_Y[i] - y); if (d < md) { md = d; b = i; } }
  return b;
}

// 兵营槽位（所有坐标×3）
const BARRACK_SLOTS = [
  {x:15, y:300, lane:0}, {x:15, y:540, lane:0},
  {x:195, y:300, lane:0}, {x:195, y:540, lane:0},
  {x:15, y:960, lane:1}, {x:15, y:1200, lane:1},
  {x:195, y:960, lane:1}, {x:195, y:1200, lane:1},
  {x:15, y:1620, lane:2}, {x:15, y:1860, lane:2},
  {x:195, y:1620, lane:2}, {x:195, y:1860, lane:2}
];
// v14.45b 塔位改为按道路派生：塔永远贴着自己守的那条路的路肩。
// 原来是一张写死的 [x,y] 坐标表（[570,885] 之类），弯道形状一改，塔就悬空在草地上，
// 看着不在路边、射程也只勉强够到路缘。现在给每座塔 (lane, x)，y 由 getRoadY 算出来。
// v14.46 塔密度按王者荣耀等比：单路（基地→基地 7200px）上高地塔 / 二塔 / 一塔分别在 14% / 26% / 40% 处
//   180 + 7200*0.14 = 1188 → 取 1200（高地塔，弯道咽喉里）
//   180 + 7200*0.26 = 2052 → 直道起点，二塔
//   180 + 7200*0.40 = 3060 → 直道中段靠中线，一塔
const TOWER_LANE_X = [1200, 2052, 3060];
const TOFF = 0;                                        // 塔立在路心（主人口径：立到各路中间，坐标好找、视觉清楚）
const MY_TOWER_POS = (() => {
  const arr = [];
  for (let lane = 0; lane < 3; lane++) {
    for (const tx of TOWER_LANE_X) arr.push([tx, Math.round(getRoadY(lane, tx)), lane, 0]);
  }
  return arr;
})();
