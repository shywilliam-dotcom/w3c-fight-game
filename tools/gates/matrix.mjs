#!/usr/bin/env node
// 91 条非对称矩阵：14 套阵容两两对打，对照冻结汇总（winner / duration）。
// 用法: node tools/gates/matrix.mjs [--game=dist/play.html] [--workers=4] [--resume] [--no-baseline]
import {
  ROOT, comps, arg, flag, runSim, readRow, grade, fmtDur, pool,
  ensureClean, readFileSync, writeFileSync, mkdirSync, join,
} from './lib.mjs';

const game = arg('game', 'dist/play.html');
const workers = +(arg('workers', 4));
const resume = flag('resume');
const reportOnly = flag('report-only');
const strict = !flag('no-baseline');
const runDir = join(ROOT, 'tools/gates/results/run-matrix');
const outDir = join(ROOT, 'tools/gates/results');
if (!reportOnly) ensureClean(runDir, resume);
mkdirSync(outDir, { recursive: true });

const base = JSON.parse(readFileSync(join(ROOT, 'tools/gates/baseline/mx_summary.json'), 'utf8'));
const pairs = [];
for (let a = 0; a < comps.length; a++) {
  for (let b = a + 1; b < comps.length; b++) pairs.push([a, b]);
}
if (pairs.length !== 91) throw new Error(`期望 91 对，实际 ${pairs.length}`);

function judge(a, b, r, err) {
  if (!r) return { a, b, grade: 'ERR', err };
  const key = `${a}_${b}`;
  const br = base.rows && base.rows[key];
  const diff = [];
  if (br) {
    if (r.winner !== br.winner) diff.push(`winner ${br.winner}->${r.winner}`);
    if (Math.abs(r.duration - br.duration) > 0.05) diff.push(`duration ${br.duration}->${r.duration}`);
  }
  return { a, b, grade: grade(r, 0), winner: r.winner, duration: r.duration, diff, hasBase: !!br };
}

let rows;
if (reportOnly) {
  rows = pairs.map(([a, b]) => judge(a, b, readRow(runDir, `p${a}_${b}.json`), 'NO_RESULT'));
} else {
  rows = await pool(pairs, workers, async ([a, b]) => {
    const outRel = `p${a}_${b}.json`;
    const sim = await runSim({
      game, compA: comps[a].join(','), compB: comps[b].join(','),
      lanemap: '0,1,2', jit: 0, outRel, outRoot: runDir, mirid: false,
    });
    return judge(a, b, readRow(runDir, outRel), (sim.stderr || '').trim().split('\n').slice(-2).join(' '));
  });
}

const diffs = rows.filter(r => r.diff && r.diff.length);
const draws = rows.filter(r => r.winner === 'draw');
const bad = rows.filter(r => r.grade === 'ERR' || r.grade === 'MIDFAIL' || r.winner === 'draw' || (strict && r.diff && r.diff.length));
const avg = rows.reduce((s, r) => s + (r.duration || 0), 0) / rows.length;
const under300 = rows.filter(r => r.duration <= 300).length;

const W = Array.from({ length: comps.length }, () => Array(comps.length).fill('—'));
for (const r of rows) {
  W[r.a][r.b] = r.winner === 'my' ? 'W' : (r.winner === 'enemy' ? 'L' : 'D');
  W[r.b][r.a] = r.winner === 'my' ? 'L' : (r.winner === 'enemy' ? 'W' : 'D');
}
const score = comps.map((_, i) => {
  const s = { W: 0, L: 0, D: 0 };
  for (let j = 0; j < comps.length; j++) if (i !== j) s[W[i][j]]++;
  return s;
});
const table = [
  '| A＼B | ' + comps.map((_, j) => `R${j}`).join(' | ') + ' | 胜-负-平 |',
  '|' + '---|'.repeat(comps.length + 2),
  ...comps.map((_, i) => `| **R${i}** | ` + W[i].map((v, j) => i === j ? '—' : v).join(' | ') + ` | ${score[i].W}-${score[i].L}-${score[i].D} |`),
];
const md = [
  '# 91 条非对称矩阵',
  '',
  `- 产物：\`${game}\``,
  `- 时间：${new Date().toISOString()}`,
  `- 平局：${draws.length}（目标 0）｜均值时长：${avg.toFixed(1)}s｜≤300s：${under300} 条`,
  `- 与冻结基线 winner/duration 漂移：${diffs.length} 条${strict ? '（严格模式）' : '（仅记录）'}`,
  '',
  '## 矩阵',
  ...table,
  '',
  diffs.length ? `## 漂移\n${diffs.map(r => `- R${r.a} vs R${r.b}: ${r.diff.join('，')}`).join('\n')}` : '',
  '',
].join('\n');

writeFileSync(join(outDir, 'matrix.json'), JSON.stringify({ game, draws: draws.length, avg, under300, diffs: diffs.length, rows }, null, 1));
writeFileSync(join(outDir, 'matrix.md'), md);
console.log(md.split('\n').slice(0, 12).join('\n'));
if (bad.length) console.log(`FAIL: ${bad.length} 条`);
else if (diffs.length) console.log(`OK: ${rows.length} 条完成，零平局；与冻结基线漂移 ${diffs.length} 条（--no-baseline 仅记录）`);
else console.log(`OK: ${rows.length} 条完成，零平局，与冻结基线零漂移`);
process.exit(bad.length ? 1 : 0);
