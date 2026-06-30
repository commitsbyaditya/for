// Lightweight runnable check (no test framework): `npm run test:financial`.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { analyzeTransactionsCsv } from './financial.js';

const here = dirname(fileURLToPath(import.meta.url));
const fx = (name: string) => readFileSync(join(here, '..', 'fixtures', name), 'utf8');

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error('  ✗ ' + msg);
    process.exitCode = 1;
  } else {
    console.log('  ✓ ' + msg);
  }
}

console.log('clean case:');
const clean = analyzeTransactionsCsv(fx('case1_clean.csv'), { declaredIncome: 1010000 });
const cleanHigh = clean.signals.filter((s) => s.severity === 'high' || s.severity === 'medium');
assert(cleanHigh.length === 0, `no medium/high signals on clean data (got ${cleanHigh.length})`);

console.log('fabricated case:');
const fab = analyzeTransactionsCsv(fx('case3_fabricated.csv'));
const benford = fab.signals.find((s) => s.source === 'Benford analysis');
assert(!!benford, "Benford's Law violation flagged on fabricated data");
const round = fab.signals.find((s) => s.source === 'Round-number clustering');
assert(!!round, 'round-number clustering flagged on fabricated data');
const dup = fab.signals.find((s) => s.source === 'Duplicate detection');
assert(!!dup, 'duplicate amounts flagged on fabricated data');

console.log('\nDone.');
