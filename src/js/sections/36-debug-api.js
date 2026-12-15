// ============ 调试API ============
window.__debug = {
  getLogs: function(filter) { return filter ? debugLogs.filter(l=>l.category===filter) : debugLogs.slice(); },
  clearLogs: function() { debugLogs.length = 0; },
  simulateClick: function(x, y) {
    const rect = canvas.getBoundingClientRect();
    let vx, vy;
    if (window.innerWidth < window.innerHeight) {
      // 竖屏旋转90°：逻辑→视觉反向映射
      vx = rect.left + (1 - y / CANVAS_H) * rect.width;
      vy = rect.top + (x / CANVAS_W) * rect.height;
    } else {
      vx = rect.left + x / CANVAS_W * rect.width;
      vy = rect.top + y / CANVAS_H * rect.height;
    }
    const ev = new MouseEvent('click', {
      clientX: vx, clientY: vy, bubbles: true
    });
    canvas.dispatchEvent(ev);
  },
  getState: function() { return { gold:game.gold, time:game.time, units:game.units.length, towers:game.towers.filter(t=>t.alive).length, viewX:viewX, viewY:viewY, theme:currentTheme, started:game.started, gameOver:game.gameOver, speed:game.speed }; },
  setTheme: function(name) { if(THEMES[name]){ applyTheme(name); render(); } },
  getUnitList: function() { return game.units.map(u=>({name:u.name,type:u.type,side:u.side,hp:Math.round(u.hp),maxHp:u.maxHp,level:u.level||1,x:Math.round(u.x),y:Math.round(u.y)})); },
  forceWin: function() { endGame(true); },
  forceLose: function() { endGame(false); },
  setGold: function(n) { game.gold = n; },
  setSpeed: function(n) { game.speed = n; },
  aiControlBoth: function(v) { if (v!==undefined) game.aiControlBoth = !!v; return !!game.aiControlBoth; },
  aiStats: function() { return game.aiStats; }
};

