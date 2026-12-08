import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertMmToUnit,
  convertUnitToMm,
  createDefaultPrintTemplate,
  paginateRowsForPaper,
  resolvePhysicalPaperDimensions,
} from './printLayoutLogic';

test('resolvePhysicalPaperDimensions supports A4, F4, and Custom in Portrait and Landscape', () => {
  const base = createDefaultPrintTemplate('subject_teacher');

  const a4Portrait = resolvePhysicalPaperDimensions({ ...base, paperSize: 'A4', orientation: 'portrait' });
  assert.equal(a4Portrait.widthMm, 210);
  assert.equal(a4Portrait.heightMm, 297);

  const a4Landscape = resolvePhysicalPaperDimensions({ ...base, paperSize: 'A4', orientation: 'landscape' });
  assert.equal(a4Landscape.widthMm, 297);
  assert.equal(a4Landscape.heightMm, 210);

  const f4Portrait = resolvePhysicalPaperDimensions({ ...base, paperSize: 'F4', orientation: 'portrait' });
  assert.equal(f4Portrait.widthMm, 215);
  assert.equal(f4Portrait.heightMm, 330);

  const f4Landscape = resolvePhysicalPaperDimensions({ ...base, paperSize: 'F4', orientation: 'landscape' });
  assert.equal(f4Landscape.widthMm, 330);
  assert.equal(f4Landscape.heightMm, 215);

  const customLandscape = resolvePhysicalPaperDimensions({
    ...base,
    paperSize: 'Custom',
    orientation: 'landscape',
    customWidthMm: convertUnitToMm(20, 'cm'),
    customHeightMm: convertUnitToMm(28, 'cm'),
  });
  assert.equal(customLandscape.widthMm, 280);
  assert.equal(customLandscape.heightMm, 200);
  assert.equal(convertMmToUnit(215, 'cm'), 21.5);
});

test('paginateRowsForPaper never splits rows and keeps signature on the final page', () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({ id: i + 1 }));
  const pages = paginateRowsForPaper(rows, {
    contentHeightPt: 500,
    firstPageHeaderPt: 110,
    tableHeaderPt: 26,
    rowHeightPt: 24,
    summaryAndSignaturePt: 140,
    repeatHeader: true,
  });

  assert.ok(pages.length >= 2);
  const totalRows = pages.reduce((sum, p) => sum + p.rows.length, 0);
  assert.equal(totalRows, 30);
  assert.equal(pages[0].showHeader, true);
  assert.equal(pages[1].showHeader, true);
  assert.equal(pages[pages.length - 1].showSummaryAndSignature, true);
  for (let i = 0; i < pages.length - 1; i++) {
    assert.equal(pages[i].showSummaryAndSignature, false);
  }
});
