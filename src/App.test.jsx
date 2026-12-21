import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  isNative: true,
  mergePdfs: vi.fn(),
  downloadMergedPdf: vi.fn(),
  shareSavedPdf: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mockState.isNative,
  },
}));

vi.mock('./utils/pdfMerger', () => ({
  mergePdfs: mockState.mergePdfs,
  downloadMergedPdf: mockState.downloadMergedPdf,
  shareSavedPdf: mockState.shareSavedPdf,
}));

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

describe('MergePDF App UI & full workflow', () => {
  beforeEach(() => {
    mockState.isNative = true;
    mockState.mergePdfs.mockReset();
    mockState.downloadMergedPdf.mockReset();
    mockState.shareSavedPdf.mockReset();
    vi.spyOn(window, 'alert').mockImplementation(() => {});
  });

  it('filters non-PDFs, accepts Android files without MIME type by .pdf extension, and enforces 300-PDF limit', () => {
    const { container } = render(<App />);

    expect(screen.getByText(/on your device\./i)).toBeInTheDocument();

    const pdfWithEmptyMime = createFakeFile('chapter10.pdf', { type: '' });
    const pdf2 = createFakeFile('chapter2.pdf');
    const txt = createFakeFile('notes.txt', { type: 'text/plain' });

    uploadFiles(container, [pdfWithEmptyMime, txt, pdf2]);
    expect(window.alert).toHaveBeenCalledWith('Some files were not PDFs and have been ignored.');
    expect(screen.getByText('Selected Files (2/300)')).toBeInTheDocument();

    // Try adding 299 more -> 301 exceeds 300 limit
    const batch299 = Array.from({ length: 299 }, (_, i) => createFakeFile(`extra-${i}.pdf`));
    uploadFiles(container, batch299);
    expect(window.alert).toHaveBeenCalledWith('You can only upload up to 300 PDFs at a time.');
    expect(screen.getByText('Selected Files (2/300)')).toBeInTheDocument();
  });

  it('defaults to Option 1 (Custom Numeric) and lets user switch sorting algorithms via custom dark modal', () => {
    const { container } = render(<App />);

    const files = [
      createFakeFile('doc10.pdf', { size: 5000 }),
      createFakeFile('doc2.pdf', { size: 100 }),
      createFakeFile('appendix.pdf', { size: 9000 }),
    ];
    uploadFiles(container, files);

    const trigger = screen.getByRole('button', { name: /choose sorting algorithm/i });
    expect(trigger).toHaveTextContent('1. Custom Numeric (Default)');

    // Re-apply Option 1
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    const itemsAfterOpt1 = [...container.querySelectorAll('.file-name')].map((el) => el.textContent);
    expect(itemsAfterOpt1).toEqual(['doc2.pdf', 'doc10.pdf', 'appendix.pdf']);

    // Open custom sort modal and pick Option 8 (Largest First)
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Choose Sort Algorithm' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /File Size \(Largest First\)/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent('8. File Size (Largest First)');
    const itemsAfterSizeDesc = [...container.querySelectorAll('.file-name')].map(
      (el) => el.textContent
    );
    expect(itemsAfterSizeDesc).toEqual(['appendix.pdf', 'doc10.pdf', 'doc2.pdf']);
  });

  it('supports manual position input, item removal, clear all, and full merge + share flow', async () => {
    mockState.mergePdfs.mockImplementation(async (rawFiles, onProgress) => {
      onProgress(50);
      onProgress(100);
      return new Uint8Array([37, 80, 68, 70]);
    });
    mockState.downloadMergedPdf.mockResolvedValue({
      mode: 'native',
      filename: 'merged-document-20261221.pdf',
      uri: 'file:///docs/merged-document-20261221.pdf',
      location: 'Documents/MergePDF',
    });

    const { container } = render(<App />);

    // Single file -> merge disabled
    uploadFiles(container, [createFakeFile('only.pdf')]);
    expect(screen.getByRole('button', { name: /Merge 1 PDFs/i })).toBeDisabled();

    // Add second file -> merge enabled
    uploadFiles(container, [createFakeFile('second.pdf')]);
    const posInputs = container.querySelectorAll('.order-input');
    fireEvent.focus(posInputs[1]);
    fireEvent.change(posInputs[1], { target: { value: '1' } });
    fireEvent.blur(posInputs[1]);

    expect([...container.querySelectorAll('.file-name')].map((el) => el.textContent)).toEqual([
      'second.pdf',
      'only.pdf',
    ]);

    const mergeBtn = screen.getByRole('button', { name: /Merge 2 PDFs/i });
    expect(mergeBtn).toBeEnabled();
    fireEvent.click(mergeBtn);

    await waitFor(() => {
      expect(screen.getByText(/merged-document-20261221\.pdf/i)).toBeInTheDocument();
    });

    // Verify merged order matched UI order
    expect(mockState.mergePdfs.mock.calls[0][0].map((f) => f.name)).toEqual([
      'second.pdf',
      'only.pdf',
    ]);

    fireEvent.click(screen.getByRole('button', { name: /Share \/ Open/i }));
    expect(mockState.shareSavedPdf).toHaveBeenCalledWith(
      'file:///docs/merged-document-20261221.pdf',
      'merged-document-20261221.pdf'
    );

    // Remove and Clear All
    fireEvent.click(screen.getByRole('button', { name: 'Remove second.pdf' }));
    expect(screen.getByText('Selected Files (1/300)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear All' }));
    expect(screen.queryByText(/Selected Files/i)).not.toBeInTheDocument();
  });
});
