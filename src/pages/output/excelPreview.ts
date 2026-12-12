import type { ExportMetadata, SectionSpec } from './excelHandler';

export type ExcelPreviewKind = 'report' | 'errors';

export function createExcelPreviewCache(
  render: (
    kind: ExcelPreviewKind,
    sections: SectionSpec[],
    metadata: ExportMetadata,
  ) => Promise<string> = renderExcelPreview,
) {
  const entries: Partial<
    Record<
      ExcelPreviewKind,
      {
        key: string;
        html: Promise<string>;
      }
    >
  > = {};

  return (
    kind: ExcelPreviewKind,
    sections: SectionSpec[],
    metadata: Omit<ExportMetadata, 'exportAt'>,
  ) => {
    // A reopened preview is the same snapshot until its actual inputs change.
    // A real export still generates a new timestamp and does not use this cache.
    const key = JSON.stringify([sections, metadata]);
    const previous = entries[kind];
    if (previous?.key === key) return previous.html;
    const html = Promise.resolve()
      .then(() => render(kind, sections, { ...metadata, exportAt: Date.now() }))
      .catch((error) => {
        if (entries[kind]?.html === html) delete entries[kind];
        throw error;
      });
    entries[kind] = { key, html };
    return html;
  };
}

type PreviewLibraries = [
  Pick<
    typeof import('./excelHandler'),
    'buildExcelBuffer' | 'buildErrorStatsExcelBuffer'
  >,
  Pick<typeof import('xlsx'), 'read' | 'utils'>,
];

const loadPreviewLibraries = (): Promise<PreviewLibraries> =>
  Promise.all([import('./excelHandler'), import('xlsx')]);

export async function renderExcelPreview(
  kind: ExcelPreviewKind,
  sections: SectionSpec[],
  metadata: ExportMetadata,
  loadLibraries = loadPreviewLibraries,
) {
  const [excel, XLSX] = await loadLibraries();
  const build =
    kind === 'report'
      ? excel.buildExcelBuffer
      : excel.buildErrorStatsExcelBuffer;
  const bytes = await build(
    sections,
    { creator: 'Data Validation', created: new Date() },
    metadata,
  );
  const book = XLSX.read(bytes, { type: 'array' });
  return XLSX.utils.sheet_to_html(book.Sheets[book.SheetNames[0]], {
    id:
      kind === 'report' ? 'excel-preview-table' : 'excel-errors-preview-table',
  });
}
