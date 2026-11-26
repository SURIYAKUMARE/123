"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, UploadCloud } from "lucide-react";
import { MaterialUploader } from "@/components/upload/material-uploader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatBytes, formatDateTime } from "@/lib/format";
import type { Category, MaterialWithMeta } from "@/types/database";

export default function UploadPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [recentAdded, setRecentAdded] = useState<MaterialWithMeta[]>([]);

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((d) => setCategories(d.categories || []))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            <UploadCloud className="h-6 w-6 text-blue-600" />
            Upload Material
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Upload PDFs and high-resolution images directly to persistent cloud storage with automatic thumbnails.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/materials">
            View Catalog
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>

      <MaterialUploader
        categories={categories}
        onMaterialUploaded={(mat) => setRecentAdded((prev) => [mat, ...prev])}
      />

      {recentAdded.length > 0 && (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            Live in Cloud Catalog ({recentAdded.length})
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recentAdded.map((mat) => (
              <Link
                key={mat.id}
                href={`/materials/${mat.id}`}
                className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="h-16 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                  {mat.thumbnail_url ? (
                    <img
                      src={mat.thumbnail_url}
                      alt={mat.title}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {mat.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <Badge variant={mat.file_type === "pdf" ? "default" : "purple"}>
                      {mat.file_type.toUpperCase()}
                    </Badge>
                    <span>{formatBytes(mat.file_size)}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {formatDateTime(mat.created_at)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
