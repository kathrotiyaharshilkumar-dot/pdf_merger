import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PDFDocument } from 'pdf-lib';

const mockState = vi.hoisted(() => ({
  isNative: false,
  writeFile: vi.fn(),
  share: vi.fn(),
  savePdfToDownloads: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mockState.isNative,
  },
  registerPlugin: () => ({
    savePdf: mockState.savePdfToDownloads,
  }),
}));

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'DOCUMENTS', Cache: 'CACHE' },
  Filesystem: {
    writeFile: mockState.writeFile,
  },
}));

vi.mock('@capacitor/share', () => ({
  Share: {
    share: mockState.share,
  },
}));

import {
  mergePdfs,
  mergePdfsWithSummary,
  downloadMergedPdf,
  shareSavedPdf,
  parsePageRange,
  sanitizeOutputFilename,
} from './pdfMerger';

async function createMockPdfFile(name, pageWidths) {
  const doc = await PDFDocument.create();
  for (const width of pageWidths) {
    doc.addPage([width, 500]);
  }
  const bytes = await doc.save();
  return {
    name,
    size: bytes.length,
    type: 'application/pdf',
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

describe('pdfMerger capabilities', () => {
  beforeEach(() => {
    mockState.isNative = false;
    mockState.writeFile.mockReset();
    mockState.share.mockReset();
    mockState.savePdfToDownloads.mockReset();
  });

  it('sanitizes output filenames and parses page ranges accurately', () => {
    expect(sanitizeOutputFilename('  my/report:2026  ')).toBe('my_report_2026.pdf');
    expect(sanitizeOutputFilename('')).toBe('merged-document.pdf');

    expect(parsePageRange('', 5)).toEqual([0, 1, 2, 3, 4]);
    expect(parsePageRange('1-3, 5', 5)).toEqual([0, 1, 2, 4]);
    expect(parsePageRange('4-2', 5)).toEqual([3, 2, 1]);
    expect(() => parsePageRange('1-9', 5, 'test.pdf')).toThrow(/Invalid page range/);
    expect(() => parsePageRange('abc', 5, 'test.pdf')).toThrow(/Invalid page range format/);
  });

  it('merges multiple PDFs with custom page ranges, preserves page widths, and reports progress', async () => {
    const pdf1 = await createMockPdfFile('1.pdf', [210, 220, 230]);
    const pdf2 = await createMockPdfFile('2.pdf', [310, 320]);
    const progressEvents = [];

    const { bytes, totalPages, fileCount } = await mergePdfsWithSummary(
      [
        { file: pdf1, pageRange: '1, 3' },
        { file: pdf2, pageRange: '2' },
      ],
      (p) => progressEvents.push(p)
    );

    expect(progressEvents).toEqual([50, 100]);
    expect(totalPages).toBe(3);
    expect(fileCount).toBe(2);

    const mergedDoc = await PDFDocument.load(bytes);
    expect(mergedDoc.getPageCount()).toBe(3);
    expect(mergedDoc.getPages().map((p) => p.getWidth())).toEqual([210, 230, 320]);
  });

  it('supports merging the full 300-PDF capacity in a single batch', async () => {
    const templatePdf = await createMockPdfFile('template.pdf', [300]);
    const templateBuf = await templatePdf.arrayBuffer();
    const files = Array.from({ length: 300 }, (_, i) => ({
      name: `doc-${i + 1}.pdf`,
      size: templateBuf.byteLength,
      type: 'application/pdf',
      arrayBuffer: async () => templateBuf.slice(0),
    }));

    const mergedBytes = await mergePdfs(files);
    const mergedDoc = await PDFDocument.load(mergedBytes);
    expect(mergedDoc.getPageCount()).toBe(300);
  }, 15000);

  it('throws descriptive error when a PDF is corrupted or encrypted', async () => {
    const badBytes = new Uint8Array([1, 2, 3, 4]);
    const badFile = {
      name: 'broken.pdf',
      size: 4,
      type: 'application/pdf',
      arrayBuffer: async () => badBytes.buffer,
    };

    await expect(mergePdfs([badFile])).rejects.toThrow(
      'Could not process broken.pdf. It might be corrupted or encrypted.'
    );
  });

  it('downloads via Blob anchor on web platform', async () => {
    mockState.isNative = false;
    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const res = await downloadMergedPdf(new Uint8Array([37, 80, 68, 70]), 'final-report');
    expect(res).toEqual({
      mode: 'web',
      filename: 'final-report.pdf',
      uri: null,
      location: 'Downloads',
    });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    clickSpy.mockRestore();
  });

  it('saves directly to Phone Downloads on native Android and supports fallback + cache share', async () => {
    mockState.isNative = true;
    mockState.savePdfToDownloads.mockResolvedValueOnce({
      uri: 'content://media/external/downloads/42',
      filename: 'custom-2026.pdf',
      location: 'Phone Downloads',
    });

    const res1 = await downloadMergedPdf(new Uint8Array([37, 80, 68, 70]), 'custom');
    expect(res1).toEqual({
      mode: 'native',
      filename: 'custom-2026.pdf',
      uri: 'content://media/external/downloads/42',
      location: 'Phone Downloads',
    });
    expect(mockState.savePdfToDownloads).toHaveBeenCalledTimes(1);
    expect(mockState.share).not.toHaveBeenCalled();

    // Sharing a content:// URI writes a cache copy for FileProvider
    mockState.writeFile.mockResolvedValueOnce({ uri: 'file:///cache/custom-2026.pdf' });
    await shareSavedPdf(res1.uri, res1.filename, new Uint8Array([37, 80, 68, 70]));
    expect(mockState.share).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'file:///cache/custom-2026.pdf' })
    );

    // Fallback to Cache if DownloadsSaver & Documents fail
    mockState.savePdfToDownloads.mockRejectedValueOnce(new Error('Downloads unavailable'));
    mockState.writeFile
      .mockRejectedValueOnce(new Error('Scoped storage denied'))
      .mockResolvedValueOnce({ uri: 'file:///cache/fallback.pdf' });

    const res2 = await downloadMergedPdf(new Uint8Array([37, 80, 68, 70]), 'merged-document.pdf');
    expect(res2.location).toBe('App Cache');
    expect(res2.uri).toBe('file:///cache/fallback.pdf');
  });
});
