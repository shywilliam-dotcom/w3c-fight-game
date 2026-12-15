import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
export const SIM = join(ROOT, 'tools/sim/comp-sim.cjs');
export const COMP_FILE = join(ROOT, 'tools/gates/comps-4d.json');
export const CAP = 1150;

export function arg(k, d) {
  const hit = process.argv.slice(2).find(a => a.startsWith(`--${k}=`));
  return hit ? hit.split('=').slice(1).join('=') : d;
}
export function flag(k) { return process.argv.slice(2).includes(`--${k}`); }

export const comps = JSON.parse(readFileSync(COMP_FILE, 'utf8'));

export function runSim({ game, compA, compB, lanemap, jit, outRel, outRoot, mirid }) {
  mkdirSync(outRoot, { recursive: true });
  const args = [SIM, resolve(ROOT, game), '--n=1', `--cap=${CAP}`, '--waves',
    `--lanemap=${lanemap}`, `--jit=${jit}`, `--comp=${compA}`, `--compb=${compB}`,
    `--out=${outRel}`];
  if (mirid) args.push('--miridcheck');
  return new Promise((ok) => {
    const p = spawn(process.execPath, args, {
      cwd: ROOT,
      env: { ...process.env, COMP_OUT_ROOT: outRoot },
    });
    let stdout = '', stderr = '';
    p.stdout.on('data', d => { stdout += d; });
    p.stderr.on('data', d => { stderr += d; });
    p.on('close', code => ok({ code, stdout, stderr }));
  });
}

export function readRow(outRoot, outRel) {
  const f = join(outRoot, outRel);
  if (!existsSync(f)) return null;
  const d = JSON.parse(readFileSync(f, 'utf8'));
  return d.rows && d.rows[0];
}

export function grade(r, midN) {
  if (!r) return 'ERR';
  if (midN) return 'MIDFAIL';
  if (r.invalid) return 'ERR';
  const hp = r.baseHp.my, en = r.baseHp.enemy;
  if (hp === 0 && en === 0) return 'PASS';
  if (r.capHit && hp === en && r.towersDown.my === r.towersDown.enemy) return 'PASS-stall';
  if (Math.abs(hp - en) <= 100 && Math.abs(r.towersDown.my - r.towersDown.enemy) <= 1) return 'MINOR';
  return 'MAJOR';
}

export function fields(r) {
  return {
    winner: r.winner,
    duration: r.duration,
    capHit: r.capHit,
    towersDown: r.towersDown,
    baseHp: r.baseHp,
    alive: r.alive,
  };
}

export function diffFields(a, b) {
  const da = fields(a), db = fields(b);
  const out = [];
  for (const k of Object.keys(da)) {
    if (JSON.stringify(da[k]) !== JSON.stringify(db[k])) out.push(`${k}: ${JSON.stringify(db[k])} -> ${JSON.stringify(da[k])}`);
  }
  return out;
}

export async function pool(jobs, workers, fn) {
  const results = new Array(jobs.length);
  let next = 0, done = 0;
  const t0 = Date.now();
  async function worker() {
    while (true) {
      const i = next++;
      if (i >= jobs.length) return;
      results[i] = await fn(jobs[i], i);
      done++;
      if (done % 5 === 0 || done === jobs.length) {
        const el = ((Date.now() - t0) / 1000).toFixed(0);
        process.stdout.write(`[${done}/${jobs.length}] ${el}s\n`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, worker));
  return results;
}

export function fmtDur(s) { return Number(s).toFixed(1); }

export function ensureClean(dir, resume) {
  if (resume) { mkdirSync(dir, { recursive: true }); return; }
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
}

export { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, join };
