#!/usr/bin/env node
// 产物自检：版本一致 / 资源无 404 / 无外链 / 音频在位 / 构建可复现。
import { readFileSync, existsSync, statSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const fails = [], notes = [];
const ok = (cond, msg, detail = '') => { if (cond) notes.push(`PASS ${msg}`); else fails.push(`${msg}${detail ? ' :: ' + detail : ''}`); };
const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex');
const V = JSON.parse(readFileSync(join(ROOT, 'version.json'), 'utf8'));

// 1. 版本单一来源
const playPath = join(ROOT, 'dist/play.html');
const indexPath = join(ROOT, 'dist/index.html');
ok(existsSync(playPath) && existsSync(indexPath), 'dist 产物存在', '先跑 npm run build');
const play = existsSync(playPath) ? readFileSync(playPath, 'utf8') : '';
const index = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : '';
const m = play.match(/const VERSION = '([^']+)'/);
ok(!!m, 'play.html 有 VERSION 常量');
ok(m && m[1] === V.engine, '版本统一：play.html = version.json', `${m && m[1]} vs ${V.engine}`);
ok(index.includes(V.product) && index.includes(V.engine), '版本统一：展示页含产品版本 + 引擎版本');
ok(index.split('</html>').length - 1 === 1, '展示页只有一份 </html>（旧版重复尾巴已清）', `实际 ${index.split('</html>').length - 1} 份`);
const readme = existsSync(join(ROOT, 'README.md')) ? readFileSync(join(ROOT, 'README.md'), 'utf8') : '';
ok(readme.includes(V.engine) && readme.includes(V.product), '版本统一：README = version.json');

// 1.5 文档单一源：docs/ 与 dist/docs/ 文件集合 + 字节一致
const walk = (dir, base = dir, out = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else out.push(relative(base, p).split('\\').join('/'));
  }
  return out;
};
const docsDir = join(ROOT, 'docs'), distDocs = join(ROOT, 'dist/docs');
const srcDocs = existsSync(docsDir) ? walk(docsDir).sort() : [];
const outDocs = existsSync(distDocs) ? walk(distDocs).sort() : [];
ok(srcDocs.length > 0, 'docs 源存在', docsDir);
ok(JSON.stringify(srcDocs) === JSON.stringify(outDocs), 'docs ↔ dist/docs 文件集合一致',
  `源 ${srcDocs.length} / 产物 ${outDocs.length}；缺 ${srcDocs.filter(f => !outDocs.includes(f)).join(',') || '无'}；多 ${outDocs.filter(f => !srcDocs.includes(f)).join(',') || '无'}`);
for (const f of srcDocs.filter(f => outDocs.includes(f))) {
  ok(sha(join(docsDir, f)) === sha(join(distDocs, f)), `docs 同步：${f}`);
}

// 2. 资源完整性（norm 18 张 + anim 8 单位）
const typeBlock = readFileSync(join(ROOT, 'src/js/sections/09-state.js'), 'utf8').match(/const typeToSprite = \{([\s\S]*?)\};/);
const sprites = typeBlock ? [...new Set([...typeBlock[1].matchAll(/'([a-z]+)'/g)].map(x => x[1]))] : [];
ok(sprites.length >= 18, 'typeToSprite 解析', `${sprites.length} 个`);
for (const s of sprites) {
  ok(existsSync(join(ROOT, 'assets/norm', s + '.png')), `norm 素材在位：${s}.png`);
  ok(existsSync(join(ROOT, 'dist/assets/norm', s + '.png')), `产物含 norm：${s}.png`);
}
const animDir = join(ROOT, 'assets/anim');
const units = existsSync(animDir) ? readdirSync(animDir).filter(d => existsSync(join(animDir, d, 'manifest.json'))) : [];
ok(units.length >= 8, '帧动画单位数 >= 8', `${units.length}`);
for (const u of units) {
  const man = JSON.parse(readFileSync(join(animDir, u, 'manifest.json'), 'utf8'));
  for (const st of Object.keys(man.frames || {})) {
    ok(existsSync(join(animDir, u, st + '.png')), `帧动画在位：${u}/${st}.png`);
    ok(existsSync(join(ROOT, 'dist/assets/anim', u, st + '.png')), `产物含帧动画：${u}/${st}.png`);
  }
}

// 3. 单文件、无外链
ok(!/<script[^>]+src\s*=/i.test(play), 'play.html 无外链 script');
ok(!/<link[^>]+href\s*=\s*["']https?:/i.test(play), 'play.html 无外链 CSS');
ok(!/@import\s+url\(['"]?https?:/i.test(play), 'play.html 无远程 @import');
ok(!/url\(\s*['"]?https?:/i.test(play), 'play.html 无远程 url()');

// 4. 音频层
ok(play.includes('AudioContext'), '音频：WebAudio 初始化在位');
ok(play.includes('AudioKit'), '音频：音效 API 在位');
ok(/id="audio-btn"/.test(play), '音频：静音按钮在位');

// 5. 构建可复现
const tmpA = mkdtempSync(join(tmpdir(), 'ccc-a-')), tmpB = mkdtempSync(join(tmpdir(), 'ccc-b-'));
try {
  const run = out => execFileSync(process.execPath, [join(ROOT, 'tools/build.mjs'), `--out=${out}`], { cwd: ROOT, encoding: 'utf8' });
  run(tmpA); run(tmpB);
  ok(sha(join(tmpA, 'play.html')) === sha(join(tmpB, 'play.html')), '构建可复现：play.html 两次构建同哈希');
  ok(sha(join(tmpA, 'index.html')) === sha(join(tmpB, 'index.html')), '构建可复现：index.html 两次构建同哈希');
  ok(sha(join(tmpA, 'play.html')) === sha(playPath), 'dist 产物与当前源码一致（先 build）');
} finally { rmSync(tmpA, { recursive: true, force: true }); rmSync(tmpB, { recursive: true, force: true }); }

// 6. 闸基线齐全
const baseDir = join(ROOT, 'tools/gates/baseline/idg');
const cases = existsSync(baseDir) ? readdirSync(baseDir).filter(f => /^r\d+_.*\.json$/.test(f)) : [];
ok(cases.length === 44, '44 条恒等闸基线齐全', `${cases.length}`);
const mx = existsSync(join(ROOT, 'tools/gates/baseline/mx_summary.json')) ? JSON.parse(readFileSync(join(ROOT, 'tools/gates/baseline/mx_summary.json'), 'utf8')) : null;
ok(mx && mx.pairs === 91 && Object.keys(mx.rows || {}).length === 91, '91 矩阵基线齐全', mx ? `${Object.keys(mx.rows || {}).length} 行` : '缺文件');

console.log(notes.join('\n'));
if (fails.length) {
  console.error('\nFAIL:\n' + fails.map(f => ' - ' + f).join('\n'));
  process.exit(1);
}
console.log(`\nOK：${notes.length} 项检查通过（${V.product} / 引擎 ${V.engine}）`);
