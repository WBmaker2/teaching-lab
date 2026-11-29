import { canvasToJpeg, compressedFromDataUrl, type CompressedImage } from './image';

const MAX_PAGES = 5;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_WIDTH = 1600;

export interface PdfPreview {
  pageCount: number;
  previewDataUrl: string;
}

export interface PdfRenderResult {
  pages: CompressedImage[];
  pageCount: number;
}

type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<{
    getViewport: (options: { scale: number }) => { width: number; height: number };
    render: (options: {
      canvasContext: CanvasRenderingContext2D;
      viewport: { width: number; height: number };
    }) => { promise: Promise<void> };
    cleanup: () => void;
  }>;
};

interface PdfHandle {
  doc: PdfDocument;
  destroy: () => Promise<void>;
}

async function loadPdf(file: File): Promise<PdfHandle> {
  if (file.size > MAX_FILE_BYTES) throw new Error('FILE_SIZE');
  const pdfjs = await import('pdfjs-dist');
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const data = new Uint8Array(await file.arrayBuffer());
  try {
    const loadingTask = pdfjs.getDocument({
      data,
      cMapUrl: '/pdfjs/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: '/pdfjs/standard_fonts/',
      useSystemFonts: true,
    });
    const doc = (await loadingTask.promise) as unknown as PdfDocument;
    return { doc, destroy: () => loadingTask.destroy() };
  } catch {
    throw new Error('PDF_RENDER');
  }
}

function makeCanvas(width: number, height: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('CANVAS_UNAVAILABLE');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

async function renderPage(
  doc: PdfDocument,
  pageNumber: number,
  targetWidth: number,
): Promise<{ canvas: HTMLCanvasElement; dataUrl: string }> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(3, Math.max(1, targetWidth / Math.max(1, base.width)));
  const viewport = page.getViewport({ scale });
  const { canvas, context } = makeCanvas(viewport.width, viewport.height);
  try {
    await page.render({ canvasContext: context, viewport }).promise;
  } finally {
    page.cleanup();
  }
  let dataUrl = canvasToJpeg(canvas, MAX_WIDTH, 0.8);
  if (dataUrl.length > 3_600_000) dataUrl = canvasToJpeg(canvas, 1200, 0.65);
  return { canvas, dataUrl };
}

/** PDF 1쪽을 미리보기용으로 렌더링한다. */
export async function inspectPdf(file: File): Promise<PdfPreview> {
  let handle: PdfHandle | null = null;
  try {
    handle = await loadPdf(file);
    const page = await renderPage(handle.doc, 1, 900);
    return {
      pageCount: handle.doc.numPages,
      previewDataUrl: page.dataUrl,
    };
  } catch (error) {
    if (error instanceof Error && (error.message === 'FILE_SIZE' || error.message === 'CANVAS_UNAVAILABLE')) {
      throw error;
    }
    throw new Error('PDF_RENDER');
  } finally {
    if (handle) await handle.destroy().catch(() => undefined);
  }
}

/** PDF 앞 5쪽을 1,600px JPEG로 렌더링한다. */
export async function renderPdfPages(
  file: File,
  onProgress?: (done: number, total: number) => void,
): Promise<PdfRenderResult> {
  let handle: PdfHandle | null = null;
  try {
    handle = await loadPdf(file);
    const total = Math.min(handle.doc.numPages, MAX_PAGES);
    const pages: CompressedImage[] = [];
    for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
      const rendered = await renderPage(handle.doc, pageNumber, MAX_WIDTH);
      pages.push(compressedFromDataUrl(rendered.dataUrl, rendered.canvas.width, rendered.canvas.height));
      onProgress?.(pageNumber, total);
    }
    return { pages, pageCount: handle.doc.numPages };
  } catch (error) {
    if (error instanceof Error && (error.message === 'FILE_SIZE' || error.message === 'CANVAS_UNAVAILABLE')) {
      throw error;
    }
    throw new Error('PDF_RENDER');
  } finally {
    if (handle) await handle.destroy().catch(() => undefined);
  }
}
