import { supabase } from "./supabase";

const BUCKET = "job-documents";
const NOPREVIEW_SUFFIX = ":nopreview";
const signedUrlCache = new Map();

function sanitizeFileName(name = "document.pdf") {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/_+/g, "_");
}

export function parseDocumentType(rawType = "notification") {
  const raw = String(rawType || "notification");
  if (raw.endsWith(NOPREVIEW_SUFFIX)) {
    return {
      baseType: raw.slice(0, -NOPREVIEW_SUFFIX.length) || "notification",
      previewEnabled: false,
    };
  }
  return { baseType: raw, previewEnabled: true };
}

export function formatDocumentType(baseType = "notification", previewEnabled = true) {
  const cleanBase = parseDocumentType(baseType).baseType;
  return previewEnabled ? cleanBase : `${cleanBase}${NOPREVIEW_SUFFIX}`;
}

export function isDocPreviewEnabled(doc) {
  if (!doc) return true;
  return parseDocumentType(doc.document_type).previewEnabled;
}

export function getDocBaseType(rawType) {
  return parseDocumentType(rawType).baseType;
}

export async function getSignedDocumentUrl(filePath, expiresIn = 3600) {
  if (!filePath) return null;
  const cached = signedUrlCache.get(filePath);
  const now = Date.now();
  if (cached && cached.expiresAt > now + 30000) {
    return cached.url;
  }

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(filePath, expiresIn);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Could not create document URL");
  }

  signedUrlCache.set(filePath, {
    url: data.signedUrl,
    expiresAt: now + expiresIn * 1000,
  });
  return data.signedUrl;
}

export async function listJobDocuments(jobId) {
  if (!jobId) return [];
  const { data, error } = await supabase
    .from("job_documents")
    .select("*")
    .eq("job_id", jobId)
    .order("uploaded_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

/**
 * Batch-fetches documents for all visible jobs in one query so cards can
 * immediately show GetMaterial-style PDF thumbnails without N+1 requests.
 */
export async function listDocumentsForJobs(jobIds) {
  if (!jobIds || jobIds.length === 0) return {};
  const { data, error } = await supabase
    .from("job_documents")
    .select("*")
    .in("job_id", jobIds)
    .order("uploaded_at", { ascending: false });

  if (error) throw error;
  const grouped = {};
  (data || []).forEach((doc) => {
    if (!grouped[doc.job_id]) grouped[doc.job_id] = [];
    grouped[doc.job_id].push(doc);
  });
  return grouped;
}

export async function uploadJobDocument(
  jobId,
  file,
  documentType = "notification",
  previewEnabled = true
) {
  if (!jobId) throw new Error("Job ID is required before uploading a document");
  if (!file) throw new Error("No file selected");

  const baseType = getDocBaseType(documentType);
  const cleanName = sanitizeFileName(file.name);
  const path = `${jobId}/${baseType}-${Date.now()}-${cleanName}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      contentType: file.type || "application/pdf",
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message || "Storage upload failed");
  }

  const { data, error: insertError } = await supabase
    .from("job_documents")
    .insert({
      job_id: jobId,
      file_name: file.name,
      file_path: path,
      document_type: formatDocumentType(baseType, previewEnabled),
    })
    .select()
    .single();

  if (insertError) {
    try { await supabase.storage.from(BUCKET).remove([path]); } catch {}
    throw new Error(insertError.message || "Failed to save document metadata");
  }

  return data;
}

/**
 * Persists whether documents on a job show card thumbnails (`previewEnabled`).
 * Uses insert-then-delete so it works reliably even when Supabase RLS lacks
 * an UPDATE policy on `job_documents`, without touching the Storage file.
 */
export async function setDocumentsPreviewEnabled(docs = [], previewEnabled = true) {
  if (!docs || docs.length === 0) return [];
  const nextDocs = [];

  for (const doc of docs) {
    if (isDocPreviewEnabled(doc) === previewEnabled) {
      nextDocs.push(doc);
      continue;
    }

    const nextType = formatDocumentType(doc.document_type, previewEnabled);

    const { data: inserted, error: insertError } = await supabase
      .from("job_documents")
      .insert({
        job_id: doc.job_id,
        file_name: doc.file_name,
        file_path: doc.file_path,
        document_type: nextType,
        uploaded_at: doc.uploaded_at || new Date().toISOString(),
      })
      .select()
      .single();

    if (insertError) {
      throw new Error(insertError.message || "Failed to update preview setting");
    }

    const { error: deleteError } = await supabase
      .from("job_documents")
      .delete()
      .eq("id", doc.id);

    if (deleteError) {
      // Clean up duplicate insert if delete fails
      try { await supabase.from("job_documents").delete().eq("id", inserted.id); } catch {}
      throw new Error(deleteError.message || "Failed to update preview setting");
    }

    nextDocs.push(inserted);
  }

  return nextDocs;
}

export async function deleteJobDocument(doc) {
  if (!doc) return;
  if (doc.file_path) {
    signedUrlCache.delete(doc.file_path);
    await supabase.storage.from(BUCKET).remove([doc.file_path]);
  }
  if (doc.id) {
    const { error } = await supabase.from("job_documents").delete().eq("id", doc.id);
    if (error) throw new Error(error.message || "Failed to delete document");
  }
}

export function pickFeaturedDocument(docs = []) {
  if (!docs || docs.length === 0) return null;
  return (
    docs.find((d) => getDocBaseType(d.document_type) === "notification") ||
    docs.find((d) => getDocBaseType(d.document_type) === "admit_card") ||
    docs[0]
  );
}
