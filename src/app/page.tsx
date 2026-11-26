import Link from "next/link";
import {
  ArrowRight,
  Clock,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Layers,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { getCurrentUserContext } from "@/lib/auth";
import { listCategoriesWithCounts, listMaterials } from "@/lib/materials-service";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { MaterialCatalog } from "@/components/materials/material-catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isSupabaseConfigured();
  const ctx = await getCurrentUserContext();

  const [materialsRes, categories] = configured
    ? await Promise.all([listMaterials({ limit: 24, sort: "newest" }, ctx), listCategoriesWithCounts(ctx)])
    : [{ items: [], total: 0 }, []];

  const pdfCount = materialsRes.items.filter((m) => m.file_type === "pdf").length;
  const imageCount = materialsRes.items.filter((m) => m.file_type === "image").length;

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-blue-200/70 bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 p-7 text-white shadow-xl shadow-blue-600/15 sm:p-10 dark:border-blue-900/60">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-violet-400/20 blur-3xl" />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5" />
              Persistent Cloud Material Library
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Organize, preview, and share digital study materials anywhere.
            </h1>
            <p className="text-sm leading-relaxed text-blue-100 sm:text-base">
              Upload PDF documents and visual references with automated cover thumbnails, full-screen PDF.js reading, QR sharing, and persistent Supabase cloud storage across every device.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Button
                asChild
                size="lg"
                className="bg-none bg-white text-blue-700 hover:bg-blue-50 shadow-lg"
              >
                <Link href="/materials">
                  <Layers className="h-4 w-4" />
                  Explore Catalog
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/35 bg-white/10 text-white hover:bg-white/20 hover:text-white dark:border-white/35 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
              >
                <Link href="/upload">
                  <UploadCloud className="h-4 w-4" />
                  Upload Material
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 lg:w-72">
            <div className="rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md">
              <Layers className="mb-2 h-5 w-5 text-blue-100" />
              <p className="text-2xl font-bold">{materialsRes.total}</p>
              <p className="text-xs text-blue-100">Total Materials</p>
            </div>
            <div className="rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md">
              <FileText className="mb-2 h-5 w-5 text-blue-100" />
              <p className="text-2xl font-bold">{pdfCount}</p>
              <p className="text-xs text-blue-100">Recent PDFs</p>
            </div>
            <div className="rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md">
              <ImageIcon className="mb-2 h-5 w-5 text-blue-100" />
              <p className="text-2xl font-bold">{imageCount}</p>
              <p className="text-xs text-blue-100">Recent Images</p>
            </div>
            <div className="rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md">
              <FolderKanban className="mb-2 h-5 w-5 text-blue-100" />
              <p className="text-2xl font-bold">{categories.length}</p>
              <p className="text-xs text-blue-100">Categories</p>
            </div>
          </div>
        </div>
      </section>

      {!configured && (
        <Card className="border-amber-200 bg-amber-50 p-5 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">Connect Supabase to activate persistent cloud storage</p>
              <p className="text-xs opacity-90">
                Copy <code>.env.example</code> to <code>.env.local</code>, run{" "}
                <code>supabase/migrations/001_initial_schema.sql</code> and{" "}
                <code>supabase/storage.sql</code> in Supabase SQL Editor, then restart the app.
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Quick Browse Categories */}
      {categories.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Browse by Category
            </h2>
            <Link
              href="/categories"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
            >
              All categories
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <Link key={cat.id} href={`/materials?categoryId=${cat.id}`}>
                <Badge
                  variant="secondary"
                  className="cursor-pointer px-3 py-1.5 text-xs hover:border-blue-300 hover:bg-blue-50 dark:hover:bg-slate-800"
                >
                  <span
                    className="mr-1 inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  {cat.name}
                  <span className="ml-1 text-slate-400">({cat.material_count ?? 0})</span>
                </Badge>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Quick Navigation Tiles */}
      <section className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/pdf-library"
          className="group flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-4 transition hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">PDF Library</p>
              <p className="text-xs text-slate-500">Full PDF.js reader & covers</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1" />
        </Link>

        <Link
          href="/image-gallery"
          className="group flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-4 transition hover:border-violet-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60">
              <ImageIcon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Image Gallery</p>
              <p className="text-xs text-slate-500">Masonry previews & zoom</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1" />
        </Link>

        <Link
          href="/recent"
          className="group flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-4 transition hover:border-indigo-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Recent Uploads</p>
              <p className="text-xs text-slate-500">Latest additions & viewed</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1" />
        </Link>
      </section>

      {/* Visual Catalog */}
      <MaterialCatalog
        title="Library Catalog"
        description="Real-time visual catalog synced directly with PostgreSQL and Supabase Storage."
        headingLevel="h2"
        initialMaterials={materialsRes.items}
        initialCategories={categories}
      />
    </div>
  );
}
