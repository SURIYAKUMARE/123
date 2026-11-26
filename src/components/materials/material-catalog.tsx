"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  FolderOpen,
  Grid3X3,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/app-providers";
import { MaterialCard } from "@/components/materials/material-card";
import { ShareDialog } from "@/components/materials/share-dialog";
import { MaterialUploader } from "@/components/upload/material-uploader";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  CatalogViewMode,
  Category,
  MaterialFileType,
  MaterialWithMeta,
  SortOption,
} from "@/types/database";

interface MaterialCatalogProps {
  title: string;
  description: string;
  headingLevel?: "h1" | "h2";
  lockedFileType?: MaterialFileType;
  initialCategoryId?: string;
  favoritesOnly?: boolean;
  recentOnly?: boolean;
  defaultViewMode?: CatalogViewMode;
  initialMaterials?: MaterialWithMeta[];
  initialCategories?: Category[];
}

export function MaterialCatalog({
  title,
  description,
  headingLevel = "h1",
  lockedFileType,
  initialCategoryId,
  favoritesOnly = false,
  recentOnly = false,
  defaultViewMode = "grid",
  initialMaterials,
  initialCategories,
}: MaterialCatalogProps) {
  const { user } = useAuth();
  const [materials, setMaterials] = useState<MaterialWithMeta[]>(initialMaterials ?? []);
  const [categories, setCategories] = useState<Category[]>(initialCategories ?? []);
  const [loading, setLoading] = useState(!initialMaterials);

  // Filters & search
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [categoryId, setCategoryId] = useState<string>(initialCategoryId || "all");
  const [fileType, setFileType] = useState<"all" | MaterialFileType>(lockedFileType || "all");
  const [subject, setSubject] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState<SortOption>("newest");
  const [viewMode, setViewMode] = useState<CatalogViewMode>(defaultViewMode);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Modals & selection
  const [shareMaterial, setShareMaterial] = useState<MaterialWithMeta | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const isFirstRender = useRef(Boolean(initialMaterials));

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q), 250);
    return () => clearTimeout(timer);
  }, [q]);

  const buildMaterialsQueryUrl = useCallback(() => {
    const params = new URLSearchParams();
    if (debouncedQ) params.set("q", debouncedQ);
    if (categoryId !== "all") params.set("categoryId", categoryId);
    const effectiveType = lockedFileType || fileType;
    if (effectiveType !== "all") params.set("fileType", effectiveType);
    if (subject.trim()) params.set("subject", subject.trim());
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    params.set("sort", sort);
    if (favoritesOnly) params.set("favoritesOnly", "true");
    if (recentOnly) params.set("recentOnly", "true");
    return `/api/materials?${params.toString()}`;
  }, [
    categoryId,
    dateFrom,
    dateTo,
    debouncedQ,
    favoritesOnly,
    fileType,
    lockedFileType,
    recentOnly,
    sort,
    subject,
  ]);

  const fetchMaterials = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(buildMaterialsQueryUrl(), { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setMaterials(data.items || []);
      }
    } catch {
      toast.error("Failed to load materials from database.");
    } finally {
      setLoading(false);
    }
  }, [buildMaterialsQueryUrl]);

  useEffect(() => {
    if (initialCategories) return;
    let active = true;
    fetch("/api/categories", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setCategories(data.categories || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialCategories]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    let active = true;
    const url = buildMaterialsQueryUrl();
    fetch(url, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setMaterials(data.items || []);
      })
      .catch(() => {
        if (active) toast.error("Failed to load materials from database.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildMaterialsQueryUrl]);

  async function handleDownload(material: MaterialWithMeta) {
    try {
      const res = await fetch(`/api/materials/${material.id}/download`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Download failed.");
        return;
      }

      setMaterials((prev) =>
        prev.map((m) =>
          m.id === material.id ? { ...m, download_count: data.downloadCount ?? m.download_count + 1 } : m
        )
      );

      const link = document.createElement("a");
      link.href = data.url;
      link.download = data.fileName || material.file_name;
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(`Downloading ${material.file_name}`);
    } catch {
      toast.error("Failed to start download.");
    }
  }

  async function handleToggleFavorite(material: MaterialWithMeta) {
    const nextState = !material.is_favorited;
    setMaterials((prev) =>
      favoritesOnly && !nextState
        ? prev.filter((m) => m.id !== material.id)
        : prev.map((m) => (m.id === material.id ? { ...m, is_favorited: nextState } : m))
    );

    try {
      const res = await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ materialId: material.id }),
      });
      if (!res.ok) {
        throw new Error();
      }
      toast.success(nextState ? "Added to favorites" : "Removed from favorites");
    } catch {
      // Revert on failure
      fetchMaterials();
      toast.error("Could not update favorite status.");
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleBulkAction(
    action: "soft_delete" | "set_public" | "set_private",
  ) {
    if (selectedIds.length === 0) return;
    try {
      const res = await fetch("/api/materials/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, action }),
      });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Bulk action failed.");
        return;
      }
      toast.success(`Updated ${selectedIds.length} material(s).`);
      setSelectedIds([]);
      fetchMaterials();
    } catch {
      toast.error("Bulk action failed.");
    }
  }

  function clearFilters() {
    setQ("");
    setCategoryId("all");
    if (!lockedFileType) setFileType("all");
    setSubject("");
    setDateFrom("");
    setDateTo("");
    setSort("newest");
  }

  const hasActiveFilters =
    Boolean(q) ||
    categoryId !== "all" ||
    (!lockedFileType && fileType !== "all") ||
    Boolean(subject) ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {headingLevel === "h2" ? (
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h2>
          ) : (
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h1>
          )}
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.canUpload && (
            <Button type="button" onClick={() => setUploadModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Quick Upload
            </Button>
          )}
          <div className="flex items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              aria-label="Grid view"
              onClick={() => setViewMode("grid")}
              className={`rounded-lg p-1.5 transition ${
                viewMode === "grid"
                  ? "bg-blue-600 text-white"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="List view"
              onClick={() => setViewMode("list")}
              className={`rounded-lg p-1.5 transition ${
                viewMode === "list"
                  ? "bg-blue-600 text-white"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Gallery view"
              onClick={() => setViewMode("gallery")}
              className={`rounded-lg p-1.5 transition ${
                viewMode === "gallery"
                  ? "bg-blue-600 text-white"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Grid3X3 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="grid gap-3 md:grid-cols-[1fr_180px_160px_180px_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search materials"
              placeholder="Search by title, subject, description, or tags..."
              className="pl-10"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>

          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger aria-label="Filter by category">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat.id} value={cat.id}>
                  {cat.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {!lockedFileType ? (
            <Select
              value={fileType}
              onValueChange={(v) => setFileType(v as "all" | MaterialFileType)}
            >
              <SelectTrigger aria-label="Filter by file type">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All File Types</SelectItem>
                <SelectItem value="pdf">PDF Documents</SelectItem>
                <SelectItem value="image">Images</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <div className="flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              {lockedFileType === "pdf" ? "PDF Documents Only" : "Images Only"}
            </div>
          )}

          <Select value={sort} onValueChange={(v) => setSort(v as SortOption)}>
            <SelectTrigger aria-label="Sort materials">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest First</SelectItem>
              <SelectItem value="oldest">Oldest First</SelectItem>
              <SelectItem value="alphabetical">Alphabetical (A–Z)</SelectItem>
              <SelectItem value="most_downloaded">Most Downloaded</SelectItem>
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant={showAdvancedFilters ? "default" : "outline"}
            onClick={() => setShowAdvancedFilters((s) => !s)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters
          </Button>
        </div>

        {showAdvancedFilters && (
          <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3 dark:border-slate-800">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-500">Subject</label>
              <Input
                placeholder="Filter by subject..."
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="flex items-center gap-1 text-xs font-medium text-slate-500">
                <Calendar className="h-3 w-3" />
                Uploaded After
              </label>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="flex items-center gap-1 text-xs font-medium text-slate-500">
                <Calendar className="h-3 w-3" />
                Uploaded Before
              </label>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>
          </div>
        )}

        {hasActiveFilters && (
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Showing {materials.length} matching material(s)</span>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
            >
              <X className="h-3.5 w-3.5" />
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {/* Admin Bulk Management Bar */}
      {user?.isAdmin && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 dark:border-blue-800 dark:bg-blue-950/50">
          <span className="text-sm font-medium text-blue-900 dark:text-blue-200">
            {selectedIds.length} item(s) selected
          </span>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => handleBulkAction("set_public")}>
              Make Public
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleBulkAction("set_private")}>
              Make Private
            </Button>
            <Button size="sm" variant="destructive" onClick={() => handleBulkAction("soft_delete")}>
              <Trash2 className="h-3.5 w-3.5" />
              Move to Recycle Bin
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Results Area */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <Skeleton className="aspect-[4/3] w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : materials.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center dark:border-slate-800 dark:bg-slate-900/40">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <FolderOpen className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            No materials found
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            {hasActiveFilters
              ? "Try adjusting your search terms or clearing filters to explore more materials."
              : favoritesOnly
                ? "Click the heart icon on any material card to save it to your Favorites."
                : "No materials have been uploaded to this section yet."}
          </p>
          <div className="mt-5 flex gap-3">
            {hasActiveFilters && (
              <Button variant="outline" onClick={clearFilters}>
                Clear Filters
              </Button>
            )}
            {user?.canUpload && (
              <Button asChild>
                <Link href="/upload">
                  <UploadCloud className="h-4 w-4" />
                  Upload Material
                </Link>
              </Button>
            )}
          </div>
        </div>
      ) : viewMode === "list" ? (
        <div className="space-y-3">
          {materials.map((mat) => (
            <MaterialCard
              key={mat.id}
              material={mat}
              viewMode="list"
              selectable={Boolean(user?.isAdmin)}
              selected={selectedIds.includes(mat.id)}
              onToggleSelect={toggleSelect}
              onDownload={handleDownload}
              onShare={setShareMaterial}
              onToggleFavorite={handleToggleFavorite}
            />
          ))}
        </div>
      ) : viewMode === "gallery" ? (
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3 xl:columns-4">
          {materials.map((mat) => (
            <MaterialCard
              key={mat.id}
              material={mat}
              viewMode="gallery"
              selectable={Boolean(user?.isAdmin)}
              selected={selectedIds.includes(mat.id)}
              onToggleSelect={toggleSelect}
              onDownload={handleDownload}
              onShare={setShareMaterial}
              onToggleFavorite={handleToggleFavorite}
            />
          ))}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {materials.map((mat) => (
            <MaterialCard
              key={mat.id}
              material={mat}
              viewMode="grid"
              selectable={Boolean(user?.isAdmin)}
              selected={selectedIds.includes(mat.id)}
              onToggleSelect={toggleSelect}
              onDownload={handleDownload}
              onShare={setShareMaterial}
              onToggleFavorite={handleToggleFavorite}
            />
          ))}
        </div>
      )}

      {/* Share & QR Dialog */}
      <ShareDialog
        material={shareMaterial}
        open={Boolean(shareMaterial)}
        onOpenChange={(open) => {
          if (!open) setShareMaterial(null);
        }}
      />

      {/* Quick Upload Modal (Updates catalog immediately without page reload) */}
      <Dialog open={uploadModalOpen} onOpenChange={setUploadModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UploadCloud className="h-5 w-5 text-blue-600" />
              Upload to MaterialHub
            </DialogTitle>
            <DialogDescription>
              Uploaded materials appear immediately in the catalog without refreshing.
            </DialogDescription>
          </DialogHeader>
          <MaterialUploader
            categories={categories}
            onMaterialUploaded={(newMaterial) => {
              if (lockedFileType && newMaterial.file_type !== lockedFileType) return;
              setMaterials((prev) => [newMaterial, ...prev]);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
