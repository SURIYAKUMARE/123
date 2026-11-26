"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/app-providers";
import { SUBJECT_SUGGESTIONS } from "@/lib/constants";
import { formatBytes, formatDateTime } from "@/lib/format";
import {
  computeFileSha256,
  processImageForPreview,
  processPdfForPreview,
  uploadToSignedUrlWithProgress,
} from "@/lib/client-file-processor";
import type { AllowedMimeType } from "@/lib/constants";
import { resolveAllowedMimeType } from "@/lib/validation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Category, MaterialWithMeta } from "@/types/database";

interface QueuedUploadItem {
  localId: string;
  file: File;
  mimeType: AllowedMimeType;
  title: string;
  description: string;
  subject: string;
  categoryId: string;
  tagsInput: string;
  visibility: "public" | "private";
  fileHash: string;
  previewDataUrl: string | null;
  thumbnailBlob: Blob | null;
  pageCount: number | null;
  width: number | null;
  height: number | null;
  progress: number;
  status: "preparing" | "ready" | "duplicate" | "uploading" | "done" | "error";
  errorMessage?: string;
  duplicateTitle?: string;
  allowDuplicate?: boolean;
  uploadedAt?: string;
}

interface MaterialUploaderProps {
  categories: Category[];
  onMaterialUploaded?: (material: MaterialWithMeta) => void;
}

