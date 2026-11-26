"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Download,
  Edit3,
  Eye,
  FileText,
  Heart,
  History,
  Lock,
  RefreshCw,
  Share2,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/app-providers";
import { PdfReader } from "@/components/viewer/pdf-reader";
import { ImageViewer } from "@/components/viewer/image-viewer";
import { ShareDialog } from "@/components/materials/share-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import { cn, formatBytes, formatDateTime } from "@/lib/format";
import {
  computeFileSha256,
  processImageForPreview,
  processPdfForPreview,
  uploadToSignedUrlWithProgress,
} from "@/lib/client-file-processor";
import { resolveAllowedMimeType } from "@/lib/validation";
import type { Category, MaterialVersion, MaterialWithMeta } from "@/types/database";

interface MaterialDetailClientProps {
  initialMaterial: MaterialWithMeta;
  initialVersions: MaterialVersion[];
  initialPreviewUrl: string;
  categories: Category[];
}

export function MaterialDetailClient({
  initialMaterial,
  initialVersions,
  initialPreviewUrl,
  categories,
}: MaterialDetailClientProps) {
  const router = useRouter();
  const { user, settings } = useAuth();

  const [material, setMaterial] = useState<MaterialWithMeta>(initialMaterial);
  const [versions, setVersions] = useState<MaterialVersion[]>(initialVersions);
  const [previewUrl, setPreviewUrl] = useState<string>(initialPreviewUrl);
  const [shareOpen, setShareOpen] = useState(false);

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(material.title);
  const [editSubject, setEditSubject] = useState(material.subject);
  const [editCategoryId, setEditCategoryId] = useState(material.category_id || "none");
  const [editVisibility, setEditVisibility] = useState<"public" | "private">(material.visibility);
  const [editTags, setEditTags] = useState(material.tags.join(", "));
  const [editDescription, setEditDescription] = useState(material.description);
  const [savingEdit, setSavingEdit] = useState(false);

  // Replace file / version modal
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [changeNote, setChangeNote] = useState("");
  const [replacing, setReplacing] = useState(false);

  // Track view once on mount
  useEffect(() => {
    fetch(`/api/materials/${material.id}?trackView=1`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.material) {
          setMaterial(data.material);
          if (data.previewUrl) setPreviewUrl(data.previewUrl);
          if (data.versions) setVersions(data.versions);
        }
      })
      .catch(() => {});
  }, [material.id]);

  async function handleDownload(versionNumber?: number) {
    try {
      const qs = versionNumber ? `?version=${versionNumber}` : "";
      const res = await fetch(`/api/materials/${material.id}/download${qs}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Download failed.");
        return;
      }

      setMaterial((prev) => ({
        ...prev,
        download_count: data.downloadCount ?? prev.download_count + 1,
      }));

      const link = document.createElement("a");
      link.href = data.url;
      link.download = data.fileName || material.file_name;
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(`Downloading ${data.fileName || material.file_name}`);
    } catch {
      toast.error("Failed to download file.");
    }
  }

  async function handleToggleFavorite() {
    try {
      const res = await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ materialId: material.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update favorite.");
        return;
      }
      setMaterial((prev) => ({ ...prev, is_favorited: Boolean(data.favorited) }));
      toast.success(data.favorited ? "Added to favorites" : "Removed from favorites");
    } catch {
      toast.error("Could not update favorite.");
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/materials/${material.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          subject: editSubject,
          categoryId: editCategoryId === "none" ? null : editCategoryId,
          visibility: editVisibility,
          tags: editTags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          description: editDescription,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to update material.");
        return;
      }
      if (data.material) setMaterial(data.material);
      setEditOpen(false);
      toast.success("Material details updated");
    } catch {
      toast.error("Failed to update material.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleReplaceSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!replaceFile) return;

    const mimeType = resolveAllowedMimeType(replaceFile.name, replaceFile.type);
    if (!mimeType) {
      toast.error("Unsupported file format. Allowed: PDF, JPG, JPEG, PNG, WEBP.");
      return;
    }
    if (replaceFile.size > settings.max_file_size_bytes) {
      toast.error(`File exceeds limit of ${formatBytes(settings.max_file_size_bytes)}.`);
      return;
    }

    setReplacing(true);
    try {
      const fileHash = await computeFileSha256(replaceFile);
      let thumbnailBlob: Blob | null = null;
      let pageCount: number | null = null;
      let width: number | null = null;
      let height: number | null = null;

      if (mimeType === "application/pdf") {
        const pdfMeta = await processPdfForPreview(replaceFile);
        thumbnailBlob = pdfMeta.thumbnailBlob;
        pageCount = pdfMeta.pageCount;
      } else {
        const imgMeta = await processImageForPreview(replaceFile);
        thumbnailBlob = imgMeta.thumbnailBlob;
        width = imgMeta.width;
        height = imgMeta.height;
      }

      const prepRes = await fetch("/api/materials/prepare-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: replaceFile.name,
          mimeType,
          fileSize: replaceFile.size,
          fileHash,
          allowDuplicate: true,
          includeThumbnail: Boolean(thumbnailBlob),
        }),
      });
      const prepData = await prepRes.json();
      if (!prepRes.ok) throw new Error(prepData.error || "Failed to prepare replacement upload.");

      await uploadToSignedUrlWithProgress(prepData.fileUpload.signedUrl, replaceFile);

      let thumbnailPath: string | null = null;
      if (prepData.thumbnailUpload && thumbnailBlob) {
        await uploadToSignedUrlWithProgress(prepData.thumbnailUpload.signedUrl, thumbnailBlob);
        thumbnailPath = prepData.thumbnailUpload.path;
      }

      const repRes = await fetch(`/api/materials/${material.id}/replace`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filePath: prepData.fileUpload.path,
          thumbnailPath,
          fileName: replaceFile.name,
          mimeType,
          fileSize: replaceFile.size,
          fileHash,
          changeNote: changeNote.trim() || "Uploaded new file version",
          pageCount,
          width,
          height,
        }),
      });
      const repData = await repRes.json();
      if (!repRes.ok) throw new Error(repData.error || "Failed to register new version.");

      if (repData.material) setMaterial(repData.material);
      if (repData.previewUrl) setPreviewUrl(repData.previewUrl);
      if (repData.versions) setVersions(repData.versions);

      setReplaceOpen(false);
      setReplaceFile(null);
      setChangeNote("");
      toast.success(`Updated to Version ${repData.material?.current_version ?? ""}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to replace file.");
    } finally {
      setReplacing(false);
    }
  }

  async function handleMoveToRecycleBin() {
    try {
      const res = await fetch(`/api/materials/${material.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Failed to delete material.");
        return;
      }
      toast.success("Moved material to Recycle Bin");
      router.push("/materials");
      router.refresh();
    } catch {
      toast.error("Failed to delete material.");
    }
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link href="/materials">
              <ArrowLeft className="h-4 w-4" />
              Catalog
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={material.file_type === "pdf" ? "default" : "purple"}>
              {material.file_type.toUpperCase()}
            </Badge>
            <Badge variant={material.visibility === "public" ? "success" : "warning"}>
              {material.visibility === "private" && <Lock className="h-3 w-3" />}
              {material.visibility === "public" ? "Public" : "Private"}
            </Badge>
            <Badge variant="secondary">v{material.current_version}</Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleToggleFavorite}>
            <Heart
              className={cn(
                "h-4 w-4",
                material.is_favorited ? "fill-rose-500 text-rose-500" : ""
              )}
            />
            {material.is_favorited ? "Favorited" : "Favorite"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setShareOpen(true)}>
            <Share2 className="h-4 w-4" />
            Share
          </Button>
          <Button type="button" size="sm" onClick={() => handleDownload()}>
            <Download className="h-4 w-4" />
            Download
          </Button>
        </div>
      </div>

      {/* Main Split View: Viewer + Metadata Sidebar */}
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-4">
          {material.file_type === "pdf" ? (
            <PdfReader
              url={previewUrl}
              fileName={material.file_name}
              onDownload={() => handleDownload()}
            />
          ) : (
            <ImageViewer
              url={previewUrl}
              title={material.title}
              onDownload={() => handleDownload()}
            />
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg leading-snug">{material.title}</CardTitle>
              {material.subject && (
                <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                  Subject: {material.subject}
                </p>
              )}
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {material.description && (
                <p className="whitespace-pre-line text-slate-600 dark:text-slate-300">
                  {material.description}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/50">
                <div>
                  <span className="text-slate-400">File Size</span>
                  <p className="mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                    {formatBytes(material.file_size)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Category</span>
                  <p className="mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                    {material.category?.name || "Uncategorized"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-blue-500" />
                  <span>{material.view_count} views</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Download className="h-3.5 w-3.5 text-violet-500" />
                  <span>{material.download_count} downloads</span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <p className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  <span className="truncate">{material.file_name}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5" />
                  Uploaded by {material.uploader_name}
                </p>
                <p className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  {formatDateTime(material.created_at)}
                </p>
              </div>

              {material.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {material.tags.map((tag) => (
                    <Badge key={tag} variant="secondary">
                      #{tag}
                    </Badge>
                  ))}
                </div>
              )}

              {user?.isAdmin && (
                <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Admin Actions
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit Details
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setReplaceOpen(true)}>
                      <RefreshCw className="h-3.5 w-3.5" />
                      New Version
                    </Button>
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="w-full"
                    onClick={handleMoveToRecycleBin}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Move to Recycle Bin
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Version History Card */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <History className="h-4 w-4 text-blue-600" />
                Version History ({versions.length || 1})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {versions.length === 0 ? (
                <p className="text-xs text-slate-500">v1 — Initial cloud upload</p>
              ) : (
                versions.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        v{v.version_number} • {formatBytes(v.file_size)}
                      </p>
                      <p className="truncate text-slate-500">{v.change_note || v.file_name}</p>
                      <p className="text-[11px] text-slate-400">{formatDateTime(v.created_at)}</p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Download version ${v.version_number}`}
                      onClick={() => handleDownload(v.version_number)}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Share Dialog */}
      <ShareDialog material={material} open={shareOpen} onOpenChange={setShareOpen} />

      {/* Edit Metadata Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Material Details</DialogTitle>
            <DialogDescription>Update title, category, visibility, tags, or notes.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Title</label>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium">Subject</label>
                <Input value={editSubject} onChange={(e) => setEditSubject(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Category</label>
                <Select value={editCategoryId} onValueChange={setEditCategoryId}>
                  <SelectTrigger>
                    <SelectValue />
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
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium">Visibility</label>
                <Select
                  value={editVisibility}
                  onValueChange={(v) => setEditVisibility(v as "public" | "private")}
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
                <label className="text-xs font-medium">Tags (comma-separated)</label>
                <Input value={editTags} onChange={(e) => setEditTags(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Description</label>
              <Textarea
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Replace File / Upload New Version Dialog */}
      <Dialog open={replaceOpen} onOpenChange={setReplaceOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replace File (New Version)</DialogTitle>
            <DialogDescription>
              Upload an updated PDF or image. Previous versions remain preserved in Version History.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReplaceSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-medium">Replacement File (PDF / Image)</label>
              <Input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                required
                onChange={(e) => setReplaceFile(e.target.files?.[0] || null)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Version Note</label>
              <Input
                placeholder="e.g. Corrected diagram labels and updated chapter 3"
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setReplaceOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!replaceFile || replacing}>
                {replacing ? "Uploading Version..." : "Upload New Version"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
