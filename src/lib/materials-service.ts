import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/supabase/config";
import { STORAGE_BUCKETS, type AllowedMimeType } from "@/lib/constants";
import { verifyMagicBytes } from "@/lib/magic-bytes";
import { getSystemSettings, type UserContext } from "@/lib/auth";
import type {
  AdminDashboardStats,
  Category,
  Material,
  MaterialQueryFilters,
  MaterialVersion,
  MaterialWithMeta,
} from "@/types/database";

function getDbClientSyncOrThrow(serverClient?: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  if (isServiceRoleConfigured()) {
    return createSupabaseAdminClient();
  }
  if (serverClient) return serverClient;
  throw new Error("Supabase server configuration missing.");
}

export function canUserReadMaterial(material: Material, ctx: UserContext | null): boolean {
  if (material.deleted_at) {
    return Boolean(ctx?.isAdmin);
  }
  if (material.visibility === "public") {
    return true;
  }
  if (!ctx) return false;
  if (ctx.profile && !ctx.profile.is_active) {
    return false;
  }
  return (
    ctx.isAdmin ||
    ctx.canViewPrivate ||
    (Boolean(ctx.userId) && material.uploaded_by === ctx.userId)
  );
}

function sanitizePostgrestSearch(term: string): string {
  return term
    .replace(/[%_(),.*]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

async function generateSignedUrlMap(
  bucket: string,
  paths: string[],
  expiresInSeconds = 3600
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (paths.length === 0 || !isServiceRoleConfigured()) return result;

  const uniquePaths = Array.from(new Set(paths.filter(Boolean)));
  if (uniquePaths.length === 0) return result;

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.storage
    .from(bucket)
    .createSignedUrls(uniquePaths, expiresInSeconds);

  if (error || !data) return result;

  for (const item of data) {
    if (item.path && item.signedUrl) {
      result.set(item.path, item.signedUrl);
    }
  }
  return result;
}

export async function enrichMaterials(
  rows: Material[],
  ctx: UserContext | null
): Promise<MaterialWithMeta[]> {
  if (rows.length === 0 || !isSupabaseConfigured()) return [];

  const serverClient = isServiceRoleConfigured() ? undefined : await createSupabaseServerClient();
  const db = getDbClientSyncOrThrow(serverClient);

  const categoryIds = Array.from(
    new Set(rows.map((r) => r.category_id).filter((id): id is string => Boolean(id)))
  );
  const uploaderIds = Array.from(
    new Set(rows.map((r) => r.uploaded_by).filter((id): id is string => Boolean(id)))
  );
  const materialIds = rows.map((r) => r.id);
  const clientKey = ctx?.clientKey || "shared-library";

  const [catRes, profRes, favRes] = await Promise.all([
    categoryIds.length > 0
      ? db.from("categories").select("*").in("id", categoryIds)
      : Promise.resolve({ data: [] }),
    uploaderIds.length > 0 && isServiceRoleConfigured()
      ? db.from("profiles").select("id, full_name").in("id", uploaderIds)
      : Promise.resolve({ data: [] }),
    db
      .from("favorites")
      .select("material_id")
      .eq("client_key", clientKey)
      .in("material_id", materialIds),
  ]);

  const categoryMap = new Map<string, Category>();
  for (const c of (catRes.data || []) as Category[]) {
    categoryMap.set(c.id, c);
  }

  const uploaderMap = new Map<string, string>();
  for (const p of (profRes.data || []) as Array<{ id: string; full_name: string }>) {
    uploaderMap.set(p.id, p.full_name || "Library Contributor");
  }

  const favoriteSet = new Set<string>(
    ((favRes.data || []) as Array<{ material_id: string }>).map((f) => f.material_id)
  );

  const thumbPaths = rows
    .map((r) => r.thumbnail_path)
    .filter((p): p is string => Boolean(p));
  const fallbackImagePaths = rows
    .filter((r) => !r.thumbnail_path && r.file_type === "image")
    .map((r) => r.file_path);

  const [thumbUrlMap, imageFallbackMap] = await Promise.all([
    generateSignedUrlMap(STORAGE_BUCKETS.THUMBNAILS, thumbPaths, 3600),
    generateSignedUrlMap(STORAGE_BUCKETS.MATERIALS, fallbackImagePaths, 3600),
  ]);

  return rows.map((row) => {
    const signedThumb = row.thumbnail_path
      ? thumbUrlMap.get(row.thumbnail_path) ?? `/api/materials/${row.id}/thumbnail`
      : row.file_type === "image"
        ? imageFallbackMap.get(row.file_path) ?? `/api/materials/${row.id}/thumbnail`
        : null;

    return {
      ...row,
      category: row.category_id ? categoryMap.get(row.category_id) ?? null : null,
      uploader_name: row.uploaded_by
        ? uploaderMap.get(row.uploaded_by) ?? "MaterialHub Library"
        : "MaterialHub Library",
      is_favorited: favoriteSet.has(row.id),
      thumbnail_url: signedThumb,
    };
  });
}

export async function listMaterials(
  filters: MaterialQueryFilters,
  ctx: UserContext | null
): Promise<{ items: MaterialWithMeta[]; total: number }> {
  if (!isSupabaseConfigured()) {
    return { items: [], total: 0 };
  }

  const serverClient = isServiceRoleConfigured() ? undefined : await createSupabaseServerClient();
  const db = getDbClientSyncOrThrow(serverClient);
  const clientKey = ctx?.clientKey || "shared-library";

  if (filters.deletedOnly && !ctx?.isAdmin) {
    return { items: [], total: 0 };
  }

  let favoriteMaterialIds: string[] | null = null;
  if (filters.favoritesOnly) {
    const { data: favs } = await db
      .from("favorites")
      .select("material_id")
      .eq("client_key", clientKey);
    favoriteMaterialIds = ((favs || []) as Array<{ material_id: string }>).map(
      (f) => f.material_id
    );
    if (favoriteMaterialIds.length === 0) return { items: [], total: 0 };
  }

  let recentOrderedIds: string[] | null = null;
  if (filters.recentOnly) {
    const { data: recents } = await db
      .from("recent_views")
      .select("material_id")
      .eq("client_key", clientKey)
      .order("viewed_at", { ascending: false })
      .limit(50);
    recentOrderedIds = ((recents || []) as Array<{ material_id: string }>).map(
      (r) => r.material_id
    );
  }

  let query = db.from("materials").select("*", { count: "exact" });

  if (filters.deletedOnly) {
    query = query.not("deleted_at", "is", null);
  } else {
    query = query.is("deleted_at", null);
  }

  if (!ctx || (ctx.profile && !ctx.profile.is_active)) {
    query = query.eq("visibility", "public");
  } else if (!ctx.isAdmin && !ctx.canViewPrivate) {
    query = ctx.userId
      ? query.or(`visibility.eq.public,uploaded_by.eq.${ctx.userId}`)
      : query.eq("visibility", "public");
  }

  if (filters.visibility && filters.visibility !== "all") {
    query = query.eq("visibility", filters.visibility);
  }

  if (filters.categoryId) {
    query = query.eq("category_id", filters.categoryId);
  }

  if (filters.fileType && filters.fileType !== "all") {
    query = query.eq("file_type", filters.fileType);
  }

  if (filters.subject) {
    query = query.ilike("subject", `%${sanitizePostgrestSearch(filters.subject)}%`);
  }

  if (filters.dateFrom) {
    query = query.gte("created_at", `${filters.dateFrom}T00:00:00.000Z`);
  }

  if (filters.dateTo) {
    query = query.lte("created_at", `${filters.dateTo}T23:59:59.999Z`);
  }

  if (favoriteMaterialIds) {
    query = query.in("id", favoriteMaterialIds);
  }

  if (filters.q) {
    const clean = sanitizePostgrestSearch(filters.q);
    if (clean) {
      const tagTokens = clean
        .toLowerCase()
        .split(" ")
        .filter(Boolean)
        .slice(0, 5)
        .join(",");
      query = query.or(
        `title.ilike.%${clean}%,description.ilike.%${clean}%,subject.ilike.%${clean}%,file_name.ilike.%${clean}%,tags.ov.{${tagTokens}}`
      );
    }
  }

  const sort = filters.sort || "newest";
  if (sort === "oldest") {
    query = query.order("created_at", { ascending: true });
  } else if (sort === "alphabetical") {
    query = query.order("title", { ascending: true });
  } else if (sort === "most_downloaded") {
    query = query
      .order("download_count", { ascending: false })
      .order("created_at", { ascending: false });
  } else {
    query = query.order("created_at", { ascending: false });
  }

  const limit = Math.min(Math.max(filters.limit ?? 60, 1), 200);
  const offset = Math.max(filters.offset ?? 0, 0);
  query = query.range(offset, offset + limit - 1);

  const { data, count, error } = await query;
  if (error || !data) {
    return { items: [], total: 0 };
  }

  const enriched = await enrichMaterials(data as Material[], ctx);

  if (filters.recentOnly && recentOrderedIds && recentOrderedIds.length > 0 && !filters.sort) {
    const rank = new Map(recentOrderedIds.map((id, idx) => [id, idx]));
    enriched.sort((a, b) => {
      const ra = rank.get(a.id) ?? 999999;
      const rb = rank.get(b.id) ?? 999999;
      if (ra !== rb) return ra - rb;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }

  return {
    items: enriched,
    total: count ?? enriched.length,
  };
}

export async function getMaterialDetail(
  materialId: string,
  ctx: UserContext | null,
  options: { trackView?: boolean } = {}
): Promise<{
  material: MaterialWithMeta;
  versions: MaterialVersion[];
  previewUrl: string | null;
} | null> {
  if (!isSupabaseConfigured()) return null;

  const serverClient = isServiceRoleConfigured() ? undefined : await createSupabaseServerClient();
  const db = getDbClientSyncOrThrow(serverClient);
  const clientKey = ctx?.clientKey || "shared-library";

  const { data: row, error } = await db
    .from("materials")
    .select("*")
    .eq("id", materialId)
    .maybeSingle();

  if (error || !row) return null;
  const material = row as Material;

  if (!canUserReadMaterial(material, ctx)) {
    return null;
  }

  if (options.trackView && !material.deleted_at) {
    await db.rpc("increment_material_view", { p_material_id: material.id } as never);
    material.view_count += 1;

    await db.from("recent_views").upsert(
      {
        user_id: ctx?.userId ?? null,
        client_key: clientKey,
        material_id: material.id,
        viewed_at: new Date().toISOString(),
      } as never,
      { onConflict: "client_key,material_id" }
    );

    if (isServiceRoleConfigured()) {
      await db.from("activity_logs").insert({
        user_id: ctx?.userId ?? null,
        material_id: material.id,
        action: "view",
        metadata: { file_type: material.file_type },
      } as never);
    }
  }

  const [enrichedList, versionsRes] = await Promise.all([
    enrichMaterials([material], ctx),
    db
      .from("material_versions")
      .select("*")
      .eq("material_id", material.id)
      .order("version_number", { ascending: false }),
  ]);

  let previewUrl: string | null = null;
  if (isServiceRoleConfigured()) {
    const admin = createSupabaseAdminClient();
    const { data: signed } = await admin.storage
      .from(STORAGE_BUCKETS.MATERIALS)
      .createSignedUrl(material.file_path, 3600);
    previewUrl = signed?.signedUrl ?? `/api/materials/${material.id}/file`;
  } else {
    previewUrl = `/api/materials/${material.id}/file`;
  }

  return {
    material: {
      ...enrichedList[0],
      preview_url: previewUrl,
    },
    versions: ((versionsRes.data || []) as MaterialVersion[]),
    previewUrl,
  };
}

export async function listCategoriesWithCounts(ctx: UserContext | null): Promise<Category[]> {
  if (!isSupabaseConfigured()) return [];
  const serverClient = isServiceRoleConfigured() ? undefined : await createSupabaseServerClient();
  const db = getDbClientSyncOrThrow(serverClient);

  const [catRes, matRes] = await Promise.all([
    db.from("categories").select("*").order("name", { ascending: true }),
    (() => {
      let q = db
        .from("materials")
        .select("category_id, visibility, uploaded_by")
        .is("deleted_at", null);
      if (!ctx || (ctx.profile && !ctx.profile.is_active)) {
        q = q.eq("visibility", "public");
      } else if (!ctx.isAdmin && !ctx.canViewPrivate) {
        q = ctx.userId
          ? q.or(`visibility.eq.public,uploaded_by.eq.${ctx.userId}`)
          : q.eq("visibility", "public");
      }
      return q;
    })(),
  ]);

  const counts = new Map<string, number>();
  for (const row of (matRes.data || []) as Array<{ category_id: string | null }>) {
    if (row.category_id) {
      counts.set(row.category_id, (counts.get(row.category_id) ?? 0) + 1);
    }
  }

  return ((catRes.data || []) as Category[]).map((c) => ({
    ...c,
    material_count: counts.get(c.id) ?? 0,
  }));
}

export async function verifyStoredFileObject(
  bucket: string,
  objectPath: string,
  expectedMime: AllowedMimeType,
  maxBytes: number
): Promise<{ valid: boolean; actualSize: number; reason?: string }> {
  const admin = createSupabaseAdminClient();

  const { data: signed, error: signErr } = await admin.storage
    .from(bucket)
    .createSignedUrl(objectPath, 120);

  if (signErr || !signed?.signedUrl) {
    return { valid: false, actualSize: 0, reason: "Uploaded object could not be located in storage." };
  }

  try {
    const res = await fetch(signed.signedUrl, {
      headers: { Range: "bytes=0-4095" },
      cache: "no-store",
    });

    if (!res.ok && res.status !== 206) {
      return { valid: false, actualSize: 0, reason: `Storage object check failed (${res.status}).` };
    }

    const contentRange = res.headers.get("content-range");
    let actualSize = 0;
    if (contentRange) {
      const totalPart = contentRange.split("/")[1];
      actualSize = Number(totalPart) || 0;
    }
    if (!actualSize) {
      actualSize = Number(res.headers.get("content-length")) || 0;
    }

    if (actualSize <= 0) {
      return { valid: false, actualSize: 0, reason: "Uploaded file is empty." };
    }
    if (actualSize > maxBytes) {
      return {
        valid: false,
        actualSize,
        reason: `File size (${actualSize} bytes) exceeds limit (${maxBytes} bytes).`,
      };
    }

    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!verifyMagicBytes(bytes, expectedMime)) {
      return {
        valid: false,
        actualSize,
        reason: `Binary file signature does not match declared MIME type (${expectedMime}).`,
      };
    }

    return { valid: true, actualSize };
  } catch (err) {
    return {
      valid: false,
      actualSize: 0,
      reason: err instanceof Error ? err.message : "Failed to verify stored file.",
    };
  }
}

export async function getTotalStorageUsedBytes(): Promise<number> {
  if (!isServiceRoleConfigured()) return 0;
  const admin = createSupabaseAdminClient();

  const [{ data: mats }, { data: vers }] = await Promise.all([
    admin.from("materials").select("file_size"),
    admin.from("material_versions").select("file_size"),
  ]);

  const matBytes = ((mats || []) as Array<{ file_size: number }>).reduce(
    (sum, r) => sum + (Number(r.file_size) || 0),
    0
  );
  const verBytes = ((vers || []) as Array<{ file_size: number }>).reduce(
    (sum, v) => sum + (Number(v.file_size) || 0),
    0
  );
  return verBytes > matBytes ? verBytes : matBytes;
}

export async function getAdminDashboardStats(ctx: UserContext): Promise<AdminDashboardStats> {
  const admin = createSupabaseAdminClient();
  const settings = await getSystemSettings();

  const [allMaterialsRes, categoriesRes, profilesRes, activityRes, storageUsed] = await Promise.all([
    admin.from("materials").select("*").order("created_at", { ascending: false }),
    admin.from("categories").select("*").order("name", { ascending: true }),
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin
      .from("activity_logs")
      .select("action, created_at")
      .gte("created_at", new Date(Date.now() - 14 * 86400_000).toISOString())
      .order("created_at", { ascending: true }),
    getTotalStorageUsedBytes(),
  ]);

  const allMaterials = (allMaterialsRes.data || []) as Material[];
  const activeMaterials = allMaterials.filter((m) => !m.deleted_at);
  const deletedMaterials = allMaterials.filter((m) => Boolean(m.deleted_at));
  const categories = (categoriesRes.data || []) as Category[];

  let totalPdfs = 0;
  let totalImages = 0;
  let totalDownloads = 0;
  let totalViews = 0;

  const catBuckets = new Map<
    string,
    { categoryId: string | null; name: string; color: string; count: number; bytes: number }
  >();
  for (const cat of categories) {
    catBuckets.set(cat.id, {
      categoryId: cat.id,
      name: cat.name,
      color: cat.color,
      count: 0,
      bytes: 0,
    });
  }
  const uncategorized = {
    categoryId: null,
    name: "Uncategorized",
    color: "#64748b",
    count: 0,
    bytes: 0,
  };

  for (const mat of activeMaterials) {
    if (mat.file_type === "pdf") totalPdfs += 1;
    else totalImages += 1;
    totalDownloads += Number(mat.download_count) || 0;
    totalViews += Number(mat.view_count) || 0;

    if (mat.category_id && catBuckets.has(mat.category_id)) {
      const bucket = catBuckets.get(mat.category_id)!;
      bucket.count += 1;
      bucket.bytes += Number(mat.file_size) || 0;
    } else {
      uncategorized.count += 1;
      uncategorized.bytes += Number(mat.file_size) || 0;
    }
  }

  const categoryDistribution = Array.from(catBuckets.values());
  if (uncategorized.count > 0) {
    categoryDistribution.push(uncategorized);
  }
  categoryDistribution.sort((a, b) => b.count - a.count);

  const dayMap = new Map<
    string,
    { date: string; uploads: number; downloads: number; views: number }
  >();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000);
    const key = d.toISOString().slice(0, 10);
    dayMap.set(key, { date: key, uploads: 0, downloads: 0, views: 0 });
  }

  for (const log of (activityRes.data || []) as Array<{ action: string; created_at: string }>) {
    const key = log.created_at.slice(0, 10);
    const bucket = dayMap.get(key);
    if (!bucket) continue;
    if (log.action === "upload") bucket.uploads += 1;
    else if (log.action === "download") bucket.downloads += 1;
    else if (log.action === "view") bucket.views += 1;
  }

  const recentUploads = await enrichMaterials(activeMaterials.slice(0, 8), ctx);

  return {
    totalMaterials: activeMaterials.length,
    totalPdfs,
    totalImages,
    totalDownloads,
    totalViews,
    storageUsedBytes: storageUsed,
    storageQuotaBytes: settings.storage_quota_bytes,
    maxFileSizeBytes: settings.max_file_size_bytes,
    recycleBinCount: deletedMaterials.length,
    totalUsers: profilesRes.count ?? 0,
    recentUploads,
    categoryDistribution,
    uploadActivity: Array.from(dayMap.values()),
  };
}
