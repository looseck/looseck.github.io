/**
 * 顺序运行 tests/ 下全部 *.test.mjs。
 * 运行：node tests/run-all.mjs [--site <dir>] [--chrome <path>] [--keep-artifacts]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const passThrough = process.argv.slice(2);
const files = fs.readdirSync(testsDir)
  .filter((file) => file.endsWith('.test.mjs'))
  .sort();

let failed = 0;
for (const file of files) {
  console.log(`\n===== ${file} =====`);
  const result = spawnSync(
    process.execPath,
    [path.join(testsDir, file), ...passThrough],
    { stdio: 'inherit' }
  );
  if (result.status !== 0) {
    failed += 1;
    console.log(`FAILED ${file} (exit ${result.status ?? 'signal'})`);
  }
}

console.log(`\nSUMMARY ${files.length - failed}/${files.length} test files passed`);
process.exit(failed ? 1 : 0);