// ============ 自适应尺寸 =====
// 王者荣耀式强制横屏：竖屏时整个游戏容器旋转90°横向填满竖屏，竖握也是满屏横屏画面，无竖屏选项
function resizeCanvas() {
  const cw = window.innerWidth, ch = window.innerHeight;
  const canvas = document.getElementById('gameCanvas');
  const gc = document.getElementById('game-container');
  // v14.0: 逻辑宽高比 = 视觉窗口宽高比（竖屏旋转后按视觉横屏算），等比拉伸，圆不再是椭圆
  const visW = cw < ch ? ch : cw;
  const visH = cw < ch ? cw : ch;
  CANVAS_W = Math.min(1960, Math.max(960, Math.round(CANVAS_H * (visW / visH))));
  VIEW_W = CANVAS_W;
  if (canvas.width !== CANVAS_W || canvas.height !== CANVAS_H) {
    canvas.width = CANVAS_W; canvas.height = CANVAS_H;
  }
  const ratio = CANVAS_W / CANVAS_H;
  if (cw < ch) {
    // 竖屏：容器旋转90°填满竖屏，canvas 铺满旋转后容器（纵向拉伸，王者同款强制横屏）
    gc.style.width = ch + 'px';
    gc.style.height = cw + 'px';
    gc.style.position = 'absolute';
    gc.style.top = '50%'; gc.style.left = '50%';
    gc.style.marginLeft = (-ch/2) + 'px';
    gc.style.marginTop = (-cw/2) + 'px';
    gc.style.transform = 'rotate(90deg)';
    gc.style.transformOrigin = 'center center';
    canvas.style.width = ch + 'px';
    canvas.style.height = cw + 'px';
  } else {
    // 横屏：canvas 铺满整个窗口（拉伸填满、贴左上角无空隙；顶部为资源条HUD，下方无黑边留空）
    gc.style.width = '100vw'; gc.style.height = '100vh';
    gc.style.position = ''; gc.style.top = ''; gc.style.left = '';
    gc.style.marginLeft = ''; gc.style.marginTop = '';
    gc.style.transform = '';
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
  }
  // 游戏仅横屏：默认视野拉远看更多地图并纵向居中，内容饱满不逼仄。用户手动调过后不再覆盖。
  if (!zoomManual) {
    zoom = 0.50;
    viewY = Math.max(0, (WORLD_H - VIEW_H/zoom)/2);
    viewX = 0;
    clampView();
  }
}
// 屏幕(clientX/Y) → canvas逻辑坐标；竖屏旋转90°时交换映射
function toCanvasXY(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const dx = clientX - rect.left, dy = clientY - rect.top;
  const ux = dx / rect.width, uy = dy / rect.height;
  if (window.innerWidth < window.innerHeight) {
    // 竖屏旋转90°(顺时针)：视觉横轴→逻辑Y，视觉纵轴反向→逻辑X
    return { cx: CANVAS_W*uy, cy: CANVAS_H*(1-ux) };
  }
  return { cx: ux*CANVAS_W, cy: uy*CANVAS_H };
}
window.addEventListener('resize', resizeCanvas);
window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 100));
resizeCanvas();

// 空格键开始游戏
document.addEventListener('keydown', e => {
  if (e.code === 'Space' && !game.started) {
    game.started = true;
    render();
  }
  // 视野缩放：+ / - 键（拉远 / 拉近）
  if (e.code === 'Equal' || e.code === 'NumpadAdd') { setZoom(zoom*0.8); }
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') { setZoom(zoom/0.8); }
  // v14.69i 调试：B 键切换「帧动画 / 立绘」现场对比
  if (e.code === 'KeyB' && !e.repeat) { ANIM.enable = ANIM.enable ? 0 : 1; }
  // v14.69i 桌面快捷键：Q 补刀 / W 反补（按住不放不连发）
  if (!e.repeat) {
    if (e.code === 'KeyQ') { lhPress('last'); }
    if (e.code === 'KeyW') { lhPress('deny'); }
  }
});