export function MaterialUploader({ categories, onMaterialUploaded }: MaterialUploaderProps) {
  const { settings, refreshAuth } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [queue, setQueue] = useState<QueuedUploadItem[]>([]);
  const [isUploadingAll, setIsUploadingAll] = useState(false);

  // Shared defaults for bulk uploads
  const [defaultCategoryId, setDefaultCategoryId] = useState<string>("none");
  const [defaultSubject, setDefaultSubject] = useState("");
  const [defaultVisibility, setDefaultVisibility] = useState<"public" | "private">("public");
  const [defaultTags, setDefaultTags] = useState("");

  useEffect(() => {
    if (defaultCategoryId === "none" && categories.length > 0) {
      // keep none unless chosen
    }
  }, [categories, defaultCategoryId]);

  const updateItem = useCallback((localId: string, patch: Partial<QueuedUploadItem>) => {
    setQueue((prev) => prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item)));
  }, []);

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      for (const file of files) {
        const localId = crypto.randomUUID();
        const resolvedMime = resolveAllowedMimeType(file.name, file.type);

        if (!resolvedMime) {
          toast.error(`Unsupported format: ${file.name}. Allowed: PDF, JPG, JPEG, PNG, WEBP.`);
          continue;
        }

        if (file.size <= 0) {
          toast.error(`File is empty: ${file.name}`);
          continue;
        }

        if (file.size > settings.max_file_size_bytes) {
          toast.error(
            `${file.name} (${formatBytes(file.size)}) exceeds the ${formatBytes(
              settings.max_file_size_bytes
            )} limit.`
          );
          continue;
        }

        const baseTitle = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || file.name;

        const initialItem: QueuedUploadItem = {
          localId,
          file,
          mimeType: resolvedMime,
          title: baseTitle,
          description: "",
          subject: defaultSubject,
          categoryId: defaultCategoryId,
          tagsInput: defaultTags,
          visibility: defaultVisibility,
          fileHash: "",
          previewDataUrl: null,
          thumbnailBlob: null,
          pageCount: null,
          width: null,
          height: null,
          progress: 0,
          status: "preparing",
        };

        setQueue((prev) => [initialItem, ...prev]);

        // Process hash and preview/thumbnail asynchronously
        try {
          const fileHash = await computeFileSha256(file);
          if (resolvedMime === "application/pdf") {
            const pdfMeta = await processPdfForPreview(file);
            updateItem(localId, {
              fileHash,
              previewDataUrl: pdfMeta.previewDataUrl,
              thumbnailBlob: pdfMeta.thumbnailBlob,
              pageCount: pdfMeta.pageCount,
              status: "ready",
            });
          } else {
            const imgMeta = await processImageForPreview(file);
            updateItem(localId, {
              fileHash,
              previewDataUrl: imgMeta.previewDataUrl,
              thumbnailBlob: imgMeta.thumbnailBlob,
              width: imgMeta.width,
              height: imgMeta.height,
              status: "ready",
            });
          }
        } catch {
          updateItem(localId, {
            status: "error",
            errorMessage: "Failed to prepare file preview or fingerprint.",
          });
        }
      }
    },
    [defaultCategoryId, defaultSubject, defaultTags, defaultVisibility, settings.max_file_size_bytes, updateItem]
  );

  const uploadSingleItem = useCallback(
    async (item: QueuedUploadItem, overrideDuplicate = false): Promise<boolean> => {
      if (!item.title.trim()) {
        updateItem(item.localId, { status: "error", errorMessage: "Title is required." });
        toast.error(`Please enter a title for ${item.file.name}`);
        return false;
      }

      updateItem(item.localId, {
        status: "uploading",
        progress: 5,
        errorMessage: undefined,
      });

      try {
        const prepRes = await fetch("/api/materials/prepare-upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: item.file.name,
            mimeType: item.mimeType,
            fileSize: item.file.size,
            fileHash: item.fileHash,
            allowDuplicate: overrideDuplicate || Boolean(item.allowDuplicate),
            includeThumbnail: Boolean(item.thumbnailBlob),
          }),
        });

        const prepData = await prepRes.json();

        if (prepRes.status === 409 && prepData.code === "DUPLICATE_FILE") {
          updateItem(item.localId, {
            status: "duplicate",
            progress: 0,
            duplicateTitle: prepData.duplicate?.title || prepData.duplicate?.file_name || "Existing item",
          });
          toast.warning(`Duplicate detected for ${item.file.name}`);
          return false;
        }

        if (!prepRes.ok) {
          throw new Error(prepData.error || "Upload initialization failed.");
        }

        // 1) Upload main file with real-time progress
        await uploadToSignedUrlWithProgress(
          prepData.fileUpload.signedUrl,
          item.file,
          (pct) => {
            const scaled = Math.round(5 + pct * 0.8);
            updateItem(item.localId, { progress: scaled });
          }
        );

        // 2) Upload generated thumbnail if available
        let thumbnailPath: string | null = null;
        if (prepData.thumbnailUpload && item.thumbnailBlob) {
          await uploadToSignedUrlWithProgress(
            prepData.thumbnailUpload.signedUrl,
            item.thumbnailBlob,
            (pct) => {
              updateItem(item.localId, { progress: Math.round(85 + pct * 0.1) });
            }
          );
          thumbnailPath = prepData.thumbnailUpload.path;
        }

        // 3) Finalize in PostgreSQL with server-side magic byte verification
        const tags = item.tagsInput
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);

        const finRes = await fetch("/api/materials/finalize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: item.title.trim(),
            description: item.description.trim(),
            subject: item.subject.trim(),
            categoryId: item.categoryId === "none" ? null : item.categoryId,
            tags,
            visibility: item.visibility,
            filePath: prepData.fileUpload.path,
            thumbnailPath,
            fileName: item.file.name,
            mimeType: item.mimeType,
            fileSize: item.file.size,
            fileHash: item.fileHash,
            pageCount: item.pageCount,
            width: item.width,
            height: item.height,
          }),
        });

        const finData = await finRes.json();
        if (!finRes.ok) {
          throw new Error(finData.error || "Failed to register material in database.");
        }

        updateItem(item.localId, {
          status: "done",
          progress: 100,
          uploadedAt: finData.material?.created_at || new Date().toISOString(),
        });

        toast.success(`Uploaded "${item.title}" to cloud library`);
        if (finData.material && onMaterialUploaded) {
          onMaterialUploaded(finData.material);
        }
        await refreshAuth();
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Upload failed.";
        updateItem(item.localId, {
          status: "error",
          progress: 0,
          errorMessage: message,
        });
        toast.error(`${item.file.name}: ${message}`);
        return false;
      }
    },
    [onMaterialUploaded, refreshAuth, updateItem]
  );

  async function handleUploadAll() {
    const candidates = queue.filter(
      (q) => q.status === "ready" || q.status === "error"
    );
    if (candidates.length === 0) return;

    setIsUploadingAll(true);
    for (const item of candidates) {
      await uploadSingleItem(item);
    }
    setIsUploadingAll(false);
  }

  function applyBulkDefaultsToReady() {
    setQueue((prev) =>
      prev.map((item) =>
        item.status === "ready" || item.status === "error"
          ? {
              ...item,
              categoryId: defaultCategoryId,
              subject: defaultSubject || item.subject,
              visibility: defaultVisibility,
              tagsInput: defaultTags || item.tagsInput,
            }
          : item
      )
    );
    toast.success("Applied shared metadata defaults to queued files");
  }

  const pendingCount = queue.filter((q) => q.status === "ready" || q.status === "error").length;

  return (
    <div className="space-y-6">
      {/* Bulk Defaults Bar */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Sparkles className="h-4 w-4 text-violet-600" />
            Default Metadata for Queued Files
          </CardTitle>
          <CardDescription>
            Pre-fill category, subject, visibility, and tags when uploading single or multiple files.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Category</label>
            <Select value={defaultCategoryId} onValueChange={setDefaultCategoryId}>
              <SelectTrigger>
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Uncategorized</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Subject</label>
            <Input
              list="subject-suggestions"
              placeholder="e.g. Computer Networks"
              value={defaultSubject}
              onChange={(e) => setDefaultSubject(e.target.value)}
            />
            <datalist id="subject-suggestions">
              {SUBJECT_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Visibility</label>
            <Select
              value={defaultVisibility}
              onValueChange={(v) => setDefaultVisibility(v as "public" | "private")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="public">Public Catalog</SelectItem>
                <SelectItem value="private">Private (Authorized)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Tags (comma-separated)
            </label>
            <div className="flex gap-2">
              <Input
                placeholder="lab, semester-5, notes"
                value={defaultTags}
                onChange={(e) => setDefaultTags(e.target.value)}
              />
              {queue.length > 0 && (
                <Button type="button" variant="outline" size="sm" onClick={applyBulkDefaultsToReady}>
                  Apply
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files) {
            handleFilesSelected(e.dataTransfer.files);
          }
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed p-10 text-center transition-all ${
          isDragging
            ? "border-blue-500 bg-blue-50/80 scale-[1.01] dark:border-blue-400 dark:bg-blue-950/30"
            : "border-slate-300 bg-white hover:border-blue-400 hover:bg-slate-50/80 dark:border-slate-700 dark:bg-slate-900/70 dark:hover:border-blue-600"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              handleFilesSelected(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-lg shadow-blue-600/20 transition-transform group-hover:scale-105">
          <UploadCloud className="h-8 w-8" />
        </div>
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
          Drag & drop PDFs or images here
        </h3>
        <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
          Or click to browse multiple files. Supports PDF, JPG, JPEG, PNG, and WEBP up to{" "}
          <strong>{formatBytes(settings.max_file_size_bytes)}</strong> per file.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Badge variant="default">Auto PDF Cover Thumbnail</Badge>
          <Badge variant="purple">SHA-256 Duplicate Check</Badge>
          <Badge variant="secondary">Persistent Cloud Storage</Badge>
        </div>
      </div>

      {/* Upload Queue */}
      {queue.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Upload Queue ({queue.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Review auto-generated thumbnails and edit metadata before or during upload.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => inputRef.current?.click()}
              >
                <Plus className="h-4 w-4" />
                Add Files
              </Button>
              <Button
                type="button"
                disabled={pendingCount === 0 || isUploadingAll}
                onClick={handleUploadAll}
              >
                {isUploadingAll ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UploadCloud className="h-4 w-4" />
                )}
                {isUploadingAll ? "Uploading..." : `Upload All (${pendingCount})`}
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            {queue.map((item) => {
              const isPdf = item.mimeType === "application/pdf";
              const disabledEdit = item.status === "uploading" || item.status === "done";

              return (
                <Card key={item.localId} className="overflow-hidden">
                  <div className="grid gap-5 p-5 md:grid-cols-[180px_1fr]">
                    {/* Preview Column */}
                    <div className="flex flex-col items-center gap-2">
                      <div className="relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950">
                        {item.status === "preparing" ? (
                          <div className="flex flex-col items-center gap-2 text-xs text-slate-500">
                            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                            Generating preview...
                          </div>
                        ) : item.previewDataUrl ? (
                          <img
                            src={item.previewDataUrl}
                            alt={`Preview of ${item.title}`}
                            className="h-full w-full object-cover"
                          />
                        ) : isPdf ? (
                          <FileText className="h-12 w-12 text-blue-500" />
                        ) : (
                          <ImageIcon className="h-12 w-12 text-violet-500" />
                        )}
                        <div className="absolute left-2 top-2">
                          <Badge variant={isPdf ? "default" : "purple"}>
                            {isPdf ? "PDF" : "IMAGE"}
                          </Badge>
                        </div>
                      </div>
                      <div className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                        {formatBytes(item.file.size)}
                        {item.pageCount ? ` • ${item.pageCount} pages` : ""}
                        {item.width && item.height ? ` • ${item.width}×${item.height}` : ""}
                      </div>
                    </div>

                    {/* Metadata & Status Column */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-slate-500">
                            {item.file.name}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {item.status === "done" && (
                            <Badge variant="success">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Saved {item.uploadedAt ? formatDateTime(item.uploadedAt) : ""}
                            </Badge>
                          )}
                          {item.status === "error" && (
                            <Badge variant="destructive">
                              <XCircle className="h-3.5 w-3.5" />
                              Failed
                            </Badge>
                          )}
                          {item.status === "duplicate" && (
                            <Badge variant="warning">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Duplicate Detected
                            </Badge>
                          )}
                          {item.status !== "uploading" && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label="Remove from queue"
                              onClick={() =>
                                setQueue((prev) => prev.filter((q) => q.localId !== item.localId))
                              }
                            >
                              <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-500" />
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                            Material Title *
                          </label>
                          <Input
                            disabled={disabledEdit}
                            value={item.title}
                            onChange={(e) => updateItem(item.localId, { title: e.target.value })}
                            placeholder="Enter material title"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                            Subject
                          </label>
                          <Input
                            disabled={disabledEdit}
                            list="subject-suggestions"
                            value={item.subject}
                            onChange={(e) => updateItem(item.localId, { subject: e.target.value })}
                            placeholder="e.g. Operating Systems"
                          />
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                            Category
                          </label>
                          <Select
                            disabled={disabledEdit}
                            value={item.categoryId}
                            onValueChange={(v) => updateItem(item.localId, { categoryId: v })}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select category" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Uncategorized</SelectItem>
                              {categories.map((c) => (
                                <SelectItem key={c.id} value={c.id}>
                                  {c.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                            Visibility
                          </label>
                          <Select
                            disabled={disabledEdit}
                            value={item.visibility}
                            onValueChange={(v) =>
                              updateItem(item.localId, { visibility: v as "public" | "private" })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="public">Public</SelectItem>
                              <SelectItem value="private">Private</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <label className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                            <Tag className="h-3 w-3" />
                            Tags
                          </label>
                          <Input
                            disabled={disabledEdit}
                            value={item.tagsInput}
                            onChange={(e) => updateItem(item.localId, { tagsInput: e.target.value })}
                            placeholder="notes, exam, diagram"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Description
                        </label>
                        <Textarea
                          disabled={disabledEdit}
                          rows={2}
                          value={item.description}
                          onChange={(e) => updateItem(item.localId, { description: e.target.value })}
                          placeholder="Add context, chapter references, or summary notes..."
                        />
                      </div>

                      {item.status === "uploading" && (
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs font-medium text-blue-600 dark:text-blue-400">
                            <span>Uploading to cloud storage...</span>
                            <span>{item.progress}%</span>
                          </div>
                          <Progress value={item.progress} />
                        </div>
                      )}

                      {item.status === "error" && item.errorMessage && (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                          {item.errorMessage}
                        </div>
                      )}

                      {item.status === "duplicate" && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                          <span>
                            Identical file content already exists as{" "}
                            <strong>{item.duplicateTitle}</strong>.
                          </span>
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setQueue((prev) => prev.filter((q) => q.localId !== item.localId))
                              }
                            >
                              Skip
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => uploadSingleItem(item, true)}
                            >
                              Upload Anyway
                            </Button>
                          </div>
                        </div>
                      )}

                      {(item.status === "ready" || item.status === "error") && (
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => uploadSingleItem(item)}
                          >
                            <UploadCloud className="h-3.5 w-3.5" />
                            {item.status === "error" ? "Retry Upload" : "Upload This File"}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
