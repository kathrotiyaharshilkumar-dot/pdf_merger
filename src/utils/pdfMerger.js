import { PDFDocument } from 'pdf-lib';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export async function mergePdfs(files, onProgress) {
  try {
    const mergedPdf = await PDFDocument.create();
    const totalFiles = files.length;

    for (let i = 0; i < totalFiles; i++) {
      const file = files[i];
      const arrayBuffer = await file.arrayBuffer();

      try {
        const pdfDoc = await PDFDocument.load(arrayBuffer);
        const copiedPages = await mergedPdf.copyPages(pdfDoc, pdfDoc.getPageIndices());
        copiedPages.forEach((page) => {
          mergedPdf.addPage(page);
        });
      } catch (err) {
        console.error(`Error loading PDF ${file.name}:`, err);
        // We could throw or just skip the corrupt PDF.
        // For now, throw to notify the user.
        throw new Error(`Could not process ${file.name}. It might be corrupted or encrypted.`, {
          cause: err,
        });
      }

      if (onProgress) {
        onProgress(Math.round(((i + 1) / totalFiles) * 100));
      }
    }

    const mergedPdfFile = await mergedPdf.save();
    return mergedPdfFile;
  } catch (error) {
    console.error('Failed to merge PDFs:', error);
    throw error;
  }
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
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const dotIdx = baseFilename.lastIndexOf('.');
  if (dotIdx === -1) {
    return `${baseFilename}-${stamp}.pdf`;
  }
  return `${baseFilename.slice(0, dotIdx)}-${stamp}${baseFilename.slice(dotIdx)}`;
}

export async function shareSavedPdf(uri, filename) {
  await Share.share({
    title: filename,
    text: 'Merged PDF created with MergePDF',
    url: uri,
    dialogTitle: 'Open or Share Merged PDF',
  });
}

export async function downloadMergedPdf(pdfBytes, filename = 'merged.pdf') {
  if (Capacitor.isNativePlatform()) {
    const base64Data = uint8ArrayToBase64(pdfBytes);
    const nativeFilename = buildTimestampedFilename(filename);
    const targetPath = `MergePDF/${nativeFilename}`;

    let savedResult;
    let savedLocation = 'Documents/MergePDF';

    try {
      savedResult = await Filesystem.writeFile({
        path: targetPath,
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

    try {
      await shareSavedPdf(savedResult.uri, nativeFilename);
    } catch (shareErr) {
      // User cancelling the Android share sheet should not be treated as a merge failure.
      console.warn('Share sheet dismissed or unavailable:', shareErr);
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
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return {
    mode: 'web',
    filename,
    uri: null,
    location: 'Downloads',
  };
}
