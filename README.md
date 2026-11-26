# MaterialHub — Digital Material Library

MaterialHub is a production-ready, login-free digital material management web application built with **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, **Shadcn UI**, **PDF.js**, **Framer Motion**, and **Supabase** (PostgreSQL + Storage).

Files uploaded to MaterialHub are stored persistently in **Supabase Storage** (`materials` and `thumbnails` private buckets) and indexed in **Supabase PostgreSQL**, remaining available across refreshes, browser restarts, multiple devices, and application redeployments.

---

## Key Features

- **Direct Open-Access Library**: No login wall — open the website and immediately browse, upload, favorite, organize categories, view analytics, and preview documents.
- **Persistent Cloud Storage**: Original files stored in the `materials` bucket; generated thumbnails stored in the `thumbnails` bucket; metadata persisted in PostgreSQL (`materials`, `material_versions`, `categories`, `favorites`, `recent_views`, `activity_logs`, `system_settings`).
- **Advanced Upload System**:
  - Drag-and-drop & multi-file bulk upload queue.
  - Supports **PDF, JPG, JPEG, PNG, and WEBP**.
  - Client-side **PDF.js** first-page cover thumbnail generation + page count extraction.
  - Client-side image preview generation + natural dimension extraction.
  - Real-time byte-level upload progress via signed upload URLs.
  - SHA-256 duplicate file detection before upload.
  - Server-side binary **magic-byte** validation and configurable size/quota limits.
  - Live catalog update immediately after upload without refreshing the page.
- **Visual Catalog & Dedicated Material Viewer**:
  - Grid, List, and Masonry Gallery views.
  - Real-time search across title, subject, description, file name, and tags; filter by category, file type, subject, and date range; sort by newest, oldest, alphabetical, or most downloaded.
  - Built-in **PDF.js** reader with page navigation, page jump, zoom, full-screen mode, and download.
  - Built-in Image Viewer with zoom, 90° rotation, full-screen mode, and download.
- **Library Management & Admin Suite**:
  - Short-lived signed URLs for secure downloads and previews.
  - QR code & link sharing for public materials.
  - File replacement with preserved **Version History**.
  - Soft-delete **Recycle Bin** with restore and permanent storage cleanup.
  - Real database analytics dashboard (zero fake/hardcoded data).
  - Progressive Web App (`manifest.webmanifest` + Service Worker).

---

## Tech Stack

- **Frontend**: Next.js 16, React 19, TypeScript, Tailwind CSS v4, Shadcn UI (Radix UI), Lucide React, Framer Motion
- **PDF Rendering**: PDF.js (`pdfjs-dist` with local worker served from `/public/pdf.worker.min.mjs`)
- **Backend**: Next.js App Router API Routes (`src/app/api/**`)
- **Database & Storage**: Supabase PostgreSQL, Supabase Storage (`@supabase/supabase-js` + `@supabase/ssr`)
- **Testing**: Vitest (`npm test`)
- **Deployment**: Vercel

---

## Installation & Local Setup

### 1. Prerequisites

- Node.js `>= 20` (tested with Node 24)
- A free-tier [Supabase](https://supabase.com) project
- (Optional) [Vercel](https://vercel.com) account for deployment

### 2. Install Dependencies

```bash
npm install
```

> The `postinstall` script automatically copies `pdf.worker.min.mjs` from `pdfjs-dist` into `public/pdf.worker.min.mjs`.

### 3. Configure Supabase Database & Storage

In your Supabase Dashboard, open **SQL Editor** and run these files in order:

1. `supabase/migrations/001_initial_schema.sql` — creates tables, indexes, functions, triggers, and policies. *(If upgrading from an older auth-gated schema, run `supabase/migrations/002_open_access.sql` as well.)*
2. `supabase/storage.sql` — creates the `materials` and `thumbnails` buckets and storage policies.
3. *(Optional)* `supabase/seed.sql` — inserts starter categories (does **not** insert fake materials or fake statistics).

### 4. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase keys:

```bash
cp .env.example .env.local
```

Required variables:

| Variable | Visibility | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Your Supabase project URL (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Your Supabase project `anon` key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Supabase `service_role` key (never prefix with `NEXT_PUBLIC_`) |
| `NEXT_PUBLIC_APP_URL` | Public | Base URL (`http://localhost:3000` locally or production Vercel URL) |

### 5. Run Development Server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

---

## Deploying to Vercel

1. Push the repository to GitHub.
2. Import the repository in **Vercel**.
3. Set all environment variables from `.env.example` in **Vercel Project Settings -> Environment Variables** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`).
4. Deploy. `vercel.json` runs `npm run copy:pdf-worker && npm run build`.
5. Redeployments do **not** affect existing uploaded files because all files live in Supabase Storage and metadata lives in Supabase PostgreSQL.

---

## Backup and Recovery Instructions

Because MaterialHub keeps zero permanent files on Vercel's ephemeral filesystem, backups focus on your Supabase PostgreSQL database and Supabase Storage buckets:

1. **Database Backups**:
   - In Supabase Dashboard -> **Database -> Backups**, verify daily automated backups (or run `pg_dump` / `npx supabase db dump -f backup.sql` on a schedule).
   - Exported SQL includes `categories`, `materials`, `material_versions`, `favorites`, `recent_views`, `activity_logs`, and `system_settings`.
2. **Storage Bucket Backups**:
   - Mirror objects from `materials` and `thumbnails` buckets using Supabase CLI or an S3-compatible sync tool via Supabase Storage S3 credentials (`rclone sync` or scheduled script) to cold cloud storage.
3. **Point-in-Time Recovery / Restore**:
   - Restore PostgreSQL from your latest `backup.sql` or Supabase backup snapshot first, then sync `materials` and `thumbnails` objects back into the matching bucket paths (`file_path` / `thumbnail_path`).
   - Because object paths use UUID prefixes (`library/<uuid>-<filename>`), restoring never collides with newer uploads.

---

## Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
