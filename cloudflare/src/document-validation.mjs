// FileRise-inspired document-metadata validation (2026-12-28 research).
// Validation ONLY: this module stores nothing, accepts no file bytes, and
// creates no shares. R2 stays off; no payment method is involved. It exists
// so any future submission flow validates type/size/name and authorizes
// every operation consistently at the server boundary (see
// docs/enterprise/FILE-OPERATIONS-SECURITY-REFERENCE.md and
// RESEARCH-DEEPSEEK-FILERISE-FEED-2026-12-28.md).

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MiB metadata cap
export const MAX_SHARE_DAYS = 30;

const ALLOWED = new Map([
  ["pdf", ["application/pdf"]],
  ["txt", ["text/plain"]],
  ["md", ["text/markdown", "text/plain"]],
  ["csv", ["text/csv", "text/plain"]],
  ["json", ["application/json"]],
  ["png", ["image/png"]],
  ["jpg", ["image/jpeg"]],
  ["jpeg", ["image/jpeg"]],
]);
const EXECUTABLE_EXT = new Set([
  "exe", "dll", "bat", "cmd", "sh", "ps1", "msi", "com", "scr", "js", "mjs",
  "html", "htm", "svg", "php", "jar", "apk", "dmg", "bin",
]);
const RESERVED = new Set(["con", "prn", "aux", "nul", "com1", "lpt1"]);

export function validateDocumentMetadata(input, now = new Date()) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: ["document metadata object is required"] };
  }
  const name = input.filename;
  if (typeof name !== "string" || name.length < 1 || name.length > 180) {
    errors.push("filename must be 1-180 characters");
  } else {
    if (name !== name.trim()) errors.push("filename must not have leading/trailing spaces");
    if (/[\u0000-\u001f\u007f/\\]/.test(name)) errors.push("filename must not contain path separators or control characters");
    if (name.includes("..")) errors.push("filename must not contain '..'");
    if (name.startsWith(".") || name.endsWith(".")) errors.push("filename must not start or end with a dot");
    const parts = name.toLowerCase().split(".");
    const ext = parts.length > 1 ? parts[parts.length - 1] : "";
    const stem = parts[0];
    if (RESERVED.has(stem)) errors.push("filename uses a reserved name");
    if (parts.slice(1, -1).some((p) => EXECUTABLE_EXT.has(p))) {
      errors.push("filename must not hide an executable extension before the final extension");
    }
    if (!ALLOWED.has(ext)) {
      errors.push(`extension '.${ext || "(none)"}' is not allowed`);
    } else {
      const mime = String(input.content_type || "").toLowerCase().split(";")[0].trim();
      if (!ALLOWED.get(ext).includes(mime)) {
        errors.push(`content_type '${mime || "(missing)"}' does not match extension '.${ext}'`);
      }
    }
  }
  const size = input.size_bytes;
  if (!Number.isInteger(size) || size < 1 || size > MAX_DOCUMENT_BYTES) {
    errors.push(`size_bytes must be an integer between 1 and ${MAX_DOCUMENT_BYTES}`);
  }
  if (input.sha256 !== undefined && !/^[a-f0-9]{64}$/i.test(String(input.sha256))) {
    errors.push("sha256, when present, must be 64 hex characters");
  }
  // Expiring-share concept (documented, not implemented): any future share
  // must carry a bounded expiry; unbounded shares are rejected here so the
  // rule is enforced before storage ever exists.
  let shareExpiresAt = null;
  if (input.share_expires_at !== undefined) {
    const t = Date.parse(input.share_expires_at);
    if (!Number.isFinite(t)) errors.push("share_expires_at must be an ISO date-time");
    else if (t <= now.getTime()) errors.push("share_expires_at must be in the future");
    else if (t - now.getTime() > MAX_SHARE_DAYS * 86400000) {
      errors.push(`share_expires_at must be within ${MAX_SHARE_DAYS} days`);
    } else shareExpiresAt = new Date(t).toISOString();
  }
  return {
    ok: errors.length === 0,
    errors,
    stored: false,
    note: "Metadata validation only. No file was uploaded, stored, or shared.",
    ...(shareExpiresAt ? { share_expires_at: shareExpiresAt } : {}),
  };
}

// One authorization policy for every operation (FileRise v3.52 lesson:
// validate + authorize consistently on list/preview/upload/rename/move/
// copy/delete/archive/share — never only in the UI).
const OPERATION_PERMISSIONS = {
  list: ["read"],
  preview: ["read"],
  download: ["read"],
  upload: ["create"],
  rename: ["manage"],
  move: ["read", "create", "manage"],
  copy: ["read", "create"],
  delete: ["manage"],
  archive_create: ["read"],
  archive_extract: ["create"],
  share: ["share"],
  revoke_share: ["share"],
};

export function authorizeDocumentOperation(operation, permissions) {
  const required = OPERATION_PERMISSIONS[operation];
  if (!required) return { ok: false, error: `unknown operation '${operation}'` };
  const held = new Set(Array.isArray(permissions) ? permissions : []);
  const missing = required.filter((p) => !held.has(p));
  return missing.length
    ? { ok: false, error: `missing permission(s): ${missing.join(", ")}`, required }
    : { ok: true, required };
}
