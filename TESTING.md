# MaterialHub — Testing & Verification Guide

## 1. Automated Unit & Integration Tests

Run the automated Vitest test suite:

```bash
npm test
```

Covered automated suites in `tests/`:

- `tests/magic-bytes.test.ts`: Verifies server-side binary header validation (`%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`, WEBP `RIFF....WEBP`) and rejection of disguised executables/scripts.
- `tests/validation.test.ts`: Verifies MIME-extension matching, path/filename sanitization, tag normalization, and Zod request schemas.
- `tests/rate-limit.test.ts`: Verifies sliding-window rate limiting behavior and `Retry-After` computation.
- `tests/authorization.test.ts`: Verifies `canUserReadMaterial` and `getOpenAccessContext` across active, private, deactivated, and soft-deleted (Recycle Bin) states.
- `tests/api-security.test.ts`: Verifies API route handlers enforce `403 Forbidden` (when restricted), `413 Payload Too Large`, and `400 Bad Request` on oversized or invalid file uploads.

---

## 2. End-to-End Verification Checklist (Live Supabase + Vercel)

| Scenario | Steps | Expected Outcome |
| --- | --- | --- |
| **1. Upload Image** | Open `/upload` -> drop a `.png`/`.jpg`/`.webp` image -> add title, category, tags -> upload. | Progress bar reaches 100%, toast confirms upload, image preview renders immediately without generic icon. |
| **2. Upload PDF + Cover Thumbnail** | Drop a `.pdf` file -> verify page-1 thumbnail renders before upload -> upload. | PDF uploads to `materials` bucket, WebP thumbnail uploads to `thumbnails` bucket, page count saved in DB. |
| **3. Persistence Across Refresh** | Refresh page (`F5`) or close & reopen browser tab on `/materials`. | Uploaded image and PDF remain in catalog with working thumbnails and metadata from PostgreSQL. |
| **4. Cross-Device Access** | Open deployment URL on mobile/second device or incognito window. | Catalog, favorites, and QR-shared material links load identically from Supabase Storage & PostgreSQL. |
| **5. Preview & Download** | Open a PDF in `/materials/[id]` -> navigate pages, zoom, toggle fullscreen -> download. Open an image -> zoom, rotate -> download. | PDF.js renders pages cleanly; download saves original file and increments `download_count`. |
| **6. Search & Filter** | Search by title/subject/tag, filter by category/file type/date, sort by Most Downloaded & A–Z. | Results update dynamically; Grid, List, and Gallery modes switch cleanly. |
| **7. Invalid & Oversized Files** | Try uploading `.exe` renamed to `.pdf` or a file exceeding `max_file_size_bytes`. | Rejected client-side and server-side (magic-byte check deletes invalid storage objects immediately). |
| **8. Duplicate Detection** | Upload the exact same file twice. | SHA-256 check flags duplicate (`409`) and prompts user to Skip or Upload Anyway. |
| **9. Redeploy Preservation** | Trigger a new Vercel deployment and open `/materials`. | All previously uploaded materials, thumbnails, categories, and analytics remain intact. |
| **10. Mobile Responsiveness** | Test on 375px mobile, 768px tablet, and 1280px+ desktop viewports. | Mobile drawer opens smoothly, cards stack responsively, reader toolbars wrap cleanly. |
