// ============ 调试日志 ============
const debugLogs = [];
function dlog(category, msg, data) {
  if (!DEBUG) return;
  const t = new Date();
  const ts = String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0')+':'+String(t.getSeconds()).padStart(2,'0')+'.'+String(t.getMilliseconds()).padStart(3,'0');
  const entry = { time: ts, category: category, msg: msg, data: data };
  debugLogs.push(entry);
  if (debugLogs.length > 1000) debugLogs.shift();
  if (typeof console !== 'undefined') {
    const extra = data !== undefined ? ' ' + JSON.stringify(data) : '';
    console.log('[' + ts + '][' + category + '] ' + msg + extra);
  }
}
const HUD_H = 60; // 顶部HUD栏高度
// v14.0: 逻辑分辨率改为「高度定死、宽度跟随窗口比例」，保证等比拉伸不变形（王者/澄海式横屏适配）
// 原来固定 1200×780 被拉伸到任意窗口，圆会变椭圆、单位像躺着——这是画面"粗糙"的根因之一
let CANVAS_W = 1200; const CANVAS_H = 780;
let VIEW_W = 1200; const VIEW_H = 720; // 视口尺寸（VIEW_W 跟随 CANVAS_W）
