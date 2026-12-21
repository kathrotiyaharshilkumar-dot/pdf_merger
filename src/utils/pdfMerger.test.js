import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PDFDocument } from 'pdf-lib';

const mockState = vi.hoisted(() => ({
  isNative: false,
  writeFile: vi.fn(),
  share: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mockState.isNative,
  },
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

import { mergePdfs, downloadMergedPdf } from './pdfMerger';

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
  });

  it('merges multiple PDFs in exact order, preserves page dimensions, and reports progress', async () => {
    const pdf1 = await createMockPdfFile('1.pdf', [210, 220]);
    const pdf2 = await createMockPdfFile('2.pdf', [310]);
    const progressEvents = [];

    const mergedBytes = await mergePdfs([pdf1, pdf2], (p) => progressEvents.push(p));
    expect(progressEvents).toEqual([50, 100]);

    const mergedDoc = await PDFDocument.load(mergedBytes);
    expect(mergedDoc.getPageCount()).toBe(3);
    expect(mergedDoc.getPages().map((p) => p.getWidth())).toEqual([210, 220, 310]);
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

    const res = await downloadMergedPdf(new Uint8Array([37, 80, 68, 70]), 'merged-document.pdf');
    expect(res).toEqual({
      mode: 'web',
      filename: 'merged-document.pdf',
      uri: null,
      location: 'Downloads',
    });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    clickSpy.mockRestore();
  });

  it('saves to Documents/MergePDF and opens Share sheet on native Android, with Cache fallback', async () => {
    mockState.isNative = true;
    mockState.writeFile.mockResolvedValueOnce({ uri: 'file:///docs/MergePDF/merged.pdf' });
    mockState.share.mockResolvedValueOnce({});

    const res1 = await downloadMergedPdf(new Uint8Array([37, 80, 68, 70]), 'merged-document.pdf');
    expect(res1.mode).toBe('native');
    expect(res1.location).toBe('Documents/MergePDF');
    expect(res1.uri).toBe('file:///docs/MergePDF/merged.pdf');
    expect(mockState.writeFile).toHaveBeenCalledWith(
      expect.objectContaining({ directory: 'DOCUMENTS', recursive: true })
    );
    expect(mockState.share).toHaveBeenCalledTimes(1);

    // Fallback to Cache if Documents write throws and tolerate Share dismissal
    mockState.writeFile.mockReset();
    mockState.share.mockReset();
    mockState.writeFile
      .mockRejectedValueOnce(new Error('Scoped storage denied'))
      .mockResolvedValueOnce({ uri: 'file:///cache/merged.pdf' });
    mockState.share.mockRejectedValueOnce(new Error('Share canceled'));

    const res2 = await downloadMergedPdf(new Uint8Array([37, 80, 68, 70]), 'merged-document.pdf');
    expect(res2.mode).toBe('native');
    expect(res2.location).toBe('App Cache');
    expect(res2.uri).toBe('file:///cache/merged.pdf');
  });
});
