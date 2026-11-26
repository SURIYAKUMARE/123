"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckSquare,
  Download,
  Eye,
  FileText,
  Heart,
  Image as ImageIcon,
  Lock,
  Share2,
  Square,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn, formatBytes, formatDate } from "@/lib/format";
import type { CatalogViewMode, MaterialWithMeta } from "@/types/database";

interface MaterialCardProps {
  material: MaterialWithMeta;
  viewMode: CatalogViewMode;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  onDownload: (material: MaterialWithMeta) => void;
  onShare: (material: MaterialWithMeta) => void;
  onToggleFavorite: (material: MaterialWithMeta) => void;
}

function getFileTypeLabel(mime: string, fileType: string): string {
  if (fileType === "pdf") return "PDF";
  if (mime === "image/jpeg") return "JPG";
  if (mime === "image/png") return "PNG";
  if (mime === "image/webp") return "WEBP";
  return "IMG";
}

export function MaterialCard({
  material,
  viewMode,
  selectable,
  selected,
  onToggleSelect,
  onDownload,
  onShare,
  onToggleFavorite,
}: MaterialCardProps) {
  const [imgError, setImgError] = useState(false);
  const typeLabel = getFileTypeLabel(material.mime_type, material.file_type);
  const thumbSrc = !imgError ? material.thumbnail_url || `/api/materials/${material.id}/thumbnail` : null;

  if (viewMode === "list") {
    return (
      <div
        className={cn(
          "group flex flex-col gap-4 rounded-2xl border bg-white p-3.5 transition-all hover:border-blue-300 hover:shadow-md sm:flex-row sm:items-center dark:bg-slate-900/90 dark:hover:border-blue-700",
          selected
            ? "border-blue-500 ring-2 ring-blue-500/20 dark:border-blue-500"
            : "border-slate-200/80 dark:border-slate-800"
        )}
      >
        <div className="flex items-center gap-3">
          {selectable && (
            <button
              type="button"
              aria-label={`Select ${material.title}`}
              onClick={() => onToggleSelect?.(material.id)}
              className="text-slate-400 hover:text-blue-600"
            >
              {selected ? (
                <CheckSquare className="h-5 w-5 text-blue-600" />
              ) : (
                <Square className="h-5 w-5" />
              )}
            </button>
          )}

          <Link
            href={`/materials/${material.id}`}
            className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950"
          >
            {thumbSrc ? (
              <img
                src={thumbSrc}
                alt={material.title}
                loading="lazy"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                {material.file_type === "pdf" ? (
                  <FileText className="h-8 w-8 text-blue-600" />
                ) : (
                  <ImageIcon className="h-8 w-8 text-violet-600" />
                )}
              </div>
            )}
          </Link>
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/materials/${material.id}`}
              className="truncate text-base font-semibold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
            >
              {material.title}
            </Link>
            {material.visibility === "private" && (
              <Badge variant="warning">
                <Lock className="h-3 w-3" />
                Private
              </Badge>
            )}
          </div>
          {material.description && (
            <p className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
              {material.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-slate-500 dark:text-slate-400">
            <Badge variant={material.file_type === "pdf" ? "default" : "purple"}>{typeLabel}</Badge>
            {material.category && (
              <Badge variant="secondary">{material.category.name}</Badge>
            )}
            <span>{formatBytes(material.file_size)}</span>
            <span>•</span>
            <span>{formatDate(material.created_at)}</span>
            <span>•</span>
            <span>{material.download_count} downloads</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
          <Button asChild size="sm" variant="outline">
            <Link href={`/materials/${material.id}`}>
              <Eye className="h-3.5 w-3.5" />
              View
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => onDownload(material)}
            title="Download file"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Share material"
            onClick={() => onShare(material)}
          >
            <Share2 className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={material.is_favorited ? "Remove from favorites" : "Add to favorites"}
            onClick={() => onToggleFavorite(material)}
          >
            <Heart
              className={cn(
                "h-4 w-4 transition-colors",
                material.is_favorited ? "fill-rose-500 text-rose-500" : "text-slate-400"
              )}
            />
          </Button>
        </div>
      </div>
    );
  }

  // Grid & Gallery views
  const isGallery = viewMode === "gallery";

  return (
    <div
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-xl hover:shadow-blue-500/5 dark:bg-slate-900/90 dark:hover:border-blue-700",
        isGallery ? "break-inside-avoid mb-4" : "",
        selected
          ? "border-blue-500 ring-2 ring-blue-500/25 dark:border-blue-500"
          : "border-slate-200/80 dark:border-slate-800"
      )}
    >
      {/* Thumbnail / Visual Preview */}
      <div
        className={cn(
          "relative overflow-hidden bg-slate-100 dark:bg-slate-950",
          isGallery ? "min-h-[180px]" : "aspect-[4/3]"
        )}
      >
        <Link href={`/materials/${material.id}`} className="block h-full w-full">
          {thumbSrc ? (
            <img
              src={thumbSrc}
              alt={material.title}
              loading="lazy"
              onError={() => setImgError(true)}
              className={cn(
                "w-full transition-transform duration-300 group-hover:scale-105",
                isGallery ? "h-auto max-h-[380px] object-cover" : "h-full object-cover"
              )}
            />
          ) : (
            <div className="flex h-48 w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-blue-50 to-violet-50 dark:from-slate-900 dark:to-slate-950">
              {material.file_type === "pdf" ? (
                <FileText className="h-12 w-12 text-blue-600" />
              ) : (
                <ImageIcon className="h-12 w-12 text-violet-600" />
              )}
              <span className="text-xs font-medium text-slate-500">{typeLabel}</span>
            </div>
          )}
        </Link>

        {/* Overlay badges */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
          <Badge variant={material.file_type === "pdf" ? "default" : "purple"} className="shadow-xs backdrop-blur-md">
            {typeLabel}
          </Badge>
          {material.visibility === "private" && (
            <Badge variant="warning" className="shadow-xs backdrop-blur-md">
              <Lock className="h-3 w-3" />
              Private
            </Badge>
          )}
        </div>

        <div className="absolute right-3 top-3 flex items-center gap-1.5">
          {selectable && (
            <button
              type="button"
              aria-label={`Select ${material.title}`}
              onClick={() => onToggleSelect?.(material.id)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/90 text-slate-700 shadow-sm backdrop-blur-md hover:bg-white dark:bg-slate-900/90 dark:text-slate-200"
            >
              {selected ? (
                <CheckSquare className="h-4 w-4 text-blue-600" />
              ) : (
                <Square className="h-4 w-4" />
              )}
            </button>
          )}

          <button
            type="button"
            aria-label={material.is_favorited ? "Remove from favorites" : "Add to favorites"}
            onClick={() => onToggleFavorite(material)}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/90 shadow-sm backdrop-blur-md transition hover:scale-105 hover:bg-white dark:bg-slate-900/90"
          >
            <Heart
              className={cn(
                "h-4 w-4 transition-colors",
                material.is_favorited ? "fill-rose-500 text-rose-500" : "text-slate-600 dark:text-slate-300"
              )}
            />
          </button>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/materials/${material.id}`}
              className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
            >
              {material.title}
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span
              className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: material.category ? `${material.category.color}18` : undefined,
                color: material.category?.color || undefined,
              }}
            >
              {material.category ? material.category.name : "Uncategorized"}
            </span>
            <span>•</span>
            <span>{formatBytes(material.file_size)}</span>
            <span>•</span>
            <span>{formatDate(material.created_at)}</span>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          <Button asChild size="sm" variant="default" className="flex-1">
            <Link href={`/materials/${material.id}`}>
              <Eye className="h-3.5 w-3.5" />
              View
            </Link>
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Download material"
            title="Download"
            onClick={() => onDownload(material)}
          >
            <Download className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Share material"
            title="Share"
            onClick={() => onShare(material)}
          >
            <Share2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
