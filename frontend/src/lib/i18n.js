import React, { createContext, useContext, useEffect, useCallback } from "react";

/* ════════════════════════════════════════════════════════════════
   English-only UI dictionary & helper
════════════════════════════════════════════════════════════════ */

const dict = {
  /* ── App shell / navigation ──────────────────────────── */
  app_title:              { en: "Job Ledger" },
  nav_home:               { en: "Home" },
  nav_applied:            { en: "Applied" },
  nav_notices:            { en: "Notices" },
  nav_admin:              { en: "Admin" },

  /* ── Greetings ───────────────────────────────────────── */
  greet_morning:          { en: "Good Morning" },
  greet_afternoon:        { en: "Good Afternoon" },
  greet_evening:          { en: "Good Evening" },
  home_title:             { en: "My Applications" },

  /* ── Home cards ──────────────────────────────────────── */
  deadlines_closing:      { en: "{n} deadline closing soon", en_plural: "{n} deadlines closing soon" },
  tap_review_pending:     { en: "Tap to review pending applications" },
  next_exam:              { en: "Next Exam" },
  last_applied:           { en: "Last Applied" },
  categories:             { en: "Categories" },
  today:                  { en: "Today" },
  tomorrow:               { en: "Tomorrow" },
  in_n_days:              { en: "In {n} days" },

  /* ── Status labels ───────────────────────────────────── */
  status_pending:         { en: "Pending" },
  status_applied:         { en: "Applied" },
  status_notices:         { en: "Notices" },
  status_urgent:          { en: "Urgent" },
  status_soon:            { en: "Soon" },
  status_exam_completed:  { en: "Exam Done" },

  /* ── Tab screen headers ──────────────────────────────── */
  pending_jobs:           { en: "Pending Jobs" },
  applied_jobs:           { en: "Applied Jobs" },
  sorted_by_exam:         { en: "Sorted by exam date" },
  exam_completed_sub:     { en: "Exam date has passed" },
  search_placeholder:     { en: "Search {label}…" },

  /* ── Empty / loading ─────────────────────────────────── */
  no_results:             { en: "No results found" },
  no_jobs_in_tab:         { en: "No {tab} jobs yet" },
  try_different_keywords: { en: "Try different search keywords" },
  mark_applied_to_see:    { en: "Mark jobs as applied to see them here" },
  add_from_admin:         { en: "Add new jobs from the Admin panel" },
  no_exam_completed:      { en: "No completed exams yet" },
  exam_completed_empty_hint: { en: "Applied jobs with past exam dates will appear here automatically" },

  /* ── Job card ────────────────────────────────────────── */
  last_date:              { en: "Last Date" },
  exam_date:              { en: "Exam Date" },
  tba:                    { en: "TBA" },
  days_left:              { en: "{n}d left" },
  days_left_full:         { en: "{n} days left" },
  overdue:                { en: "Overdue" },
  passed:                 { en: "Passed" },
  days_away:              { en: "{n}d away" },
  login_label:            { en: "Login Credentials" },
  documents:              { en: "Documents" },
  opens_on:               { en: "Opens on {date}" },
  applied_open_link:      { en: "Applied — Open Link" },
  apply_now:              { en: "Apply Now" },
  mark_btn:               { en: "Mark Applied" },
  undo_btn:               { en: "Undo" },
  marked_applied_toast:   { en: "Marked as Applied ✓" },
  moved_to_pending_toast: { en: "Moved back to Pending" },
  deadline_label:         { en: "Deadline" },
  no_deadline_set:        { en: "No deadline set" },
  last_day_remaining:     { en: "Last day — {h}h remaining" },
  one_day_left:           { en: "1 day left" },
  deadline_passed_ago:    { en: "Deadline passed {n}d ago" },
  month_only:             { en: "(month)" },
  exam_month_note:        { en: "Exam scheduled in {month} — exact date not confirmed" },

  /* ── Document types & preview ────────────────────────── */
  doc_notification:       { en: "Notification PDF" },
  doc_admit_card:         { en: "Admit Card" },
  doc_result:             { en: "Result" },
  doc_other:              { en: "Other" },
  doc_short_notification: { en: "Notice" },
  doc_short_admit_card:   { en: "Admit" },
  doc_short_result:       { en: "Result" },
  doc_short_other:        { en: "File" },
  notification_pdf_label: { en: "Notification PDF" },
  attach_notification:    { en: "Attach Notification PDF" },
  attach_notification_sub:{ en: "PDF or image · view on card or click to open" },
  show_card_preview:      { en: "Show PDF preview on card" },
  show_card_preview_on:   { en: "Card displays Page 1 preview automatically" },
  show_card_preview_off:  { en: "Preview hidden on card — click document to view" },
  card_preview_enabled:   { en: "Card PDF preview enabled" },
  card_preview_disabled:  { en: "Card PDF preview turned off (view by click)" },
  view_document_click:    { en: "View {type}" },
  replace_pdf:            { en: "Replace" },
  remove_file:            { en: "Remove" },
  ready_to_upload:        { en: "Ready to upload on save" },
  attached_label:         { en: "Attached" },
  preview_btn:            { en: "View" },
  preview_doc:            { en: "Preview" },
  close_preview:          { en: "Close" },
  download_pdf:           { en: "Download" },
  open_new_tab:           { en: "Open Tab" },
  loading_pdf:            { en: "Loading document…" },
  pages_count:            { en: "{n} pages" },
  pdf_load_error:         { en: "Could not render PDF inline" },
  tap_to_view_pdf:        { en: "Tap PDF to preview" },
  doc_delete_confirm:     { en: "Delete \"{name}\"?" },
  doc_delete_job_confirm: { en: "Delete \"{name}\"?" },

  /* ── Deadline alert ──────────────────────────────────── */
  swipe_to_dismiss:       { en: "Swipe right to dismiss" },
  more_jobs:              { en: "+{n} more" },

  /* ── Admin ───────────────────────────────────────────── */
  admin_title:            { en: "Job Manager" },
  admin_eyebrow:          { en: "Admin Panel" },
  tab_all:                { en: "All" },
  new_job:                { en: "New Job" },
  smart_paste:            { en: "Smart Paste" },
  no_jobs_here:           { en: "No jobs found here" },
  add_via_new_or_paste:   { en: "Tap New Job or Smart Paste to add one" },
  logout:                 { en: "Log Out" },
  refresh:                { en: "Refresh" },
  back:                   { en: "Back" },

  /* ── Admin login ─────────────────────────────────────── */
  admin_login_title:      { en: "Admin Login" },
  admin_login_sub:        { en: "Sign in to manage your job listings" },
  passcode_label:         { en: "Passcode" },
  passcode_placeholder:   { en: "Enter your passcode" },
  sign_in_btn:            { en: "Sign In" },
  signing_in:             { en: "Signing in…" },
  wrong_passcode:         { en: "Incorrect passcode. Please try again." },
  welcome_back:           { en: "Welcome back!" },

  /* ── Job form ────────────────────────────────────────── */
  edit_job:               { en: "Edit Job" },
  new_job_form_title:     { en: "New Job" },
  fill_details_below:     { en: "Fill in the details below" },
  job_name_label:         { en: "Job Name *" },
  job_name_placeholder:   { en: "e.g. SBI PO 2026" },
  start_date_label:       { en: "Start Date" },
  last_date_label:        { en: "Last Date" },
  exam_date_label:        { en: "Exam Date" },
  exam_date_hint:         { en: "Type freely — e.g. 15 08 2026 or August 2026" },
  tags_label:             { en: "Tags" },
  apply_link_label:       { en: "Apply Link *" },
  username_label:         { en: "Username" },
  password_label:         { en: "Password" },
  optional_placeholder:   { en: "Optional" },
  notes_label:            { en: "Notes" },
  notes_placeholder:      { en: "Any additional notes…" },
  saving:                 { en: "Saving…" },
  save_changes:           { en: "Save Changes" },
  add_job_btn:            { en: "Add Job" },
  cancel_btn:             { en: "Cancel" },
  job_name_required:      { en: "Job name is required" },
  apply_link_required:    { en: "Apply link is required" },
  enter_date_as:          { en: "Enter {field} as DD MM YYYY" },
  updated_toast:          { en: "Job updated successfully" },
  job_added_toast:        { en: "New job added successfully" },
  save_failed:            { en: "Failed to save. Please try again." },

  /* ── Smart paste ─────────────────────────────────────── */
  smart_paste_title:      { en: "Smart Paste" },
  smart_paste_sub:        { en: "AI reads and extracts job details automatically" },
  paste_placeholder:      { en: "Paste the job notification text here…" },
  extract_with_ai:        { en: "Extract with AI" },
  reading:                { en: "Reading…" },
  paste_content_first:    { en: "Please paste some content first" },
  could_not_extract:      { en: "Could not extract data from the text" },
  details_extracted:      { en: "Job details extracted successfully" },

  /* ── PWA install ─────────────────────────────────────── */
  install_app_title:      { en: "Install Job Ledger" },
  install_app_sub:        { en: "Add to your home screen for quick access" },
  install_btn:            { en: "Install" },

  /* ── Generic ─────────────────────────────────────────── */
  loading_failed:         { en: "Failed to load. Please check your connection." },
  update_failed:          { en: "Update failed. Please try again." },
  delete_failed:          { en: "Delete failed. Please try again." },
  deleted_toast:          { en: "Deleted successfully" },
  copied:                 { en: "{label} copied to clipboard" },
  document_saved:         { en: "{type} saved successfully" },
  document_deleted:       { en: "Document deleted" },
  upload_failed:          { en: "Upload failed. Please try again." },
};

function resolve(key, vars) {
  const entry = dict[key];
  if (!entry) return key;
  let str =
    vars && vars.n !== undefined && vars.n !== 1 && entry.en_plural
      ? entry.en_plural
      : entry.en || key;
  if (vars) {
    Object.keys(vars).forEach(k => {
      str = str.replace(new RegExp("\\{" + k + "\\}", "g"), vars[k]);
    });
  }
  return str;
}

const I18nContext = createContext({ lang: "en", t: k => k });

export function I18nProvider({ children }) {
  useEffect(() => {
    try { localStorage.removeItem("job_ledger_lang"); } catch {}
    document.documentElement.lang = "en";
  }, []);

  const t = useCallback((key, vars) => resolve(key, vars), []);

  return (
    <I18nContext.Provider value={{ lang: "en", t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() { return useContext(I18nContext); }
export default I18nContext;
