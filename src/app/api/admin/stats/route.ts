import { NextResponse } from "next/server";
import { getCurrentUserContext, getSystemSettings } from "@/lib/auth";
import { getAdminDashboardStats } from "@/lib/materials-service";
import { isServiceRoleConfigured } from "@/lib/supabase/config";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  if (!isServiceRoleConfigured()) {
    const settings = await getSystemSettings();
    return NextResponse.json({
      configured: false,
      totalMaterials: 0,
      totalPdfs: 0,
      totalImages: 0,
      totalDownloads: 0,
      totalViews: 0,
      storageUsedBytes: 0,
      storageQuotaBytes: settings.storage_quota_bytes,
      maxFileSizeBytes: settings.max_file_size_bytes,
      recycleBinCount: 0,
      totalUsers: 0,
      recentUploads: [],
      categoryDistribution: [],
      uploadActivity: [],
    });
  }

  const stats = await getAdminDashboardStats(ctx);
  return NextResponse.json({ configured: true, ...stats });
}
