# MaterialHub — Workspace & Admin Setup Guide

MaterialHub runs in **Open Library Access** mode without a login screen, allowing immediate uploading, browsing, favoriting, category management, and analytics directly from the web app.

---

## 1. Initial Setup Checklist

1. Run `supabase/migrations/001_initial_schema.sql` and `supabase/storage.sql` in the **Supabase SQL Editor**.
2. *(Optional)* Run `supabase/seed.sql` to create starter categories (`Computer Science`, `Engineering`, `Mathematics`, `Design & Visuals`, `Documentation`).
3. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_APP_URL` in `.env.local` (or Vercel Environment Variables).

---

## 2. Configuring Upload Limits & Storage Quotas

Open **Admin Dashboard -> Limits & Quota** (`/admin`):

- **Maximum File Size Limit (MB)**: Default `50 MB` (aligned with Supabase Free Tier object limit). Updates are enforced immediately on both client validation and server `/api/materials/prepare-upload` & `/api/materials/finalize`.
- **Total Storage Quota Limit (MB)**: Default `1024 MB` (`1 GB` Supabase Free Tier). When `storageUsed + fileSize > storageQuota`, uploads return HTTP `507` with a clear quota warning.

---

## 3. Recycle Bin & Permanent Deletion

- Clicking **Move to Recycle Bin** performs a soft delete (`deleted_at = now()`), hiding the file from the active catalog while preserving it in Supabase Storage.
- Open **Admin Dashboard -> Recycle Bin** to click **Restore** or **Delete Forever**.
- **Delete Forever** removes the original file, all archived version files, and thumbnails from Supabase Storage before deleting the database row.
