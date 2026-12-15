// ============ 主题配色系统 ============
const THEMES = {
  battle: {
    name:'战场', bg:'#141b17', battlefield:'#2f4234', road:'#5a4a32', roadBorder:'#3a2f1e',
    hud:'#1e2b22', hudBorder:'#3d5544', panel:'rgba(10,16,12,0.95)', panelBorder:'#C6A15B',
    textPrimary:'#F2F0E4', textSecondary:'#9FB0A0', textGold:'#F0C75E', accent:'#F0C75E',
    btnPrimary:'#4C9A5A', btnDanger:'#C1483C', btnSuccess:'#4C9A5A', btnWarning:'#D89A3E',
    minimapBg:'rgba(8,14,10,0.85)', minimapBorder:'#5a735f', selectedUnit:'#F0C75E'
  },
  dark: {
    name:'暗黑', bg:'#0f0f23', battlefield:'#3a3a5a', road:'#1e1e4a', roadBorder:'#0f3460',
    hud:'#2a3a5e', hudBorder:'#0f3460', panel:'rgba(0,0,0,0.92)', panelBorder:'#FF9800',
    textPrimary:'#ffffff', textSecondary:'#aaaaaa', textGold:'#FFD700', accent:'#FFD700',
    btnPrimary:'#4CAF50', btnDanger:'#e94560', btnSuccess:'#4CAF50', btnWarning:'#FF9800',
    minimapBg:'rgba(0,0,0,0.80)', minimapBorder:'#555555', selectedUnit:'#FFD700'
  },
  light: {
    name:'明快', bg:'#E8F0F8', battlefield:'#D4E4F0', road:'#B8CCE0', roadBorder:'#8FA8C0',
    hud:'#5B8DB8', hudBorder:'#3A6A94', panel:'rgba(255,255,255,0.95)', panelBorder:'#5B8DB8',
    textPrimary:'#1a1a2e', textSecondary:'#555555', textGold:'#B8860B', accent:'#B8860B',
    btnPrimary:'#4CAF50', btnDanger:'#e94560', btnSuccess:'#4CAF50', btnWarning:'#FF9800',
    minimapBg:'rgba(255,255,255,0.85)', minimapBorder:'#8FA8C0', selectedUnit:'#B8860B'
  },
  youth: {
    name:'热血', bg:'#1a0a0a', battlefield:'#3a1a1a', road:'#5a2a1a', roadBorder:'#8B2500',
    hud:'#8B2500', hudBorder:'#5a1a00', panel:'rgba(40,10,10,0.95)', panelBorder:'#FF6347',
    textPrimary:'#FFE4B5', textSecondary:'#DEB887', textGold:'#FFD700', accent:'#FF6347',
    btnPrimary:'#FF6347', btnDanger:'#8B0000', btnSuccess:'#4CAF50', btnWarning:'#FF9800',
    minimapBg:'rgba(20,5,5,0.85)', minimapBorder:'#8B2500', selectedUnit:'#FF6347'
  },
  girl: {
    name:'粉嫩', bg:'#2d1f2d', battlefield:'#4a3545', road:'#6B4E6B', roadBorder:'#8B5F8B',
    hud:'#8B5F8B', hudBorder:'#5a3f5a', panel:'rgba(50,30,50,0.92)', panelBorder:'#FF69B4',
    textPrimary:'#FFE4F1', textSecondary:'#DDA0DD', textGold:'#FFD700', accent:'#FF69B4',
    btnPrimary:'#FF69B4', btnDanger:'#C71585', btnSuccess:'#4CAF50', btnWarning:'#FFB6C1',
    minimapBg:'rgba(30,15,30,0.85)', minimapBorder:'#8B5F8B', selectedUnit:'#FF69B4'
  },
  business: {
    name:'商务', bg:'#000000', battlefield:'#1a1a1a', road:'#333333', roadBorder:'#555555',
    hud:'#1a3a5c', hudBorder:'#0d2a4a', panel:'rgba(0,0,0,0.97)', panelBorder:'#00BFFF',
    textPrimary:'#FFFFFF', textSecondary:'#CCCCCC', textGold:'#FFD700', accent:'#00BFFF',
    btnPrimary:'#00BFFF', btnDanger:'#F44336', btnSuccess:'#4CAF50', btnWarning:'#FF9800',
    minimapBg:'rgba(0,0,0,0.90)', minimapBorder:'#555555', selectedUnit:'#00BFFF'
  }
};
let currentTheme = 'battle';
function applyTheme(name) {
  if (!THEMES[name]) return;
  currentTheme = name;
  try { localStorage.setItem('td_theme_v14', name); } catch(e) {}
  const T = THEMES[name];
  // 动态设置DOM背景
  if (document.body) document.body.style.background = T.bg;
  const hudEl = document.getElementById('hud');
  if (hudEl) { hudEl.style.background = T.hud; hudEl.style.borderColor = T.hudBorder; }
  const cv = document.getElementById('gameCanvas');
  if (cv) cv.style.background = T.battlefield;
}
// 根据背景色亮度自动选择按钮文字颜色（黑/白）
function textOn(bg) {
  try {
    let c = bg.replace('#','');
    if (c.length === 3) c = c.split('').map(x=>x+x).join('');
    const n = parseInt(c, 16);
    if (isNaN(n)) return '#fff';
    const r = (n>>16)&255, g=(n>>8)&255, b=n&255;
    const lum = (0.299*r + 0.587*g + 0.114*b);
    return lum > 150 ? '#000' : '#fff';
  } catch(e) { return '#fff'; }
}

