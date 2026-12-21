import { PDFDocument } from 'pdf-lib';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const DownloadsSaver = registerPlugin('DownloadsSaver');

export function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function sanitizeOutputFilename(rawName) {
  const trimmed = (rawName || '').trim().replace(/[\\/:*?"<>|]/g, '_');
  const base = trimmed || 'merged-document';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

export function parsePageRange(rangeInput, totalPages, fileName = 'PDF') {
  const cleaned = (rangeInput || '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'all') {
    return Array.from({ length: totalPages }, (_, i) => i);
  }

  const indices = [];
  const parts = cleaned.split(',');

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;

    if (/^\d+$/.test(part)) {
      const pageNum = parseInt(part, 10);
      if (pageNum < 1 || pageNum > totalPages) {
        throw new Error(
          `Invalid page ${pageNum} for ${fileName} (total pages: ${totalPages}).`
        );
      }
      indices.push(pageNum - 1);
    } else if (/^(\d+)\s*-\s*(\d+)$/.test(part)) {
      const match = part.match(/^(\d+)\s*-\s*(\d+)$/);
      const start = parseInt(match[1], 10);
      const end = parseInt(match[2], 10);

      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        throw new Error(
          `Invalid page range "${part}" for ${fileName} (total pages: ${totalPages}).`
        );
      }

      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        indices.push(p - 1);
      }
    } else {
      throw new Error(
        `Invalid page range format "${part}" for ${fileName}. Use e.g. "1-3, 5".`
      );
    }
  }

  if (indices.length === 0) {
    throw new Error(`No valid pages selected for ${fileName}.`);
  }

  return indices;
}

export async function mergePdfsWithSummary(itemsOrFiles, onProgress) {
  try {
    const mergedPdf = await PDFDocument.create();
    const totalFiles = itemsOrFiles.length;
    let totalPages = 0;

    for (let i = 0; i < totalFiles; i++) {
      const entry = itemsOrFiles[i];
      const file = entry && entry.file ? entry.file : entry;
      const pageRange = entry && entry.file ? entry.pageRange : '';
      const arrayBuffer = await file.arrayBuffer();

      let pdfDoc;
      try {
        pdfDoc = await PDFDocument.load(arrayBuffer);
      } catch (err) {
        console.error(`Error loading PDF ${file.name}:`, err);
        throw new Error(`Could not process ${file.name}. It might be corrupted or encrypted.`, {
          cause: err,
        });
      }

      const pageIndices = parsePageRange(pageRange, pdfDoc.getPageCount(), file.name);
      const copiedPages = await mergedPdf.copyPages(pdfDoc, pageIndices);
      copiedPages.forEach((page) => {
        mergedPdf.addPage(page);
      });
      totalPages += copiedPages.length;

      if (onProgress) {
        onProgress(Math.round(((i + 1) / totalFiles) * 100), i + 1, totalFiles);
      }
    }

    const bytes = await mergedPdf.save();
    return { bytes, totalPages, fileCount: totalFiles };
  } catch (error) {
    console.error('Failed to merge PDFs:', error);
    throw error;
  }
}

export async function mergePdfs(itemsOrFiles, onProgress) {
  const { bytes } = await mergePdfsWithSummary(itemsOrFiles, onProgress);
  return bytes;
}

function uint8ArrayToBase64(bytes) {
  const chunkSize = 0x8000;
  const chunks = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode.apply(null, slice));
  }
  return btoa(chunks.join(''));
}

function buildTimestampedFilename(baseFilename) {
  const safeBase = sanitizeOutputFilename(baseFilename);
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const dotIdx = safeBase.lastIndexOf('.');
  return `${safeBase.slice(0, dotIdx)}-${stamp}${safeBase.slice(dotIdx)}`;
}

export async function shareSavedPdf(uri, filename, pdfBytes = null) {
  let shareUri = uri;

  // MediaStore content:// URIs cannot always be shared directly by Capacitor Share;
  // write a temporary FileProvider-backed cache copy when bytes are available.
  if (pdfBytes && (!shareUri || shareUri.startsWith('content://'))) {
    const cacheResult = await Filesystem.writeFile({
      path: sanitizeOutputFilename(filename),
      data: uint8ArrayToBase64(pdfBytes),
      directory: Directory.Cache,
      recursive: true,
    });
    shareUri = cacheResult.uri;
  }

  await Share.share({
    title: filename,
    text: 'Merged PDF created with MergePDF',
    url: shareUri,
    dialogTitle: 'Open or Share Merged PDF',
  });
}

export async function downloadMergedPdf(pdfBytes, filename = 'merged-document.pdf') {
  const safeName = sanitizeOutputFilename(filename);

  if (Capacitor.isNativePlatform()) {
    const base64Data = uint8ArrayToBase64(pdfBytes);
    const nativeFilename = buildTimestampedFilename(safeName);

    try {
      const saved = await DownloadsSaver.savePdf({
        filename: nativeFilename,
        base64Data,
      });
      return {
        mode: 'native',
        filename: saved.filename || nativeFilename,
        uri: saved.uri,
        location: saved.location || 'Phone Downloads',
      };
    } catch (downloadsErr) {
      console.warn('DownloadsSaver unavailable, falling back to Filesystem:', downloadsErr);
    }

    let savedResult;
    let savedLocation = 'Documents/MergePDF';

    try {
      savedResult = await Filesystem.writeFile({
        path: `MergePDF/${nativeFilename}`,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      });
    } catch {
      savedLocation = 'App Cache';
      savedResult = await Filesystem.writeFile({
        path: nativeFilename,
        data: base64Data,
        directory: Directory.Cache,
        recursive: true,
      });
    }

    return {
      mode: 'native',
      filename: nativeFilename,
      uri: savedResult.uri,
      location: savedLocation,
    };
  }

  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return {
    mode: 'web',
    filename: safeName,
    uri: null,
    location: 'Downloads',
  };
}
