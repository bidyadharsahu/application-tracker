import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf";

// Serve the copied worker from /public so Webpack/Vercel never choke on worker bundling
const publicUrl = (typeof process !== "undefined" && process.env && process.env.PUBLIC_URL) || "";
pdfjsLib.GlobalWorkerOptions.workerSrc = `${publicUrl}/pdf.worker.min.js`;

const thumbnailCache = new Map();
const pendingThumbnails = new Map();

export function isImageFile(fileName = "", mimeType = "") {
  if (mimeType && mimeType.startsWith("image/")) return true;
  return /\.(png|jpe?g|webp|gif|bmp)$/i.test(fileName);
}

export function isPdfFile(fileName = "", mimeType = "") {
  if (mimeType === "application/pdf") return true;
  return /\.pdf$/i.test(fileName);
}

async function resolvePdfData(source) {
  if (typeof File !== "undefined" && source instanceof File) {
    return new Uint8Array(await source.arrayBuffer());
  }
  if (typeof Blob !== "undefined" && source instanceof Blob) {
    return new Uint8Array(await source.arrayBuffer());
  }
  if (source instanceof ArrayBuffer) {
    return new Uint8Array(source);
  }
  return { url: source, withCredentials: false };
}

export async function loadPdfDocument(source) {
  const input = await resolvePdfData(source);
  const task = pdfjsLib.getDocument(
    typeof input === "object" && input.url
      ? { url: input.url, withCredentials: false }
      : { data: input }
  );
  return task.promise;
}

export function getCachedThumbnail(cacheKey) {
  return cacheKey ? thumbnailCache.get(cacheKey) || null : null;
}

/**
 * Renders page 1 of a PDF (or caches a local/remote thumbnail) into a crisp data URL.
 * Destroys the PDF instance immediately after rendering so mobile memory stays low.
 */
export async function renderPdfThumbnail(source, cacheKey, targetWidth = 300) {
  if (cacheKey && thumbnailCache.has(cacheKey)) {
    return thumbnailCache.get(cacheKey);
  }
  if (cacheKey && pendingThumbnails.has(cacheKey)) {
    return pendingThumbnails.get(cacheKey);
  }

  const job = (async () => {
    let pdf = null;
    try {
      pdf = await loadPdfDocument(source);
      const page = await pdf.getPage(1);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.max(0.5, targetWidth / baseViewport.width);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext("2d", { alpha: false });
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport }).promise;
      page.cleanup();

      const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
      if (cacheKey) thumbnailCache.set(cacheKey, dataUrl);
      return dataUrl;
    } finally {
      if (pdf) {
        try { await pdf.destroy(); } catch {}
      }
      if (cacheKey) pendingThumbnails.delete(cacheKey);
    }
  })();

  if (cacheKey) pendingThumbnails.set(cacheKey, job);
  return job;
}
