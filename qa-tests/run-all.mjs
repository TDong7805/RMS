// Chạy mọi test tái hiện lỗi trong qa-tests/ và tóm tắt. Lọc theo tên: node qa-tests/run-all.mjs 004
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const filter = process.argv[2] ?? '';
const files = readdirSync(here).filter((f) => /^bug-.*\.mjs$/.test(f) && f.includes(filter)).sort();
const rows = [];
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(here, f)], { encoding: 'utf8', env: process.env });
  process.stdout.write(`\n=== ${f}\n${r.stdout}${r.stderr ? r.stderr.split('\n').slice(0, 6).join('\n') + '\n' : ''}`);
  const verdicts = [...r.stdout.matchAll(/^(BUG-[\d/]+):\s*(REPRODUCED|NOT REPRODUCED)/gm)].map((m) => `${m[1]} ${m[2]}`);
  rows.push(`${f.padEnd(52)} ${verdicts.length ? verdicts.join(' · ') : `LỖI CHẠY (exit ${r.status})`}`);
}
console.log('\n===== Tóm tắt\n' + rows.join('\n'));
