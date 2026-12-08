import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateLegerRow,
  DEFAULT_LEGER_SUBJECTS,
  formatIndonesianDecimal,
  parseExcelClipboardTsv,
  parseLegerScoreInput,
} from './legerCalculations.ts';

test('calculateLegerRow ignores empty/null scores and preserves explicit 0 in average denominator', () => {
  const subjects = [
    { key: 'pai' },
    { key: 'pp' },
    { key: 'bi' },
    { key: 'mtk' },
  ];

  // 2 filled (80, 90), 2 blank -> sum 170, avg 85.00
  const r1 = calculateLegerRow({ pai: 80, pp: 90, bi: null, mtk: undefined }, subjects);
  assert.equal(r1.filledCount, 2);
  assert.equal(r1.totalScore, 170);
  assert.equal(r1.averageScore, 85);

  // Explicit 0 IS counted -> 3 filled (80, 90, 0) -> avg 170 / 3 = 56.67
  const r2 = calculateLegerRow({ pai: 80, pp: 90, bi: 0, mtk: null }, subjects);
  assert.equal(r2.filledCount, 3);
  assert.equal(r2.totalScore, 170);
  assert.equal(r2.averageScore, 56.67);

  // All blank -> sum 0, avg 0
  const r3 = calculateLegerRow({}, subjects);
  assert.equal(r3.filledCount, 0);
  assert.equal(r3.totalScore, 0);
  assert.equal(r3.averageScore, 0);
});

test('parseLegerScoreInput handles comma decimals, zero, blank, and bounds', () => {
  assert.deepEqual(parseLegerScoreInput(''), { valid: true, value: null });
  assert.deepEqual(parseLegerScoreInput('0'), { valid: true, value: 0 });
  assert.deepEqual(parseLegerScoreInput('88,5'), { valid: true, value: 88.5 });
  assert.deepEqual(parseLegerScoreInput('91.25'), { valid: true, value: 91.25 });
  assert.equal(parseLegerScoreInput('105').valid, false);
  assert.equal(parseLegerScoreInput('-5').valid, false);
  assert.equal(parseLegerScoreInput('abc').valid, false);
});

test('formatIndonesianDecimal and Excel clipboard TSV parsing', () => {
  assert.equal(formatIndonesianDecimal(88, 2), '88,00');
  assert.equal(formatIndonesianDecimal(87.333, 2), '87,33');
  const grid = parseExcelClipboardTsv('85\t90\t78\r\n88\t92\t80\r\n');
  assert.equal(grid.length, 2);
  assert.deepEqual(grid[0], ['85', '90', '78']);
  assert.deepEqual(grid[1], ['88', '92', '80']);
  assert.equal(DEFAULT_LEGER_SUBJECTS.length, 8);
});
