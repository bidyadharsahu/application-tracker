import { supabase } from "./supabase";

const BUCKET = "job-documents";
const signedUrlCache = new Map();

function sanitizeFileName(name = "document.pdf") {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/_+/g, "_");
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

export async function uploadJobDocument(jobId, file, documentType = "notification") {
  if (!jobId) throw new Error("Job ID is required before uploading a document");
  if (!file) throw new Error("No file selected");

  const cleanName = sanitizeFileName(file.name);
  const path = `${jobId}/${documentType}-${Date.now()}-${cleanName}`;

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
      document_type: documentType,
    })
    .select()
    .single();

  if (insertError) {
    // Roll back orphaned storage object if DB insert fails
    try { await supabase.storage.from(BUCKET).remove([path]); } catch {}
    throw new Error(insertError.message || "Failed to save document metadata");
  }

  return data;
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
    docs.find((d) => d.document_type === "notification") ||
    docs.find((d) => d.document_type === "admit_card") ||
    docs[0]
  );
}
