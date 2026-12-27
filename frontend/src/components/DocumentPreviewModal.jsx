import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  X, Download, ExternalLink, ZoomIn, ZoomOut, RotateCcw,
  FileText, Loader2, AlertCircle,
} from "lucide-react";
import { getDocBaseType, getSignedDocumentUrl } from "../lib/documents";
import { isImageFile, loadPdfDocument } from "../lib/pdfRenderer";
import { useI18n } from "../lib/i18n";

/**
 * NTA-style document preview modal popup:
 * - Centered clean paper-preview dialog over dimmed backdrop
 * - Prominent Cross (✕) close button in the top-right header + Close button in footer
 * - Multi-page PDF canvas rendering (works on Android/iOS/Desktop without forced downloads)
 * - Fallback iframe + direct download / open-in-tab actions
 */
export default function DocumentPreviewModal({
  open,
  doc,
  jobName,
  onClose,
}) {
  const { t } = useI18n();
  const [resolvedUrl, setResolvedUrl] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [renderError, setRenderError] = useState(false);
  const [useIframeFallback, setUseIframeFallback] = useState(false);
  const pagesContainerRef = useRef(null);
  const pdfInstanceRef = useRef(null);

  const fileName = doc?.file_name || doc?.localFile?.name || "Notification.pdf";
  const isImage = isImageFile(fileName, doc?.localFile?.type || "");

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  // Resolve URL + load PDF document
  useEffect(() => {
    if (!open || !doc) return;
    let active = true;
    let localObjUrl = null;

    setLoading(true);
    setRenderError(false);
    setUseIframeFallback(false);
    setNumPages(0);
    setZoom(1);

    const init = async () => {
      try {
        let sourceUrl = null;
        if (doc.localFile) {
          localObjUrl = URL.createObjectURL(doc.localFile);
          sourceUrl = localObjUrl;
        } else if (doc.file_path) {
          sourceUrl = await getSignedDocumentUrl(doc.file_path, 3600);
        } else if (doc.url) {
          sourceUrl = doc.url;
        }

        if (!active) return;
        setResolvedUrl(sourceUrl);

        if (isImage) {
          setNumPages(1);
          setLoading(false);
          return;
        }

        const pdf = await loadPdfDocument(doc.localFile ? doc.localFile : sourceUrl);
        if (!active) {
          try { await pdf.destroy(); } catch {}
          return;
        }
        pdfInstanceRef.current = pdf;
        setNumPages(pdf.numPages || 1);
        setLoading(false);
      } catch (err) {
        console.error("PDF preview load error:", err);
        if (active) {
          setRenderError(true);
          setLoading(false);
        }
      }
    };

    init();

    return () => {
      active = false;
      if (pdfInstanceRef.current) {
        try { pdfInstanceRef.current.destroy(); } catch {}
        pdfInstanceRef.current = null;
      }
      if (localObjUrl) URL.revokeObjectURL(localObjUrl);
    };
  }, [open, doc, isImage]);

  // Render PDF pages cleanly onto high-DPI canvases (first 3 eagerly, rest lazily on scroll)
  useEffect(() => {
    if (!open || isImage || loading || renderError || useIframeFallback) return;
    const pdf = pdfInstanceRef.current;
    const container = pagesContainerRef.current;
    if (!pdf || !container) return;

    let cancelled = false;
    let observer = null;
    const activeRenderTasks = new Set();

    const renderPageCanvas = async (pageNum, pageWrap, canvas, availWidth, dpr) => {
      if (cancelled || canvas.dataset.rendered === "1") return;
      canvas.dataset.rendered = "1";
      let renderTask = null;
      try {
        const page = await pdf.getPage(pageNum);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const displayScale = (availWidth / baseViewport.width) * zoom;
        const displayViewport = page.getViewport({ scale: displayScale });
        const renderViewport = page.getViewport({ scale: displayScale * dpr });

        canvas.width = Math.ceil(renderViewport.width);
        canvas.height = Math.ceil(renderViewport.height);
        canvas.style.width = `${Math.ceil(displayViewport.width)}px`;
        canvas.style.height = `${Math.ceil(displayViewport.height)}px`;

        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({ canvasContext: ctx, viewport: renderViewport });
        activeRenderTasks.add(renderTask);
        await renderTask.promise;
        page.cleanup();
      } catch (err) {
        if (cancelled || err?.name === "RenderingCancelledException") return;
        canvas.dataset.rendered = "0";
        console.error(`Failed to render page ${pageNum}:`, err);
      } finally {
        if (renderTask) activeRenderTasks.delete(renderTask);
      }
    };

    const setupPages = async () => {
      container.innerHTML = "";
      const availWidth = Math.max(260, Math.min(container.clientWidth - 24, 780));
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      // Estimate default page dimensions from page 1 so placeholders match aspect ratio
      const firstPage = await pdf.getPage(1);
      if (cancelled) return;
      const baseVp = firstPage.getViewport({ scale: 1 });
      const estW = Math.ceil(availWidth * zoom);
      const estH = Math.ceil((baseVp.height / baseVp.width) * availWidth * zoom);
      firstPage.cleanup();

      const items = [];
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const pageWrap = document.createElement("div");
        pageWrap.className = "nta-pdf-page-wrap";
        pageWrap.dataset.page = String(pageNum);

        const canvas = document.createElement("canvas");
        canvas.className = "nta-pdf-canvas";
        canvas.style.width = `${estW}px`;
        canvas.style.height = `${estH}px`;
        pageWrap.appendChild(canvas);

        if (pdf.numPages > 1) {
          const pageTag = document.createElement("div");
          pageTag.className = "nta-pdf-page-tag";
          pageTag.textContent = `${pageNum} / ${pdf.numPages}`;
          pageWrap.appendChild(pageTag);
        }

        container.appendChild(pageWrap);
        items.push({ pageNum, pageWrap, canvas });
      }

      if (typeof IntersectionObserver !== "undefined") {
        observer = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              const pageNum = Number(entry.target.dataset.page);
              const item = items[pageNum - 1];
              if (item) {
                renderPageCanvas(item.pageNum, item.pageWrap, item.canvas, availWidth, dpr);
              }
              observer?.unobserve(entry.target);
            });
          },
          { root: container.parentElement, rootMargin: "400px 0px" }
        );
        items.forEach((item) => {
          if (item.pageNum > 3) observer.observe(item.pageWrap);
        });
      }

      // Render first 3 pages immediately in order
      const eagerCount = typeof IntersectionObserver !== "undefined" ? Math.min(3, items.length) : items.length;
      for (let i = 0; i < eagerCount; i++) {
        if (cancelled) return;
        await renderPageCanvas(items[i].pageNum, items[i].pageWrap, items[i].canvas, availWidth, dpr);
      }
    };

    setupPages();

    return () => {
      cancelled = true;
      observer?.disconnect();
      activeRenderTasks.forEach((task) => {
        try { task.cancel(); } catch {}
      });
      activeRenderTasks.clear();
    };
  }, [open, isImage, loading, renderError, useIframeFallback, numPages, zoom]);

  if (!open || !doc) return null;

  const baseType = doc.document_type ? getDocBaseType(doc.document_type) : "notification";
  const docTypeKey = `doc_${baseType}`;
  const docTypeLabel = t(docTypeKey) === docTypeKey ? t("doc_notification") : t(docTypeKey);

  const handleDownload = async () => {
    if (!resolvedUrl) return;
    try {
      if (doc.localFile || resolvedUrl.startsWith("blob:")) {
        const a = document.createElement("a");
        a.href = resolvedUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
      const res = await fetch(resolvedUrl);
      if (!res.ok) throw new Error("Download fetch failed");
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch {
      window.open(resolvedUrl, "_blank", "noopener,noreferrer");
    }
  };

  const modalContent = (
    <div
      className="nta-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={fileName}
      data-testid="nta-document-preview-modal"
    >
      <div
        className="nta-modal-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── NTA-Style Top Header Bar with Cross (✕) ── */}
        <div className="nta-modal-header">
          <div className="nta-modal-title-group">
            <div className="nta-modal-icon">
              <FileText size={17} color="#1D4ED8" strokeWidth={2.2} />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="nta-modal-eyebrow">
                <span>{docTypeLabel}</span>
                {jobName && (
                  <>
                    <span style={{ opacity: 0.45 }}>·</span>
                    <span className="nta-modal-jobname">{jobName}</span>
                  </>
                )}
              </div>
              <div className="nta-modal-filename" title={fileName}>
                {fileName}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="nta-modal-close-x tg-press"
            aria-label={t("close_preview")}
            data-testid="nta-preview-close-x"
            title={t("close_preview")}
          >
            <X size={18} strokeWidth={2.6} />
          </button>
        </div>

        {/* ── Controls Toolbar ── */}
        <div className="nta-modal-toolbar">
          <span className="nta-modal-pages-badge">
            {loading
              ? t("loading_pdf")
              : isImage
                ? "1 / 1"
                : t("pages_count", { n: numPages || 1 })}
          </span>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))}
              className="nta-tool-btn tg-press"
              title="Zoom Out"
              disabled={loading || zoom <= 0.6}
            >
              <ZoomOut size={14} />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="nta-tool-btn tg-press"
              style={{ minWidth: 50, fontSize: 12, fontWeight: 700 }}
              title="Reset Zoom"
              disabled={loading}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(2)))}
              className="nta-tool-btn tg-press"
              title="Zoom In"
              disabled={loading || zoom >= 2.2}
            >
              <ZoomIn size={14} />
            </button>
            {zoom !== 1 && (
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="nta-tool-btn tg-press"
                title="Fit Width"
              >
                <RotateCcw size={13} />
              </button>
            )}
          </div>
        </div>

        {/* ── Document Canvas Viewport ── */}
        <div className="nta-modal-body">
          {loading ? (
            <div className="nta-modal-center-state">
              <Loader2 size={28} color="#1D4ED8" style={{ animation: "spin .85s linear infinite" }} />
              <div style={{ fontSize: 14, fontWeight: 600, color: "#475569", marginTop: 10 }}>
                {t("loading_pdf")}
              </div>
            </div>
          ) : isImage && resolvedUrl ? (
            <div className="nta-image-stage">
              <img
                src={resolvedUrl}
                alt={fileName}
                style={{
                  maxWidth: `${Math.round(zoom * 100)}%`,
                  width: zoom > 1 ? `${Math.round(zoom * 100)}%` : "auto",
                  maxHeight: zoom === 1 ? "100%" : "none",
                  borderRadius: 8,
                  boxShadow: "0 4px 18px rgba(0,0,0,0.16)",
                  background: "#fff",
                }}
              />
            </div>
          ) : renderError && !useIframeFallback ? (
            <div className="nta-modal-center-state">
              <AlertCircle size={30} color="#DC2626" />
              <div style={{ fontSize: 15, fontWeight: 700, color: "#0F172A", marginTop: 10 }}>
                {t("pdf_load_error")}
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap", justifyContent: "center" }}>
                {resolvedUrl && (
                  <>
                    <button
                      type="button"
                      onClick={() => setUseIframeFallback(true)}
                      className="nta-action-btn nta-action-secondary tg-press"
                    >
                      Try Browser Viewer
                    </button>
                    <a
                      href={resolvedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="nta-action-btn nta-action-primary tg-press"
                      style={{ textDecoration: "none" }}
                    >
                      <ExternalLink size={14} />
                      {t("open_new_tab")}
                    </a>
                  </>
                )}
              </div>
            </div>
          ) : useIframeFallback && resolvedUrl ? (
            <iframe
              src={resolvedUrl}
              title={fileName}
              style={{ width: "100%", height: "100%", border: "none", background: "#fff" }}
            />
          ) : (
            <div ref={pagesContainerRef} className="nta-pdf-pages" />
          )}
        </div>

        {/* ── NTA-Style Bottom Footer Bar ── */}
        <div className="nta-modal-footer">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {resolvedUrl && (
              <>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="nta-action-btn nta-action-secondary tg-press"
                >
                  <Download size={14} />
                  {t("download_pdf")}
                </button>
                <a
                  href={resolvedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nta-action-btn nta-action-secondary tg-press"
                  style={{ textDecoration: "none" }}
                >
                  <ExternalLink size={14} />
                  {t("open_new_tab")}
                </a>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="nta-action-btn nta-action-close tg-press"
            data-testid="nta-preview-close-btn"
          >
            <X size={15} strokeWidth={2.5} />
            {t("close_preview")}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
