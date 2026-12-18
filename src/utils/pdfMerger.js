import { PDFDocument } from 'pdf-lib';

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
        throw new Error(`Could not process ${file.name}. It might be corrupted or encrypted.`);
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

export function downloadMergedPdf(pdfBytes, filename = 'merged.pdf') {
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
