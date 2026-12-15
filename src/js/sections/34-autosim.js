// ============ 自动模拟 =====
let simRunning = false;
const UPGRADES = {
  melee: ['barbarian','paladin','fighter'],
  archer: ['musketeer','ranger','crossbow'],
  mage: ['arcane','ice','fire'],
  cannon: ['siege','rocket','tesla']
};

function startSimulation(rounds) {
  simRunning = true;
  const typeCount = {};
  let myWins = 0, enWins = 0, draws = 0;
  let totalTime = 0;
  let r = 0;
  
  function runNext() {
    if (r >= rounds) {
      simRunning = false;
      let html = '<div style="position:fixed;top:10px;left:10px;background:#000;color:#0f0;padding:15px;z-index:99999;font-size:14px;white-space:pre;border:2px solid #0f0;">';
      html += '=== 模拟结果（' + rounds + '局）===\n';
      html += '我方胜:' + myWins + ' 敌方胜:' + enWins + ' 平局:' + draws + '\n';
      html += '平均用时:' + (totalTime/rounds).toFixed(1) + '秒\n\n';
      html += '兵种使用率（胜者兵营）:\n';
      Object.entries(typeCount).sort((a,b)=>b[1]-a[1]).forEach(([t,c]) => {
        html += '  ' + t + ': ' + c + '次\n';
      });
      html += '<button onclick="this.parentElement.remove()" style="margin-top:10px;padding:5px 20px;">关闭</button></div>';
      document.body.insertAdjacentHTML('beforeend', html);
      return;
    }
    r++;
    
    initGame();
    // AI自动建兵营和升级（不再随机分配）
    
    if (rounds === 1) {
      // 观战模式：不手动update，让主循环正常跑
      simRunning = false; // 让主循环继续update
      game._watchMode = true;
      // 游戏结束后自动统计
      const checkEnd = setInterval(() => {
        if (game.gameOver) {
          clearInterval(checkEnd);
          const myBase = game.towers.find(t => t.isBase && t.side==='my');
          const enBase = game.towers.find(t => t.isBase && t.side==='enemy');
          let winner = 'draw';
          if (myBase.alive && !enBase.alive) winner = 'my';
          else if (!myBase.alive && enBase.alive) winner = 'enemy';
          console.log('观战结束，胜者:', winner, '用时:', game.time);
          game.barracks.forEach(b => {
            if (b.side === winner && b.alive) typeCount[b.unitType] = (typeCount[b.unitType]||0) + 1;
          });
          let html = '<div style="position:fixed;top:10px;left:10px;background:#000;color:#0f0;padding:15px;z-index:99999;font-size:14px;white-space:pre;border:2px solid #0f0;">';
          html += '=== 观战结束 ===\n胜者: ' + winner + '\n用时: ' + game.time.toFixed(1) + '秒\n\n胜者兵营兵种:\n';
          game.barracks.forEach(b => {
            if (b.side === winner && b.alive) html += '  ' + b.unitType + ' Lv' + b.level + '\n';
          });
          html += '<button onclick="this.parentElement.remove()" style="margin-top:10px;padding:5px 20px;">关闭</button></div>';
          document.body.insertAdjacentHTML('beforeend', html);
        }
      }, 1000);
      return;
    }
    
    // 快速模式：手动update
    let simTime = 0;
    function tick() {
      if (game.gameOver || simTime >= 600) {
        const myBase = game.towers.find(t => t.isBase && t.side==='my');
        const enBase = game.towers.find(t => t.isBase && t.side==='enemy');
        let winner = 'draw';
        if (myBase.alive && !enBase.alive) winner = 'my';
        else if (!myBase.alive && enBase.alive) winner = 'enemy';
        if (winner === 'my') myWins++;
        else if (winner === 'enemy') enWins++;
        else draws++;
        totalTime += game.time;
        if (winner !== 'draw') {
          game.barracks.forEach(b => {
            if (b.side === winner && b.alive) typeCount[b.unitType] = (typeCount[b.unitType]||0) + 1;
          });
        }
        setTimeout(runNext, 10);
        return;
      }
      for (let i = 0; i < 20; i++) {
        update(0.5);
        simTime += 0.5;
        if (game.gameOver) break;
      }
      setTimeout(tick, 0);
    }
    tick();
  }
  runNext();
}

