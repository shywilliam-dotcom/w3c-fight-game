// ===== 图鉴 =====
let codexOpen = false, codexSel = 0;
let duelMode = false, duelPick = 0, duelA = null, duelB = null, duelLv = 6;
let duelTeamA = [], duelTeamB = []; // 多vs多阵容
const MAX_DUEL_TEAM = 5; // 每方最多5个单位
let duelAnim = null; // {a:{hp,maxHp,cd,anim}, b:{...}, time, done}
let globalCombatLog = []; // 全局战斗日志，doAttack写入，1v1读取
let currentLogSide = 'neutral'; // 当前日志所属阵营，doAttack/updateUnits自动设置
function pushCombatLog(msg, side) {
  globalCombatLog.push({msg, side: side || currentLogSide || 'neutral'});
  if (globalCombatLog.length > 200) globalCombatLog.shift();
}
let duelLogScroll = 0; // 日志滚动偏移（像素），0=底部
let duelLogAutoScroll = true; // 是否自动滚动到底部


