# File Operations Security Reference — FileRise v3.52.0

**Research date:** 2026-12-28  
**Platform target:** i-CARE GODFirst USA on Cloudflare Free (Pages + Workers + D1)  
**Reference project:** https://github.com/error311/FileRise  
**Reviewed release:** https://github.com/error311/FileRise/releases/tag/v3.52.0  
**License:** FileRise Core is MIT-licensed. This document records engineering lessons; it does not copy or vendor FileRise code.

## Decision

**Do not deploy FileRise as a production dependency for i-CARE GODFirst USA.** FileRise is a self-hosted PHP file manager with filesystem-oriented storage, Docker deployment, WebDAV and optional integrations. The production i-CARE runtime is Cloudflare Pages + Workers + D1. A PHP/Docker file server would introduce a second runtime, separate identity and storage policy, hosting/operations work, and an additional data boundary. That is inconsistent with the current Cloudflare-Free-only and single-record-of-truth goals.

**Adopt the security and reliability principles as requirements for any future file/document operation.** The current public platform has browser-generated documents and static published artifacts; it does not expose a general-purpose private file-management API. Do not imply that FileRise functionality has been installed or that private document uploads are live.

## What v3.52.0 contributes

The v3.52.0 release (published 2026-12-28) describes:
- More consistent input validation and authorization across file operations.
- Stronger access controls for storage and shared content.
- Permission checks for archive operations and transfers between storage sources.
- Corrected permissions for folder moves and renames.
- Retention of unsaved editor changes when a save fails.
- Clearer filename errors and separate filename/folder API fields.
- Explicit handling of legacy filenames with leading/trailing spaces.

Release notes: https://github.com/error311/FileRise/releases/tag/v3.52.0  
Full comparison: https://github.com/error311/FileRise/compare/v3.51.0...v3.52.0

FileRise's feature reference also documents resumable uploads, CSRF-protected upload endpoints, collision-safe file operations, per-folder ACLs, previews, and optional encryption/scanning: https://github.com/error311/FileRise/wiki/Features

## i-CARE adoption requirements

If a document upload, attachment, export archive, or shared-document capability is added, every operation must be authorized at the server boundary. Hiding a button or filtering a list in the browser is not authorization.

### 1. One authorization policy for every operation

Use a single policy decision function and test it for each operation:

| Operation | Required authorization |
|---|---|
| List / metadata | Read permission on the object and its parent scope |
| Preview / download | Read permission on the exact object |
| Upload / create | Create permission on the target parent |
| Rename | Rename/manage permission on the object and destination parent |
| Move | Read/remove permission at source plus create permission at destination |
| Copy | Read permission at source plus create permission at destination |
| Delete | Delete/manage permission on the object and parent |
| Archive create | Read permission for every included object |
| Archive extract | Create permission for destination plus policy checks on every extracted entry |
| Share / revoke | Explicit share-management permission and bounded share lifetime |

All multi-object operations must authorize every object before any mutation. A partial authorization failure must not leave a partially applied operation.

### 2. Canonical names and paths

- Treat object IDs as opaque identifiers; never trust a browser-supplied filesystem path.
- Keep `filename` and `parent_id` as distinct validated fields.
- Reject path separators, control characters, NUL bytes, dot-segments, absolute paths, and names that normalize to an empty or ambiguous value.
- Normalize Unicode consistently and define a documented filename policy.
- Reject new names with leading/trailing whitespace; provide a clear rename workflow for legacy records.
- Enforce byte and character limits before persistence.
- Prevent collisions using a database uniqueness constraint or deterministic collision-safe naming.
- Never construct a storage key by concatenating untrusted path fragments.

### 3. Archive safety

- Authorize every archive member before packaging or extraction.
- Reject absolute paths, traversal entries, symlinks, device files, duplicate normalized paths, and unsupported archive types.
- Bound compressed size, expanded size, entry count, nesting depth, and per-entry size.
- Apply decompression limits to prevent archive bombs.
- Do not allow archive extraction to overwrite unrelated or unauthorized records.
- Record the archive operation as one auditable transaction or use an explicit staged/commit model.

### 4. Durable save behavior

- Preserve editor contents when persistence fails; never discard the only copy of unsaved user work.
- Use optimistic concurrency (record version / ETag) to prevent lost updates.
- Validate and authorize before writing.
- Persist atomically where the storage backend supports it.
- Return a stable error code and actionable message without leaking storage internals.
- Keep the prior valid version until the replacement is committed.

### 5. Upload protections

If uploads are ever introduced, require:
- CSRF protection for cookie-authenticated browser mutations and strict Origin checks.
- Authentication, authorization, per-user and per-jurisdiction quotas, and request-size limits.
- Server-side MIME sniffing; do not trust filename extensions or browser Content-Type.
- Malware scanning where feasible; quarantine until checks complete.
- Random opaque storage keys; original filename retained only as validated metadata.
- Private-by-default storage and short-lived, scoped download authorization.
- No public URLs for private grant applications, beneficiary records, or case files.
- No beneficiary PII or health/case records in public community submissions.
- A retention/deletion policy and audit trail for access, sharing, and deletion.

## Cloudflare Free-compatible architecture if a future need is approved

Do not add storage until a concrete use case, privacy classification, retention policy, and free-tier fit are approved.

- D1 remains the authority for document metadata, ownership, parent relationships, ACL grants, version numbers, and audit events.
- Store only opaque object keys and validated metadata in D1; never place file bytes in D1 rows.
- A storage binding such as R2 would need a separate cost/eligibility review. Do not assume it is available under the project's no-card constraint; the current zero-dollar architecture explicitly keeps R2 off.
- If no approved object storage is available, use user-controlled local exports or versioned public artifacts only for material intended to be public. Never publish private uploads into Pages assets or Git.
- Use a storage adapter interface so an approved future backend can be swapped without changing authorization rules.
- Do not add FileRise's PHP/Docker runtime to the Cloudflare Worker.

## Regression tests required before any file capability ships

1. Unauthenticated requests cannot list, preview, download, mutate, or share private objects.
2. A user cannot access another jurisdiction's or organization's objects by changing an ID.
3. Every move/copy/delete/archive operation checks every source and destination permission.
4. A denied item in a batch causes no partial mutation.
5. Path traversal, encoded traversal, Unicode normalization collisions, control characters, and leading/trailing whitespace are rejected or safely normalized.
6. Archive traversal, symlink, duplicate-entry, and decompression-bomb cases are rejected.
7. A failed save leaves the editor buffer intact and the previous persisted version unchanged.
8. Stale version writes return a conflict rather than silently overwriting newer work.
9. Share links expire, can be revoked, and cannot widen the owner's ACL.
10. Audit events identify actor, object, operation, decision, timestamp, and result without storing secret tokens or sensitive file contents.

## Relationship to Love, Mercy, and Amazing Grace

- **Love:** protect the work people entrust to the platform.
- **Mercy:** make save failures recoverable and provide understandable correction paths.
- **Amazing Grace:** make access understandable and equitable while preserving privacy and consent.

Security is not a barrier to service; it is how the platform protects the people it exists to serve.

## Source and license notes

- FileRise repository: https://github.com/error311/FileRise
- v3.52.0 release and SHA-256: https://github.com/error311/FileRise/releases/tag/v3.52.0
- FileRise features: https://github.com/error311/FileRise/wiki/Features
- FileRise Core license: MIT, as identified in its repository. Review its current LICENSE and THIRD_PARTY notices before copying or redistributing any implementation.
- This document contains engineering analysis and independently written requirements, not copied source code.
