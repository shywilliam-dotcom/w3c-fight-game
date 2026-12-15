#!/usr/bin/env node
// 44 条恒等闸：同阵容左右互换，六字段逐位比对 + MIRID 一票否决。
// 用法: node tools/gates/identity.mjs [--game=dist/play.html] [--workers=4] [--filter=r0] [--resume]
import {
  ROOT, comps, arg, flag, runSim, readRow, grade, diffFields, fields, pool,
  ensureClean, fmtDur, readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, join,
} from './lib.mjs';

const game = arg('game', 'dist/play.html');
const workers = +(arg('workers', 4));
const filter = arg('filter', '');
const resume = flag('resume');
const baseDir = join(ROOT, 'tools/gates/baseline/idg');
const runDir = join(ROOT, 'tools/gates/results/run-identity');
const outDir = join(ROOT, 'tools/gates/results');
ensureClean(runDir, resume);
mkdirSync(outDir, { recursive: true });

const SCENES = {
  '012j0': ['0,1,2', 0],
  '021j0': ['0,2,1', 0],
  '021j50': ['0,2,1', 50],
  '012j0_lm021': ['0,2,1', 0],
  '012j0_j1': ['0,1,2', 1],
};

const cases = readdirSync(baseDir)
  .filter(f => /^r\d+_.*\.json$/.test(f))
  .map(f => {
    const m = f.match(/^r(\d+)_(.+)\.json$/);
    const k = +m[1], scene = m[2];
    return { name: f.replace(/\.json$/, ''), k, scene, fd: SCENES[scene] };
  })
  .filter(c => c.fd && (!filter || c.name.includes(filter)))
  .sort((a, b) => a.k - b.k || a.scene.localeCompare(b.scene));

if (!cases.length) throw new Error('没有匹配的闸 case');

const rows = await pool(cases, workers, async (c) => {
  const [lm, jit] = c.fd;
  const comp = comps[c.k].join(',');
  const outRel = `${c.name}.json`;
  const sim = await runSim({ game, compA: comp, compB: comp, lanemap: lm, jit, outRel, outRoot: runDir, mirid: true });
  const midN = sim.stdout.split('\n').filter(l => l.startsWith('MIRID_FIRST')).length;
  if (sim.code !== 0 && !existsSync(join(runDir, outRel))) {
    return { ...c, midN, grade: 'ERR', err: (sim.stderr || '').trim().split('\n').slice(-2).join(' ') };
  }
  const r = readRow(runDir, outRel);
  const b = JSON.parse(readFileSync(join(baseDir, `${c.name}.json`), 'utf8')).rows[0];
  const diffs = r ? diffFields(r, b) : ['NO_RESULT'];
  return { ...c, midN, grade: grade(r, midN), row: r ? fields(r) : null, base: fields(b), diffs };
});

const bad = rows.filter(r => (r.grade !== 'PASS' && r.grade !== 'PASS-stall') || (r.diffs || []).length);
const counts = rows.reduce((m, r) => (m[r.grade] = (m[r.grade] || 0) + 1, m), {});

const md = [
  '# 44 条恒等闸（A=B）',
  '',
  `- 产物：\`${game}\``,
  `- 基线：\`tools/gates/baseline/idg\`（v14.72f 冻结集）`,
  `- 时间：${new Date().toISOString()}`,
  '',
  '| 套 | 场景 | 时长 | 胜方 | 基地血 my/en | 塔 my/en | cap | 判定 | 六字段 diff |',
  '|---|---|---|---|---|---|---|---|---|',
  ...rows.map(r => `| R${r.k} | ${r.scene} | ${r.row ? fmtDur(r.row.duration) : '-'} | ${r.row ? r.row.winner : '-'} | ${r.row ? r.row.baseHp.my + ' / ' + r.row.baseHp.enemy : '-'} | ${r.row ? r.row.towersDown.my + ' / ' + r.row.towersDown.enemy : '-'} | ${r.row && r.row.capHit ? 'Y' : '-'} | **${r.grade}** | ${(r.diffs || []).length} |`),
  '',
  `合计 ${rows.length} 条：${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join('，')}`,
  bad.length ? `\n不绿/有漂移：${bad.map(r => `${r.name}(${r.grade}${r.diffs.length ? ',diff=' + r.diffs.length : ''})`).join('，')}` : '\n全部 PASS，且与冻结基线六字段 + frames 逐位相同。',
  '',
].join('\n');

writeFileSync(join(outDir, 'identity.json'), JSON.stringify({ game, counts, rows }, null, 1));
writeFileSync(join(outDir, 'identity.md'), md);
console.log(md);
process.exit(bad.length ? 1 : 0);
