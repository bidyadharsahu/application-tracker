import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { X, Save, Loader2, FileUp, Eye, Trash2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { parseFlexDate, toDisplayDate } from "../lib/utils-date";
import {
  getDocBaseType,
  isDocPreviewEnabled,
  listJobDocuments,
  pickFeaturedDocument,
} from "../lib/documents";
import PdfThumbnail from "./PdfThumbnail";
import DocumentPreviewModal from "./DocumentPreviewModal";
import { useI18n } from "../lib/i18n";

const F = ({ label, children }) => (
  <div><label className="ios-label">{label}</label>{children}</div>
);

function formatFileSize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function JobFormModal({ open, onClose, onSave, initial, prefill, existingDocs = [] }) {
  const { t } = useI18n();
  const [form, setForm] = useState({
    job_name: "", start_date: "", last_date: "", last_time: "",
    exam_date: "", tags: "", apply_link: "",
    app_username: "", app_password: "", notes: "",
  });
  const [saving, setSaving] = useState(false);
  const [persistedDocs, setPersistedDocs] = useState([]);
  const [pendingNotificationFile, setPendingNotificationFile] = useState(null);
  const [pendingExtraDocs, setPendingExtraDocs] = useState([]);
  const [docsToDelete, setDocsToDelete] = useState([]);
  const [showPdfPreview, setShowPdfPreview] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const panelRef = useRef(null);
  const notifInputRef = useRef(null);
  const existingDocsRef = useRef(existingDocs);
  existingDocsRef.current = existingDocs;
  const previewTouchedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    const b = initial || {}, p = prefill || {};
    setForm({
      job_name:     p.job_name     || b.job_name     || "",
      start_date:   toDisplayDate(p.start_date  || b.start_date  || ""),
      last_date:    toDisplayDate(p.last_date   || b.last_date   || ""),
      last_time:    p.last_time    || b.last_time    || "",
      exam_date:    toDisplayDate(p.exam_date   || b.exam_date   || ""),
      tags:         p.tags         || b.tags         || "",
      apply_link:   p.apply_link   || b.apply_link   || "",
      app_username: p.app_username || b.app_username || "",
      app_password: p.app_password || b.app_password || "",
      notes:        p.notes        || b.notes        || "",
    });

    const initialDocs = existingDocsRef.current || [];
    const initialFeatured = pickFeaturedDocument(initialDocs);
    previewTouchedRef.current = false;
    setShowPdfPreview(initialFeatured ? isDocPreviewEnabled(initialFeatured) : true);

    setPendingNotificationFile(null);
    setPendingExtraDocs([]);
    setDocsToDelete([]);
    setDragOver(false);
    setPreviewDoc(null);
    setPersistedDocs(initialDocs);

    if (initial?.id) {
      listJobDocuments(initial.id)
        .then((rows) => {
          setPersistedDocs(rows);
          if (!previewTouchedRef.current) {
            const featured = pickFeaturedDocument(rows);
            setShowPdfPreview(featured ? isDocPreviewEnabled(featured) : true);
          }
        })
        .catch(() => {});
    }

    setTimeout(() => panelRef.current?.scrollTo?.(0, 0), 50);
  }, [open, initial, prefill]);

  const set = useCallback((k, v) => setForm(f => ({ ...f, [k]: v })), []);

  const deletedIds = useMemo(
    () => new Set(docsToDelete.map((d) => d.id)),
    [docsToDelete]
  );

  const visiblePersistedDocs = useMemo(
    () => persistedDocs.filter((d) => !deletedIds.has(d.id)),
    [persistedDocs, deletedIds]
  );

  const activeNotificationDoc = useMemo(
    () => visiblePersistedDocs.find((d) => getDocBaseType(d.document_type) === "notification") || null,
    [visiblePersistedDocs]
  );

  const otherPersistedDocs = useMemo(
    () => visiblePersistedDocs.filter((d) => getDocBaseType(d.document_type) !== "notification"),
    [visiblePersistedDocs]
  );

  const handleSelectNotificationFile = (file) => {
    if (!file) return;
    if (file.size > 45 * 1024 * 1024) {
      toast.error("File must be under 45 MB");
      return;
    }
    if (activeNotificationDoc) {
      setDocsToDelete((prev) =>
        prev.some((d) => d.id === activeNotificationDoc.id)
          ? prev
          : [...prev, activeNotificationDoc]
      );
    }
    setPendingNotificationFile(file);
  };

  const handleRemoveNotification = () => {
    if (pendingNotificationFile) {
      setPendingNotificationFile(null);
      if (notifInputRef.current) notifInputRef.current.value = "";
      return;
    }
    if (activeNotificationDoc) {
      setDocsToDelete((prev) =>
        prev.some((d) => d.id === activeNotificationDoc.id)
          ? prev
          : [...prev, activeNotificationDoc]
      );
    }
  };

  const handleAddExtraDoc = (file, type) => {
    if (!file) return;
    if (file.size > 45 * 1024 * 1024) {
      toast.error("File must be under 45 MB");
      return;
    }
    setPendingExtraDocs((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random()}`, file, type },
    ]);
  };

  if (!open) return null;

  const save = async () => {
    if (!form.job_name.trim()) { toast.error(t("job_name_required")); return; }
    if (!form.apply_link.trim()) { toast.error(t("apply_link_required")); return; }

    const parsedStart = form.start_date ? parseFlexDate(form.start_date) : "";
    const parsedLast  = form.last_date  ? parseFlexDate(form.last_date)  : "";
    const parsedExam  = form.exam_date  ? parseFlexDate(form.exam_date)  : "";

    const isValidDate = (raw, parsed) => {
      if (!raw) return true;
      return /^\d{4}-\d{2}(-\d{2})?$/.test(parsed);
    };

    if (!isValidDate(form.start_date, parsedStart)) {
      toast.error(t("enter_date_as", { field: "start date" })); return;
    }
    if (!isValidDate(form.last_date, parsedLast)) {
      toast.error(t("enter_date_as", { field: "last date" })); return;
    }
    const examToSave = parsedExam || (form.exam_date ? form.exam_date.trim() : null);

    setSaving(true);
    try {
      await onSave(
        {
          job_name:     form.job_name.trim(),
          start_date:   parsedStart || null,
          last_date:    parsedLast  || null,
          last_time:    form.last_time.trim()    || null,
          exam_date:    examToSave  || null,
          tags:         form.tags.trim()         || null,
          apply_link:   form.apply_link.trim(),
          app_username: form.app_username.trim() || null,
          app_password: form.app_password.trim() || null,
          notes:        form.notes.trim()        || null,
        },
        {
          pendingNotificationFile,
          pendingExtraDocs,
          docsToDelete,
          remainingPersistedDocs: visiblePersistedDocs,
          showPdfPreview,
        }
      );
    } finally { setSaving(false); }
  };

  const inputProps = {
    style: { fontSize: 18 },
    autoComplete: "off",
    autoCorrect: "off",
    autoCapitalize: "sentences",
    spellCheck: false,
  };

  const currentNotifPreviewDoc = pendingNotificationFile
    ? {
        localFile: pendingNotificationFile,
        file_name: pendingNotificationFile.name,
        document_type: "notification",
      }
    : activeNotificationDoc;

  const EXTRA_TYPES = [
    { key: "admit_card", i18n: "doc_admit_card" },
    { key: "result",     i18n: "doc_result" },
    { key: "other",      i18n: "doc_other" },
  ];

  return (
    <>
      <div onClick={onClose} data-testid="job-form-modal" className="ios-sheet">
        <div className="ios-sheet-backdrop" />
        <div
          ref={panelRef}
          className="ios-sheet-panel"
          onClick={e => e.stopPropagation()}
        >
          <div className="ios-sheet-handle" />

          {/* Header */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
            <div>
              <div style={{ fontSize: 24, fontWeight: 800, color: "var(--label-1)" }}>
                {initial ? t("edit_job") : t("new_job_form_title")}
              </div>
              <div style={{ fontSize: 15, color: "var(--label-3)", marginTop: 2 }}>
                {t("fill_details_below")}
              </div>
            </div>
            <button type="button" onClick={onClose} data-testid="job-form-close"
              className="btn btn-gray btn-icon tg-press" style={{ width: 36, height: 36, minHeight: 36 }}>
              <X size={16} />
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <F label={t("job_name_label")}>
              <input className="ios-input" {...inputProps}
                value={form.job_name}
                onChange={e => set("job_name", e.target.value)}
                placeholder={t("job_name_placeholder")}
                data-testid="job-form-name"
                enterKeyHint="next"
              />
            </F>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <F label={t("start_date_label")}>
                <input className="ios-input" {...inputProps}
                  value={form.start_date}
                  onChange={e => set("start_date", e.target.value)}
                  placeholder="15 08 2026"
                  data-testid="job-form-start-date"
                  inputMode="text"
                />
              </F>
              <F label={t("last_date_label")}>
                <input className="ios-input" {...inputProps}
                  value={form.last_date}
                  onChange={e => set("last_date", e.target.value)}
                  placeholder="31 08 2026"
                  data-testid="job-form-last-date"
                  inputMode="text"
                />
              </F>
              <F label="Time (Optional)">
                <input className="ios-input" {...inputProps}
                  value={form.last_time}
                  onChange={e => set("last_time", e.target.value)}
                  placeholder="e.g. 5 PM or 17:00"
                  data-testid="job-form-last-time"
                  inputMode="text"
                />
              </F>
            </div>

            <F label={t("exam_date_label")}>
              <input
                className="ios-input"
                {...inputProps}
                value={form.exam_date}
                onChange={e => set("exam_date", e.target.value)}
                placeholder="15 08 2026  or  August 2026"
                data-testid="job-form-exam-date"
                inputMode="text"
              />
              <p style={{ fontSize: 14, color: "var(--label-4)", marginTop: 4, lineHeight: 1.5 }}>
                💡 {t("exam_date_hint")}
              </p>
            </F>

            <F label={t("tags_label")}>
              <input className="ios-input" {...inputProps}
                value={form.tags}
                onChange={e => set("tags", e.target.value)}
                placeholder="SSC, Banking, State Govt"
                data-testid="job-form-tags"
              />
            </F>

            <F label={t("apply_link_label")}>
              <input className="ios-input"
                style={{ fontSize: 18 }}
                value={form.apply_link}
                onChange={e => set("apply_link", e.target.value)}
                placeholder="https://…"
                data-testid="job-form-apply-link"
                type="url" inputMode="url"
                autoComplete="off"
              />
            </F>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <F label={t("username_label")}>
                <input className="ios-input" {...inputProps}
                  value={form.app_username}
                  onChange={e => set("app_username", e.target.value)}
                  placeholder={t("optional_placeholder")}
                  data-testid="job-form-app-username"
                />
              </F>
              <F label={t("password_label")}>
                <input className="ios-input" {...inputProps}
                  value={form.app_password}
                  onChange={e => set("app_password", e.target.value)}
                  placeholder={t("optional_placeholder")}
                  data-testid="job-form-app-password"
                />
              </F>
            </div>

            <F label={t("notes_label")}>
              <textarea className="ios-input" style={{ fontSize: 18, resize: "vertical", minHeight: 72 }}
                value={form.notes}
                onChange={e => set("notes", e.target.value)}
                placeholder={t("notes_placeholder")}
                rows={3}
                data-testid="job-form-notes"
              />
            </F>

            {/* ── Notification PDF & Documents Section ── */}
            <F label={t("notification_pdf_label")}>
              <input
                ref={notifInputRef}
                type="file"
                accept=".pdf,application/pdf,.jpg,.jpeg,.png,image/*"
                style={{ display: "none" }}
                data-testid="job-form-notification-input"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleSelectNotificationFile(f);
                  e.target.value = "";
                }}
              />

              {currentNotifPreviewDoc ? (
                <div className="pdf-staged-card">
                  <PdfThumbnail
                    doc={currentNotifPreviewDoc}
                    tapLabel={t("preview_btn")}
                    width={58}
                    height={76}
                    onClick={() => setPreviewDoc(currentNotifPreviewDoc)}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontSize: 15, fontWeight: 700, color: "var(--l1)",
                      overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                    }}>
                      {currentNotifPreviewDoc.file_name}
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: pendingNotificationFile ? "var(--blue)" : "var(--green)", marginTop: 2 }}>
                      {pendingNotificationFile
                        ? `${t("ready_to_upload")} · ${formatFileSize(pendingNotificationFile.size)}`
                        : t("attached_label")}
                    </div>
                    <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(currentNotifPreviewDoc)}
                        className="btn btn-tinted btn-sm tg-press"
                        style={{ minHeight: 30, fontSize: 13, padding: "0 10px" }}
                      >
                        <Eye size={13} /> {t("preview_doc")}
                      </button>
                      <button
                        type="button"
                        onClick={() => notifInputRef.current?.click()}
                        className="btn btn-gray btn-sm tg-press"
                        style={{ minHeight: 30, fontSize: 13, padding: "0 10px" }}
                      >
                        <RefreshCw size={12} /> {t("replace_pdf")}
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveNotification}
                        className="btn btn-danger-tinted btn-sm tg-press"
                        style={{ minHeight: 30, fontSize: 13, padding: "0 10px" }}
                      >
                        <Trash2 size={12} /> {t("remove_file")}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => notifInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      notifInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const file = e.dataTransfer?.files?.[0];
                    if (file) handleSelectNotificationFile(file);
                  }}
                  className={"pdf-upload-zone tg-press" + (dragOver ? " drag-over" : "")}
                  data-testid="job-form-notification-dropzone"
                >
                  <div style={{
                    width: 40, height: 40, borderRadius: 11,
                    background: "rgba(0, 122, 255, 0.14)",
                    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                  }}>
                    <FileUp size={20} color="var(--blue)" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: "var(--blue)" }}>
                      {t("attach_notification")}
                    </div>
                    <div style={{ fontSize: 13, color: "var(--l3)", marginTop: 1 }}>
                      {t("attach_notification_sub")}
                    </div>
                  </div>
                </div>
              )}

              {/* Card PDF Preview Checkbox Toggle */}
              <label
                data-testid="job-form-preview-toggle"
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  marginTop: 10,
                  padding: "10px 12px",
                  borderRadius: 12,
                  background: "rgba(255, 255, 255, 0.66)",
                  border: ".5px solid rgba(255, 255, 255, 0.85)",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={showPdfPreview}
                  onChange={(e) => {
                    previewTouchedRef.current = true;
                    setShowPdfPreview(e.target.checked);
                  }}
                  style={{
                    width: 18,
                    height: 18,
                    marginTop: 2,
                    accentColor: "var(--blue)",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "var(--l1)" }}>
                    {t("show_card_preview")}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--l3)", marginTop: 1 }}>
                    {showPdfPreview ? t("show_card_preview_on") : t("show_card_preview_off")}
                  </div>
                </div>
              </label>

              {/* Optional additional documents (Admit Card / Result / Other) */}
              <div style={{ marginTop: 9 }}>
                <div className="scroll-x" style={{ gap: 6 }}>
                  {EXTRA_TYPES.map(({ key, i18n }) => (
                    <label key={key} className="tg-press" style={{
                      display: "inline-flex", alignItems: "center", gap: 5,
                      background: "rgba(255,255,255,.70)",
                      border: ".5px solid rgba(255,255,255,.85)",
                      borderRadius: 99, padding: "5px 11px",
                      fontSize: 13.5, fontWeight: 600, color: "var(--l2)",
                      cursor: "pointer", flexShrink: 0,
                    }}>
                      + {t(i18n)}
                      <input
                        type="file"
                        style={{ display: "none" }}
                        accept=".pdf,application/pdf,.jpg,.jpeg,.png,image/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleAddExtraDoc(f, key);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  ))}
                </div>

                {(otherPersistedDocs.length > 0 || pendingExtraDocs.length > 0) && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
                    {otherPersistedDocs.map((doc) => {
                      const docLabel = t("doc_" + getDocBaseType(doc.document_type));
                      return (
                        <div key={doc.id} className="pdf-staged-card" style={{ padding: "7px 10px" }}>
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            style={{
                              flex: 1, textAlign: "left", background: "none", border: "none",
                              fontSize: 14, fontWeight: 600, color: "var(--blue)", cursor: "pointer",
                              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", padding: 0,
                            }}
                          >
                            {docLabel} — {doc.file_name}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDocsToDelete((prev) => [...prev, doc])}
                            style={{ background: "none", border: "none", color: "var(--red)", cursor: "pointer", padding: 4, display: "flex" }}
                            aria-label={t("remove_file")}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })}
                    {pendingExtraDocs.map((item) => (
                      <div key={item.id} className="pdf-staged-card" style={{ padding: "7px 10px" }}>
                        <button
                          type="button"
                          onClick={() => setPreviewDoc({
                            localFile: item.file,
                            file_name: item.file.name,
                            document_type: item.type,
                          })}
                          style={{
                            flex: 1, textAlign: "left", background: "none", border: "none",
                            fontSize: 14, fontWeight: 600, color: "var(--blue)", cursor: "pointer",
                            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", padding: 0,
                          }}
                        >
                          {t("doc_" + item.type)} — {item.file.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingExtraDocs((prev) => prev.filter((x) => x.id !== item.id))}
                          style={{ background: "none", border: "none", color: "var(--red)", cursor: "pointer", padding: 4, display: "flex" }}
                          aria-label={t("remove_file")}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </F>

            <div style={{ display: "flex", gap: 8, paddingBottom: 4 }}>
              <button
                type="button" onClick={save} disabled={saving}
                className="btn btn-filled tg-press"
                data-testid="job-form-save"
                style={{ flex: 1 }}
              >
                {saving
                  ? <><Loader2 size={16} style={{ animation: "spin .8s linear infinite" }} /> {t("saving")}</>
                  : <><Save size={16} /> {initial ? t("save_changes") : t("add_job_btn")}</>
                }
              </button>
              <button type="button" onClick={onClose}
                className="btn btn-gray tg-press" style={{ minWidth: 88 }}>
                {t("cancel_btn")}
              </button>
            </div>
          </div>
        </div>
      </div>

      <DocumentPreviewModal
        open={!!previewDoc}
        doc={previewDoc}
        jobName={form.job_name || initial?.job_name}
        onClose={() => setPreviewDoc(null)}
      />
    </>
  );
}
