// ============ v12.10 美化辅助系统 ============
// 圆角矩形路径
function rr(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w/2, h/2));
  ctx.beginPath();
  ctx.moveTo(x+r, y);
  ctx.arcTo(x+w, y, x+w, y+h, r);
  ctx.arcTo(x+w, y+h, x, y+h, r);
  ctx.arcTo(x, y+h, x, y, r);
  ctx.arcTo(x, y, x+w, y, r);
  ctx.closePath();
}
// 渐变面板（圆角 + 外阴影 + 边框，主题感知）
function drawPanel(x, y, w, h, borderColor, radius) {
  radius = radius || 10;
  const T = THEMES[currentTheme];
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  rr(ctx, x, y, w, h, radius);
  ctx.fillStyle = T.panel;
  ctx.fill();
  ctx.restore();
  // 边框
  rr(ctx, x, y, w, h, radius);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.stroke();
  // 顶部内高光条
  rr(ctx, x+3, y+3, w-6, 6, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();
}
// 立体按钮（上亮下暗渐变 + 圆角 + 底部阴影）
function drawButton(x, y, w, h, color, label, fontSize) {
  const radius = 6;
  // 底部阴影
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  const grad = ctx.createLinearGradient(0, y, 0, y+h);
  grad.addColorStop(0, shadeColor(color, 18));
  grad.addColorStop(0.5, color);
  grad.addColorStop(1, shadeColor(color, -18));
  rr(ctx, x, y, w, h, radius);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
  // 顶部高光
  rr(ctx, x+2, y+2, w-4, h/2-2, radius-2);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fill();
  // 文字
  ctx.fillStyle = textOn(color);
  ctx.font = 'bold ' + (fontSize||14) + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x+w/2, y+h/2);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'start';
}
// shade 对 rgba/hex 都安全的颜色明暗（基于已有 shade）
function shadeColor(c, p) {
  if (!c || c[0] !== '#') return c;
  try { return shade(c, p); } catch(e) { return c; }
}

// ---- 粒子系统 ----
const particles = [];
const MAX_PARTICLES = 200;
function addParticle(x, y, vx, vy, life, color, size) {
  if (particles.length >= MAX_PARTICLES) particles.shift();
  particles.push({x:x, y:y, vx:vx, vy:vy, life:life, maxLife:life, color:color, size:size});
}
function updateParticles(dt) {
  for (let i = particles.length-1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx*dt; p.y += p.vy*dt;
    p.vy += 80*dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}
function drawParticles() {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size*a, 0, Math.PI*2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function spawnHitSparks(x, y, color, n) {
  n = n||4;
  for (let i=0;i<n;i++){
    const ang = Math.random()*Math.PI*2;
    const sp = 80+Math.random()*140;
    addParticle(x, y, Math.cos(ang)*sp, Math.sin(ang)*sp - 50, 0.25+Math.random()*0.2, color, 2.5+Math.random()*2);
  }
}
function spawnDeathBurst(x, y, color, n) {
  n = n||10;
  for (let i=0;i<n;i++){
    const ang = Math.random()*Math.PI*2;
    const sp = 90+Math.random()*180;
    addParticle(x, y, Math.cos(ang)*sp, Math.sin(ang)*sp, 0.5+Math.random()*0.4, color, 3+Math.random()*3);
  }
}

// ---- 伤害数字 ----
const damageNums = [];
function addDamageNum(x, y, val, isCrit, isHeal, color) {
  if (damageNums.length > 80) return;
  damageNums.push({x: x+(Math.random()-0.5)*24, y: y, val: Math.round(val), life: 0.8, maxLife: 0.8, isCrit: !!isCrit, isHeal: !!isHeal, color: color});
}
function updateDamageNums(dt) {
  for (let i = damageNums.length-1; i >= 0; i--) {
    const d = damageNums[i];
    d.y -= 55*dt;
    d.life -= dt;
    if (d.life <= 0) damageNums.splice(i, 1);
  }
}
function drawDamageNums() {
  for (const d of damageNums) {
    const a = Math.max(0, d.life / d.maxLife);
    ctx.globalAlpha = a;
    if (d.isHeal) ctx.fillStyle = '#4CAF50';
    else if (d.isCrit) ctx.fillStyle = '#FFD700';
    else if (d.color) ctx.fillStyle = d.color;
    else ctx.fillStyle = '#ffffff';
    ctx.font = (d.isCrit?'bold 22px':'bold 14px') + ' sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    const txt = (d.isHeal?'+':'-') + d.val;
    ctx.strokeText(txt, d.x, d.y);
    ctx.fillText(txt, d.x, d.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'start';
}

// ---- 屏幕震动 ----
let shakeTime = 0, shakeDur = 0, shakeIntensity = 0;
function addShake(intensity, duration) {
  shakeIntensity = Math.max(shakeIntensity, intensity);
  shakeDur = Math.max(shakeDur, duration);
  shakeTime = shakeDur;
}
function updateShake(dt) {
  if (shakeTime > 0) {
    shakeTime -= dt;
    if (shakeTime <= 0) { shakeIntensity = 0; shakeDur = 0; }
  }
}
function getShakeOffset() {
  if (shakeTime <= 0) return {sx:0, sy:0};
  const k = shakeTime / shakeDur;
  return { sx: (Math.random()-0.5)*2*shakeIntensity*k, sy: (Math.random()-0.5)*2*shakeIntensity*k };
}

// ---- 草地纹理（offscreen 预生成，透明底）----
let grassPatternCanvas = null;
function buildGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 96;
  const g = c.getContext('2d');
  g.clearRect(0,0,96,96);
  let seed = 12345;
  const rnd = () => { seed = (seed*1103515245 + 12345) & 0x7fffffff; return seed/0x7fffffff; };
  for (let i=0;i<50;i++){
    const x = rnd()*96, y = rnd()*96;
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x,y); g.lineTo(x-1, y-3-rnd()*2); g.stroke();
  }
  for (let i=0;i<10;i++){
    const x = rnd()*96, y = rnd()*96;
    g.fillStyle = 'rgba(0,0,0,0.07)';
    g.beginPath(); g.arc(x,y,1.5+rnd()*2,0,Math.PI*2); g.fill();
  }
  grassPatternCanvas = c;
}

