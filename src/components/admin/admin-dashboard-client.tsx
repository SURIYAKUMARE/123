"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BarChart3,
  Download,
  Eye,
  FileText,
  FolderKanban,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/app-providers";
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatBytes, formatDate, formatDateTime } from "@/lib/format";
import type {
  AdminDashboardStats,
  Category,
  MaterialWithMeta,
  Profile,
} from "@/types/database";

export function AdminDashboardClient() {
  const { user, loading: authLoading, refreshAuth } = useAuth();
  const [stats, setStats] = useState<(AdminDashboardStats & { configured?: boolean }) | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [deletedMaterials, setDeletedMaterials] = useState<MaterialWithMeta[]>([]);
  const [fetching, setFetching] = useState(false);

  // Settings form state
  const [maxFileMb, setMaxFileMb] = useState("50");
  const [quotaMb, setQuotaMb] = useState("1024");
  const [allowViewerUploads, setAllowViewerUploads] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // New category quick form
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [newCatColor, setNewCatColor] = useState("#2563eb");

  const fetchAdminPayload = useCallback(async () => {
    const [statsRes, usersRes, catsRes, binRes, settingsRes] = await Promise.all([
      fetch("/api/admin/stats", { cache: "no-store" }),
      fetch("/api/admin/users", { cache: "no-store" }),
      fetch("/api/categories", { cache: "no-store" }),
      fetch("/api/materials?deletedOnly=true&limit=100", { cache: "no-store" }),
      fetch("/api/admin/settings", { cache: "no-store" }),
    ]);

    const sData = statsRes.ok ? ((await statsRes.json()) as AdminDashboardStats) : null;
    const uData = usersRes.ok ? await usersRes.json() : null;
    const cData = catsRes.ok ? await catsRes.json() : null;
    const bData = binRes.ok ? await binRes.json() : null;
    const stData = settingsRes.ok ? await settingsRes.json() : null;

    return { sData, uData, cData, bData, stData };
  }, []);

  const loadAll = useCallback(async () => {
    setFetching(true);
    try {
      const { sData, uData, cData, bData, stData } = await fetchAdminPayload();
      if (sData) setStats(sData);
      if (uData) setUsers(uData.users || []);
      if (cData) setCategories(cData.categories || []);
      if (bData) setDeletedMaterials(bData.items || []);
      if (stData?.settings) {
        setMaxFileMb(String(Math.round(stData.settings.max_file_size_bytes / (1024 * 1024))));
        setQuotaMb(String(Math.round(stData.settings.storage_quota_bytes / (1024 * 1024))));
        setAllowViewerUploads(Boolean(stData.settings.allow_viewer_uploads));
      }
    } catch {
      toast.error("Failed to load administrator dashboard data.");
    } finally {
      setFetching(false);
    }
  }, [fetchAdminPayload]);

  useEffect(() => {
    if (!user?.isAdmin) return;
    let active = true;
    fetchAdminPayload()
      .then(({ sData, uData, cData, bData, stData }) => {
        if (!active) return;
        if (sData) setStats(sData);
        if (uData) setUsers(uData.users || []);
        if (cData) setCategories(cData.categories || []);
        if (bData) setDeletedMaterials(bData.items || []);
        if (stData?.settings) {
          setMaxFileMb(String(Math.round(stData.settings.max_file_size_bytes / (1024 * 1024))));
          setQuotaMb(String(Math.round(stData.settings.storage_quota_bytes / (1024 * 1024))));
          setAllowViewerUploads(Boolean(stData.settings.allow_viewer_uploads));
        }
      })
      .catch(() => {
        if (active) toast.error("Failed to load administrator dashboard data.");
      });
    return () => {
      active = false;
    };
  }, [user, fetchAdminPayload]);

  const loading = authLoading || fetching;

  async function handleToggleVisibility(mat: MaterialWithMeta) {
    const nextVis = mat.visibility === "public" ? "private" : "public";
    const res = await fetch(`/api/materials/${mat.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visibility: nextVis }),
    });
    if (!res.ok) {
      toast.error("Failed to update visibility.");
      return;
    }
    toast.success(`"${mat.title}" is now ${nextVis}`);
    loadAll();
  }

  async function handleUpdateUser(
    targetUserId: string,
    patch: Partial<Pick<Profile, "role" | "can_download" | "can_view_private" | "can_upload" | "is_active">>
  ) {
    const res = await fetch(`/api/admin/users/${targetUserId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to update permissions.");
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === targetUserId ? data.user : u)));
    toast.success("User permissions updated");
  }

  async function handleRestore(materialId: string) {
    const res = await fetch(`/api/materials/${materialId}/restore`, { method: "POST" });
    if (!res.ok) {
      toast.error("Failed to restore material.");
      return;
    }
    toast.success("Material restored to library");
    loadAll();
  }

  async function handlePermanentDelete(materialId: string, title: string) {
    const res = await fetch(`/api/materials/${materialId}?permanent=true`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = await res.json();
      toast.error(data.error || "Permanent delete failed.");
      return;
    }
    toast.success(`Permanently deleted "${title}" from cloud storage and database.`);
    loadAll();
    refreshAuth();
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCatName, description: newCatDesc, color: newCatColor }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to create category.");
      return;
    }
    setNewCatName("");
    setNewCatDesc("");
    toast.success("Category created");
    loadAll();
  }

  async function handleDeleteCategory(id: string) {
    const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Failed to delete category.");
      return;
    }
    toast.success("Category deleted");
    loadAll();
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const maxBytes = Number(maxFileMb) * 1024 * 1024;
    const quotaBytes = Number(quotaMb) * 1024 * 1024;

    if (!Number.isFinite(maxBytes) || maxBytes < 1024 * 1024) {
      toast.error("Maximum file size must be at least 1 MB.");
      return;
    }
    if (!Number.isFinite(quotaBytes) || quotaBytes < 10 * 1024 * 1024) {
      toast.error("Storage quota must be at least 10 MB.");
      return;
    }

    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          max_file_size_bytes: Math.round(maxBytes),
          storage_quota_bytes: Math.round(quotaBytes),
          allow_viewer_uploads: allowViewerUploads,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save settings.");
        return;
      }
      await refreshAuth();
      await loadAll();
      toast.success("System settings saved");
    } finally {
      setSavingSettings(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  if (!user || !user.isAdmin) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/60">
          <Lock className="h-6 w-6" />
        </div>
        <CardTitle>Administrator access required</CardTitle>
        <CardDescription className="mt-2">
          Only accounts with the <strong>admin</strong> role can view analytics, manage users, or access the Recycle Bin.
        </CardDescription>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild variant="outline">
            <Link href="/materials">Return to Catalog</Link>
          </Button>
        </div>
      </Card>
    );
  }

  const quotaPct =
    stats && stats.storageQuotaBytes > 0
      ? Math.min(100, Math.round((stats.storageUsedBytes / stats.storageQuotaBytes) * 100))
      : 0;

  const maxActivity = Math.max(
    1,
    ...(stats?.uploadActivity.map((d) => Math.max(d.uploads, d.downloads, d.views)) ?? [1])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            <ShieldCheck className="h-6 w-6 text-violet-600" />
            Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Live database statistics, storage telemetry, user permissions, categories, and recycle bin.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadAll}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button asChild size="sm">
            <Link href="/upload">
              <UploadCloud className="h-4 w-4" />
              Upload Material
            </Link>
          </Button>
        </div>
      </div>

      {/* Supabase Unconfigured Notice */}
      {stats && stats.configured === false && (
        <Card className="border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <p className="font-semibold">Supabase credentials are not configured yet</p>
          <p className="mt-1 text-xs opacity-90">
            Set <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code> in <code>.env.local</code> or Vercel to view live database metrics and manage cloud files.
          </p>
        </Card>
      )}

      {/* Real Database Metrics Grid */}
      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Materials</span>
              <Layers className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{stats.totalMaterials}</p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>PDF Documents</span>
              <FileText className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{stats.totalPdfs}</p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Images</span>
              <ImageIcon className="h-4 w-4 text-violet-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{stats.totalImages}</p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Downloads</span>
              <Download className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{stats.totalDownloads}</p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Views</span>
              <Eye className="h-4 w-4 text-sky-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{stats.totalViews}</p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Storage Used</span>
              <HardDrive className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{formatBytes(stats.storageUsedBytes)}</p>
            <p className="text-[11px] text-slate-400">
              {quotaPct}% of {formatBytes(stats.storageQuotaBytes)}
            </p>
          </Card>
        </div>
      )}

      <Tabs defaultValue="analytics" className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="analytics">
            <BarChart3 className="mr-1.5 h-4 w-4" />
            Analytics & Recent
          </TabsTrigger>
          <TabsTrigger value="users">
            <Users className="mr-1.5 h-4 w-4" />
            Users ({users.length})
          </TabsTrigger>
          <TabsTrigger value="categories">
            <FolderKanban className="mr-1.5 h-4 w-4" />
            Categories ({categories.length})
          </TabsTrigger>
          <TabsTrigger value="recycle">
            <Trash2 className="mr-1.5 h-4 w-4" />
            Recycle Bin ({deletedMaterials.length})
          </TabsTrigger>
          <TabsTrigger value="settings">
            <Settings className="mr-1.5 h-4 w-4" />
            Limits & Quota
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: ANALYTICS & RECENT UPLOADS */}
        <TabsContent value="analytics" className="space-y-6">
          {stats && (
            <>
              <div className="grid gap-6 lg:grid-cols-2">
                {/* 14-day Activity Chart */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Activity className="h-4 w-4 text-blue-600" />
                      14-Day Upload & Engagement Activity
                    </CardTitle>
                    <CardDescription>
                      Real-time counts derived from PostgreSQL activity_logs
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex h-48 items-end gap-1.5 pt-4">
                      {stats.uploadActivity.map((day) => {
                        const uploadH = Math.round((day.uploads / maxActivity) * 100);
                        const dlH = Math.round((day.downloads / maxActivity) * 100);
                        const viewH = Math.round((day.views / maxActivity) * 100);
                        return (
                          <div
                            key={day.date}
                            className="group relative flex flex-1 flex-col items-center gap-1"
                            title={`${day.date}: ${day.uploads} uploads, ${day.views} views, ${day.downloads} downloads`}
                          >
                            <div className="flex h-36 w-full items-end justify-center gap-0.5">
                              <div
                                className="w-1.5 rounded-t bg-blue-600 transition-all"
                                style={{ height: `${Math.max(day.uploads > 0 ? 8 : 2, uploadH)}%` }}
                              />
                              <div
                                className="w-1.5 rounded-t bg-violet-500 transition-all"
                                style={{ height: `${Math.max(day.views > 0 ? 8 : 2, viewH)}%` }}
                              />
                              <div
                                className="w-1.5 rounded-t bg-emerald-500 transition-all"
                                style={{ height: `${Math.max(day.downloads > 0 ? 8 : 2, dlH)}%` }}
                              />
                            </div>
                            <span className="text-[9px] text-slate-400">
                              {day.date.slice(5)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Uploads
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-violet-500" /> Views
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Downloads
                      </span>
                    </div>
                  </CardContent>
                </Card>

                {/* Category Distribution & Storage */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FolderKanban className="h-4 w-4 text-violet-600" />
                      Category Distribution
                    </CardTitle>
                    <CardDescription>
                      Active materials and storage consumption per category
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {stats.categoryDistribution.length === 0 ? (
                      <p className="text-sm text-slate-500">No active materials yet.</p>
                    ) : (
                      stats.categoryDistribution.map((cat) => {
                        const pct =
                          stats.totalMaterials > 0
                            ? Math.round((cat.count / stats.totalMaterials) * 100)
                            : 0;
                        return (
                          <div key={cat.categoryId || "uncategorized"} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-slate-700 dark:text-slate-200">
                                {cat.name}
                              </span>
                              <span className="text-slate-500">
                                {cat.count} item(s) • {formatBytes(cat.bytes)} ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: cat.color,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}

                    <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                      <div className="mb-1.5 flex justify-between text-xs font-medium">
                        <span>Total Storage Quota</span>
                        <span>
                          {formatBytes(stats.storageUsedBytes)} /{" "}
                          {formatBytes(stats.storageQuotaBytes)}
                        </span>
                      </div>
                      <Progress value={quotaPct} />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Recently Uploaded Materials Table */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Recently Uploaded Materials</CardTitle>
                  <CardDescription>
                    Manage public/private visibility or inspect uploaded entries.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {stats.recentUploads.length === 0 ? (
                    <p className="text-sm text-slate-500">No materials uploaded yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800">
                            <th className="pb-2.5 pr-4 font-medium">Title</th>
                            <th className="pb-2.5 pr-4 font-medium">Type</th>
                            <th className="pb-2.5 pr-4 font-medium">Size</th>
                            <th className="pb-2.5 pr-4 font-medium">Views / DL</th>
                            <th className="pb-2.5 pr-4 font-medium">Visibility</th>
                            <th className="pb-2.5 font-medium">Uploaded</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {stats.recentUploads.map((m) => (
                            <tr key={m.id}>
                              <td className="py-3 pr-4 font-medium">
                                <Link
                                  href={`/materials/${m.id}`}
                                  className="text-blue-600 hover:underline dark:text-blue-400"
                                >
                                  {m.title}
                                </Link>
                              </td>
                              <td className="py-3 pr-4">
                                <Badge variant={m.file_type === "pdf" ? "default" : "purple"}>
                                  {m.file_type.toUpperCase()}
                                </Badge>
                              </td>
                              <td className="py-3 pr-4 text-xs text-slate-500">
                                {formatBytes(m.file_size)}
                              </td>
                              <td className="py-3 pr-4 text-xs text-slate-500">
                                {m.view_count} / {m.download_count}
                              </td>
                              <td className="py-3 pr-4">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleToggleVisibility(m)}
                                >
                                  {m.visibility === "public" ? "Public" : "Private"}
                                </Button>
                              </td>
                              <td className="py-3 text-xs text-slate-500">
                                {formatDate(m.created_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* TAB 2: USER PERMISSIONS */}
        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle>User Roles & Permissions</CardTitle>
              <CardDescription>
                Assign Admin or Viewer roles and control download, upload, and private-material access per user.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {users.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  MaterialHub is running in login-free Open Access mode. Registered profiles will appear here automatically if accounts are created in Supabase Auth.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800">
                      <th className="pb-2.5 pr-4 font-medium">User</th>
                      <th className="pb-2.5 pr-4 font-medium">Role</th>
                      <th className="pb-2.5 pr-4 font-medium">Can Download</th>
                      <th className="pb-2.5 pr-4 font-medium">Private Access</th>
                      <th className="pb-2.5 pr-4 font-medium">Can Upload</th>
                      <th className="pb-2.5 font-medium">Active</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {users.map((u) => {
                      const isSelf = u.id === user.id;
                      return (
                        <tr key={u.id}>
                          <td className="py-3 pr-4">
                            <p className="font-medium text-slate-900 dark:text-white">
                              {u.full_name || "Unnamed"} {isSelf ? "(You)" : ""}
                            </p>
                            <p className="text-xs text-slate-500">{u.email}</p>
                          </td>
                          <td className="py-3 pr-4">
                            <Select
                              disabled={isSelf}
                              value={u.role}
                              onValueChange={(val) =>
                                handleUpdateUser(u.id, { role: val as "admin" | "viewer" })
                              }
                            >
                              <SelectTrigger className="h-8 w-28">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="admin">Admin</SelectItem>
                                <SelectItem value="viewer">Viewer</SelectItem>
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="py-3 pr-4">
                            <Switch
                              checked={u.can_download}
                              onCheckedChange={(v) => handleUpdateUser(u.id, { can_download: v })}
                            />
                          </td>
                          <td className="py-3 pr-4">
                            <Switch
                              checked={u.can_view_private}
                              onCheckedChange={(v) =>
                                handleUpdateUser(u.id, { can_view_private: v })
                              }
                            />
                          </td>
                          <td className="py-3 pr-4">
                            <Switch
                              checked={u.can_upload}
                              onCheckedChange={(v) => handleUpdateUser(u.id, { can_upload: v })}
                            />
                          </td>
                          <td className="py-3">
                            <Switch
                              disabled={isSelf}
                              checked={u.is_active}
                              onCheckedChange={(v) => handleUpdateUser(u.id, { is_active: v })}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: CATEGORIES */}
        <TabsContent value="categories" className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Category</CardTitle>
              <CardDescription>Create a new material category.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateCategory} className="space-y-3">
                <Input
                  required
                  placeholder="Category name"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
                <Input
                  placeholder="Short description"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                />
                <div className="flex items-center gap-3">
                  <label className="text-xs font-medium">Accent Color</label>
                  <input
                    type="color"
                    value={newCatColor}
                    onChange={(e) => setNewCatColor(e.target.value)}
                    className="h-8 w-12 cursor-pointer rounded border border-slate-200 bg-transparent"
                  />
                </div>
                <Button type="submit" className="w-full">
                  <Plus className="h-4 w-4" />
                  Create Category
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Existing Categories</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ backgroundColor: c.color }}
                    />
                    <div>
                      <p className="text-sm font-semibold">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        {c.material_count ?? 0} material(s) • {c.description || "No description"}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${c.name}`}
                    onClick={() => handleDeleteCategory(c.id)}
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: RECYCLE BIN */}
        <TabsContent value="recycle">
          <Card>
            <CardHeader>
              <CardTitle>Recycle Bin</CardTitle>
              <CardDescription>
                Soft-deleted materials remain preserved until restored or permanently deleted from cloud storage.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {deletedMaterials.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Recycle bin is empty.
                </p>
              ) : (
                <div className="space-y-3">
                  {deletedMaterials.map((mat) => (
                    <div
                      key={mat.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{mat.title}</p>
                        <p className="text-xs text-slate-500">
                          {mat.file_name} • {formatBytes(mat.file_size)} • Deleted{" "}
                          {mat.deleted_at ? formatDateTime(mat.deleted_at) : ""}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRestore(mat.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => handlePermanentDelete(mat.id, mat.title)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Forever
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: STORAGE & LIMITS */}
        <TabsContent value="settings">
          <Card className="max-w-xl">
            <CardHeader>
              <CardTitle>Upload Limits & Storage Quota</CardTitle>
              <CardDescription>
                Configure global file size limits, cloud storage quota alerts, and viewer upload policy.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Maximum File Size Limit (MB)</label>
                  <Input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={maxFileMb}
                    onChange={(e) => setMaxFileMb(e.target.value)}
                  />
                  <p className="text-[11px] text-slate-500">
                    Supabase Free Tier supports up to 50 MB per object by default.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Total Storage Quota Limit (MB)</label>
                  <Input
                    type="number"
                    min={10}
                    max={102400}
                    required
                    value={quotaMb}
                    onChange={(e) => setQuotaMb(e.target.value)}
                  />
                  <p className="text-[11px] text-slate-500">
                    Supabase Free Tier provides 1024 MB (1 GB) storage. Uploads pause cleanly if quota is reached.
                  </p>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <div>
                    <p className="text-sm font-medium">Allow All Viewers to Upload</p>
                    <p className="text-xs text-slate-500">
                      When disabled, only Admins and explicitly permitted users can upload.
                    </p>
                  </div>
                  <Switch
                    checked={allowViewerUploads}
                    onCheckedChange={setAllowViewerUploads}
                  />
                </div>

                <Button type="submit" disabled={savingSettings}>
                  {savingSettings ? "Saving..." : "Save Configuration"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
