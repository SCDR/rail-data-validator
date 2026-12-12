import * as XLSX from 'xlsx';
import * as Excel from './excelHandler';
import { createExcelPreviewCache, renderExcelPreview } from './excelPreview';

const sections = [
  {
    title: '直轨-轨距',
    columns: [{ name: 'p1', label: '测点 1' }],
    values: { p1: 1435 },
    references: { p1: 1434 },
    errorColumns: ['p1'],
    errorReasons: { p1: ['模拟偏差'] },
  },
];

it('reuses previews per type and regenerates when rows or record metadata change', async () => {
  const render = jest.fn(async () => '<table></table>');
  const preview = createExcelPreviewCache(render);
  const first = preview('report', sections, { uid: 'record-a' });
  expect(preview('report', sections, { uid: 'record-a' })).toBe(first);
  await first;
  expect(render).toHaveBeenCalledTimes(1);

  await preview('errors', sections, { uid: 'record-a' });
  await preview('report', [{ ...sections[0], values: { p1: 1440 } }], {
    uid: 'record-a',
  });
  await preview('report', sections, { uid: 'record-b' });
  expect(render).toHaveBeenCalledTimes(4);
});

it('retries a failed preview', async () => {
  const render = jest
    .fn(async () => 'ready')
    .mockRejectedValueOnce(new Error('offline'));
  const preview = createExcelPreviewCache(render);
  await expect(preview('report', sections, {})).rejects.toThrow('offline');
  await expect(preview('report', sections, {})).resolves.toBe('ready');
});

it('preserves both preview tables from the original workbook conversion', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(1796882400000);
  try {
    const preview = createExcelPreviewCache((kind, rows, metadata) =>
      renderExcelPreview(kind, rows, metadata, async () => [Excel, XLSX]),
    );
    const metadata = {
      uid: 'record-a',
      operator: '测试员',
      project: '测试线路',
    };
    const cases = [
      ['report', 'excel-preview-table', Excel.buildExcelBuffer],
      [
        'errors',
        'excel-errors-preview-table',
        Excel.buildErrorStatsExcelBuffer,
      ],
    ] as const;
    for (const [kind, id, build] of cases) {
      const bytes = await build(sections, undefined, {
        ...metadata,
        exportAt: Date.now(),
      });
      const book = XLSX.read(bytes, { type: 'array' });
      const expected = XLSX.utils.sheet_to_html(
        book.Sheets[book.SheetNames[0]],
        { id },
      );
      await expect(preview(kind, sections, metadata)).resolves.toBe(expected);
    }
  } finally {
    clock.mockRestore();
  }
});
