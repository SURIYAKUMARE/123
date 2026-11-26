import { NextResponse } from "next/server";
import { getCurrentUserContext, getSystemSettings } from "@/lib/auth";
import { getTotalStorageUsedBytes } from "@/lib/materials-service";

export async function GET() {
  const [ctx, settings] = await Promise.all([getCurrentUserContext(), getSystemSettings()]);
  const storageUsedBytes = await getTotalStorageUsedBytes();

  return NextResponse.json({
    user: {
      id: ctx.userId ?? "open-workspace",
      email: ctx.email,
      profile: ctx.profile,
      isOpenAccess: ctx.isOpenAccess,
      isAdmin: ctx.isAdmin,
      canUpload: ctx.canUpload,
      canViewPrivate: ctx.canViewPrivate,
      canDownload: ctx.canDownload,
    },
    settings,
    storageUsedBytes,
  });
}
