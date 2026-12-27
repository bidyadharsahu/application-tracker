import React, { useEffect, useRef, useState } from "react";
import { FileText, Eye, Loader2 } from "lucide-react";
import { getSignedDocumentUrl } from "../lib/documents";
import {
  getCachedThumbnail,
  isImageFile,
  renderPdfThumbnail,
} from "../lib/pdfRenderer";

/**
 * GetMaterial-style live Page-1 document thumbnail box.
 * Supports persisted Supabase docs ({ file_path, file_name, document_type })
 * as well as local unsaved File objects ({ localFile, file_name }).
 */
export default function PdfThumbnail({
  doc,
  badgeLabel,
  tapLabel = "View",
  onClick,
  width = 96,
  height = 128,
}) {
  const containerRef = useRef(null);
  const cacheKey = doc?.file_path || (doc?.localFile ? `local:${doc.localFile.name}:${doc.localFile.size}:${doc.localFile.lastModified}` : null);
  const [thumbUrl, setThumbUrl] = useState(() => getCachedThumbnail(cacheKey));
  const [loading, setLoading] = useState(() => !getCachedThumbnail(cacheKey));
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "160px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    let objectUrlToRevoke = null;

    const existing = getCachedThumbnail(cacheKey);
    if (existing) {
      setThumbUrl(existing);
      setLoading(false);
      setFailed(false);
      return;
    }

    if (!visible || (!doc?.file_path && !doc?.localFile)) return;

    const load = async () => {
      setLoading(true);
      setFailed(false);
      try {
        const fileName = doc.file_name || doc.localFile?.name || "";
        const mimeType = doc.localFile?.type || "";

        if (isImageFile(fileName, mimeType)) {
          if (doc.localFile) {
            objectUrlToRevoke = URL.createObjectURL(doc.localFile);
            if (active) setThumbUrl(objectUrlToRevoke);
          } else {
            const signed = await getSignedDocumentUrl(doc.file_path);
            if (active) setThumbUrl(signed);
          }
          if (active) setLoading(false);
          return;
        }

        const source = doc.localFile ? doc.localFile : await getSignedDocumentUrl(doc.file_path);
        const dataUrl = await renderPdfThumbnail(source, cacheKey, Math.max(260, width * 3));
        if (active) {
          setThumbUrl(dataUrl);
          setLoading(false);
        }
      } catch {
        if (active) {
          setFailed(true);
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      active = false;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [visible, cacheKey, doc, width]);

  return (
    <button
      ref={containerRef}
      type="button"
      onClick={onClick}
      className="doc-thumb-card tg-press"
      style={{ width, height }}
      title={doc?.file_name || "Preview document"}
      aria-label={`Preview ${doc?.file_name || "document"}`}
    >
      {/* Top micro pill */}
      {badgeLabel && (
        <span className="doc-thumb-badge">{badgeLabel}</span>
      )}

      {/* Preview surface */}
      <div className="doc-thumb-surface">
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={doc?.file_name || "Document preview"}
            className="doc-thumb-img"
            draggable={false}
          />
        ) : loading ? (
          <div className="doc-thumb-placeholder">
            <Loader2 size={18} color="var(--blue)" style={{ animation: "spin .85s linear infinite" }} />
          </div>
        ) : (
          <div className="doc-thumb-placeholder">
            <FileText size={24} color={failed ? "var(--red)" : "var(--blue)"} strokeWidth={1.8} />
            <span style={{ fontSize: 10, fontWeight: 700, color: "var(--l3)", marginTop: 4 }}>
              PDF
            </span>
          </div>
        )}
      </div>

      {/* Bottom View strip */}
      <span className="doc-thumb-footer">
        <Eye size={11} strokeWidth={2.3} />
        <span>{tapLabel}</span>
      </span>
    </button>
  );
}
