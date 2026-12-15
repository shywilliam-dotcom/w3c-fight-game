#!/usr/bin/env node
// 可复现构建：src/ 模块 → dist/ 单文件。零依赖。
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const arg = (k, d) => {
  const hit = argv.find(a => a.startsWith(`--${k}=`));
  return hit ? hit.split('=').slice(1).join('=') : d;
};

const versionFile = JSON.parse(readFileSync(join(ROOT, 'version.json'), 'utf8'));
const engine = arg('engine', versionFile.engine);
const product = arg('product', versionFile.product);
const buildDate = arg('date', versionFile.date);
const outArg = arg('out', 'dist');
const outDir = outArg.startsWith('/') ? outArg : join(ROOT, outArg);

const manifest = JSON.parse(readFileSync(join(ROOT, 'src/js/manifest.json'), 'utf8'));
let js = manifest.map(f => readFileSync(join(ROOT, 'src/js/sections', f), 'utf8')).join('');
if (!/const VERSION = '[^']*';/.test(js)) throw new Error('未找到 const VERSION 声明，版本注入失败');
js = js.replace(/const VERSION = '[^']*';/, `const VERSION = '${engine}';`);
const css = readFileSync(join(ROOT, 'src/styles/main.css'), 'utf8');

const page = readFileSync(join(ROOT, 'src/page.template.html'), 'utf8')
  .replace('@@CSS@@', () => css)
  .replace('@@JS@@', () => js);
const index = readFileSync(join(ROOT, 'src/index.template.html'), 'utf8')
  .replaceAll('@@PRODUCT@@', product)
  .replaceAll('@@ENGINE@@', engine)
  .replaceAll('@@BUILD_DATE@@', buildDate);

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'play.html'), page);
writeFileSync(join(outDir, 'index.html'), index);

// 资源与文档：产物目录自包含，file:// 与静态服务器都能直接打开
if (existsSync(join(ROOT, 'assets'))) cpSync(join(ROOT, 'assets'), join(outDir, 'assets'), { recursive: true });
for (const f of ['PRD.md', '对称收敛-直写清单.md', 'README.md']) {
  if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(outDir, f));
}
if (existsSync(join(ROOT, 'shots'))) cpSync(join(ROOT, 'shots'), join(outDir, 'shots'), { recursive: true });
if (existsSync(join(ROOT, 'docs'))) cpSync(join(ROOT, 'docs'), join(outDir, 'docs'), { recursive: true });

const sha = b => createHash('sha256').update(b).digest('hex').slice(0, 16);
console.log(JSON.stringify({
  out: outDir,
  engine, product, buildDate,
  play: { bytes: Buffer.byteLength(page), sha256: sha(page), version: page.match(/const VERSION = '([^']+)'/)[1] },
  index: { bytes: Buffer.byteLength(index), sha256: sha(index) }
}, null, 1));
