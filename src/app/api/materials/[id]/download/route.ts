import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { canUserReadMaterial } from "@/lib/materials-service";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import type { Material } from "@/types/database";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const clientIp = getClientIdentifier(request.headers);
  const rate = checkRateLimit(`download:${clientIp}`, 120, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Download rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const { id } = await context.params;
  const ctx = await getCurrentUserContext();

  if (ctx && !ctx.canDownload) {
    return NextResponse.json(
      { error: "Download permission has been disabled for your account." },
      { status: 403 }
    );
  }
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Server storage not configured." }, { status: 500 });
  }

  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from("materials")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!row) {
    return NextResponse.json({ error: "Material not found" }, { status: 404 });
  }

  const material = row as Material;
  if (!canUserReadMaterial(material, ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const versionParam = searchParams.get("version");
  let targetPath = material.file_path;
  let targetFileName = material.file_name;

  if (versionParam) {
    const versionNum = Number(versionParam);
    if (Number.isInteger(versionNum) && versionNum >= 1) {
      const { data: versionRow } = await admin
        .from("material_versions")
        .select("file_path, file_name")
        .eq("material_id", id)
        .eq("version_number", versionNum)
        .maybeSingle();
      if (versionRow) {
        targetPath = (versionRow as { file_path: string; file_name: string }).file_path;
        targetFileName = (versionRow as { file_path: string; file_name: string }).file_name;
      }
    }
  }

  const { data: signed, error: signErr } = await admin.storage
    .from(STORAGE_BUCKETS.MATERIALS)
    .createSignedUrl(targetPath, 60, { download: targetFileName });

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json(
      { error: signErr?.message || "Could not generate download link." },
      { status: 500 }
    );
  }

  await Promise.all([
    admin.rpc("increment_material_download", { p_material_id: id } as never),
    admin.from("activity_logs").insert({
      user_id: ctx?.userId ?? null,
      material_id: id,
      action: "download",
      metadata: { file_name: targetFileName },
    } as never),
  ]);

  if (searchParams.get("redirect") === "1") {
    return NextResponse.redirect(signed.signedUrl);
  }

  return NextResponse.json({
    url: signed.signedUrl,
    fileName: targetFileName,
    downloadCount: material.download_count + 1,
  });
}
