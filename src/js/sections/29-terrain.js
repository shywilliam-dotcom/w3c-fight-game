// ============ v14.0 地形增强层（离屏缓存）============
// 设计参考 MOBA 战场分区：阵营半场染色 / 四块野区林地 / 地图边界岩壁 / 中央遗迹广场
const TERRAIN_SCALE = 0.5;
let terrainCanvas = null, terrainTheme = null;
const TERRAIN_W = Math.round(WORLD_W * TERRAIN_SCALE);
const TERRAIN_H = Math.round(WORLD_H * TERRAIN_SCALE);

// 四块野区（上下两条路之间的空地：y 570~900 / 1260~1590，中间留出中央广场）
// v14.40 野区「区域」真镜像（x→4200-x, y→2160-y）：两块各宽 1140，上下两条带关于 y=1080 对称
// 说明：美术纹理/树丛不做镜像（主人口径：纹理无所谓，只要功能与路线对称）
// v14.43 随 GEO 等比放大：宽 1140→1710、高 312→468（面积 2.25 倍），四块仍严格镜像
const WILD_ZONES = [
  { x: 480,  y: 578,  w: 1140, h: 312 },   // 上路-中路 左
  { x: 2580, y: 578,  w: 1140, h: 312 },   // 上路-中路 右（480 的镜像）
  { x: 480,  y: 1270, w: 1140, h: 312 },   // 中路-下路 左（578 的镜像）
  { x: 2580, y: 1270, w: 1140, h: 312 }    // 中路-下路 右
].map(z => ({ x: Math.round(z.x*GEO), y: Math.round(z.y*GEO), w: Math.round(z.w*GEO), h: Math.round(z.h*GEO) }));

