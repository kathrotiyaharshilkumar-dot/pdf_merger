import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  isNative: true,
  mergePdfsWithSummary: vi.fn(),
  downloadMergedPdf: vi.fn(),
  shareSavedPdf: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mockState.isNative,
  },
  registerPlugin: () => ({
    savePdf: vi.fn(),
  }),
}));

vi.mock('./utils/pdfMerger', async () => {
  const actual = await vi.importActual('./utils/pdfMerger');
  return {
    ...actual,
    mergePdfsWithSummary: mockState.mergePdfsWithSummary,
    downloadMergedPdf: mockState.downloadMergedPdf,
    shareSavedPdf: mockState.shareSavedPdf,
  };
});

import App from './App';

function createFakeFile(name, { type = 'application/pdf', size = 2048, lastModified = 1000 } = {}) {
  const file = new File(['%PDF-1.4'], name, { type, lastModified });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

function uploadFiles(container, files) {
  const input = container.querySelector('input[type="file"]');
  fireEvent.change(input, { target: { files } });
}

describe('MergePDF Redesigned App UI & full workflow', () => {
  beforeEach(() => {
    mockState.isNative = true;
    mockState.mergePdfsWithSummary.mockReset();
    mockState.downloadMergedPdf.mockReset();
    mockState.shareSavedPdf.mockReset();
    vi.spyOn(window, 'alert').mockImplementation(() => {});
  });

  it('filters non-PDFs, accepts Android files without MIME type, and enforces 300-PDF limit', () => {
    const { container } = render(<App />);

    expect(screen.getByText(/Phone Downloads\./i)).toBeInTheDocument();

    const pdfWithEmptyMime = createFakeFile('chapter10.pdf', { type: '' });
    const pdf2 = createFakeFile('chapter2.pdf');
    const txt = createFakeFile('notes.txt', { type: 'text/plain' });

    uploadFiles(container, [pdfWithEmptyMime, txt, pdf2]);
    expect(window.alert).toHaveBeenCalledWith('Some files were not PDFs and have been ignored.');
    expect(screen.getByText('2 / 300')).toBeInTheDocument();

    const batch299 = Array.from({ length: 299 }, (_, i) => createFakeFile(`extra-${i}.pdf`));
    uploadFiles(container, batch299);
    expect(window.alert).toHaveBeenCalledWith('You can only upload up to 300 PDFs at a time.');
    expect(screen.getByText('2 / 300')).toBeInTheDocument();
  });

  it('defaults to Option 1, supports search filter, deduplication, and custom dark Sort Modal', () => {
    const { container } = render(<App />);

    const files = [
      createFakeFile('doc10.pdf', { size: 5000 }),
      createFakeFile('doc2.pdf', { size: 100 }),
      createFakeFile('doc2.pdf', { size: 100 }),
      createFakeFile('appendix.pdf', { size: 9000 }),
    ];
    uploadFiles(container, files);

    // Deduplicate identical name + size
    fireEvent.click(screen.getByRole('button', { name: /Dedupe/i }));
    expect(screen.getByText('Removed 1 duplicate file.')).toBeInTheDocument();
    expect(screen.getByText('3 / 300')).toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: /choose sorting algorithm/i });
    expect(trigger).toHaveTextContent('1. Custom Numeric (Default)');

    fireEvent.click(screen.getByRole('button', { name: /Apply Sort/i }));
    expect([...container.querySelectorAll('.file-name')].map((el) => el.textContent)).toEqual([
      'doc2.pdf',
      'doc10.pdf',
      'appendix.pdf',
    ]);

    // Filter queue
    fireEvent.change(screen.getByLabelText('Filter files'), { target: { value: 'app' } });
    expect([...container.querySelectorAll('.file-name')].map((el) => el.textContent)).toEqual([
      'appendix.pdf',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

    // Open custom dark Sort Modal and select Option 8
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Choose Sort Algorithm' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /File Size \(Largest First\)/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent('8. File Size (Largest First)');
    expect([...container.querySelectorAll('.file-name')].map((el) => el.textContent)).toEqual([
      'appendix.pdf',
      'doc10.pdf',
      'doc2.pdf',
    ]);
  });

  it('supports nudge up/down, Pos input, page ranges, custom output filename, direct download & history', async () => {
    const mergedBytes = new Uint8Array([37, 80, 68, 70]);
    mockState.mergePdfsWithSummary.mockImplementation(async (entries, onProgress) => {
      onProgress(50, 1, 2);
      onProgress(100, 2, 2);
      return { bytes: mergedBytes, totalPages: 4, fileCount: entries.length };
    });
    mockState.downloadMergedPdf.mockResolvedValue({
      mode: 'native',
      filename: 'exam-notes-20261221.pdf',
      uri: 'content://media/external/downloads/99',
      location: 'Phone Downloads',
    });

    const { container } = render(<App />);

    uploadFiles(container, [createFakeFile('only.pdf')]);
    expect(screen.getByRole('button', { name: /Merge 1 PDFs/i })).toBeDisabled();

    uploadFiles(container, [createFakeFile('second.pdf')]);

    // Move second.pdf up using nudge button
    fireEvent.click(screen.getByRole('button', { name: 'Move second.pdf up' }));
    expect([...container.querySelectorAll('.file-name')].map((el) => el.textContent)).toEqual([
      'second.pdf',
      'only.pdf',
    ]);

    // Enter custom page range and output filename
    fireEvent.change(container.querySelectorAll('.page-range-input')[0], {
      target: { value: '1-2' },
    });
    fireEvent.change(screen.getByLabelText('Output File'), {
      target: { value: 'exam-notes' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Merge 2 PDFs/i }));

    await waitFor(() => {
      expect(screen.getByText(/Recent Merges \(This Session\)/i)).toBeInTheDocument();
    });

    expect(mockState.mergePdfsWithSummary).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ pageRange: '1-2' }),
        expect.objectContaining({ pageRange: '' }),
      ]),
      expect.any(Function)
    );
    expect(mockState.downloadMergedPdf).toHaveBeenCalledWith(mergedBytes, 'exam-notes.pdf');
    expect(screen.getAllByText(/exam-notes-20261221\.pdf/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Share \/ Open/i }));
    expect(mockState.shareSavedPdf).toHaveBeenCalledWith(
      'content://media/external/downloads/99',
      'exam-notes-20261221.pdf',
      mergedBytes
    );

    fireEvent.click(screen.getByRole('button', { name: 'Clear All' }));
    expect(screen.queryByRole('button', { name: /Merge/i })).not.toBeInTheDocument();
  });
});
