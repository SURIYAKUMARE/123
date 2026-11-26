import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth";
import { listMaterials } from "@/lib/materials-service";
import type { MaterialFileType, MaterialVisibility, SortOption } from "@/types/database";

export async function GET(request: Request) {
  const ctx = await getCurrentUserContext();
  const { searchParams } = new URL(request.url);

  const q = searchParams.get("q") || undefined;
  const categoryId = searchParams.get("categoryId") || undefined;
  const fileTypeParam = searchParams.get("fileType");
  const fileType: "all" | MaterialFileType =
    fileTypeParam === "pdf" || fileTypeParam === "image" ? fileTypeParam : "all";
  const subject = searchParams.get("subject") || undefined;
  const visParam = searchParams.get("visibility");
  const visibility: "all" | MaterialVisibility =
    visParam === "public" || visParam === "private" ? visParam : "all";
  const dateFrom = searchParams.get("dateFrom") || undefined;
  const dateTo = searchParams.get("dateTo") || undefined;
  const sortParam = searchParams.get("sort");
  const sort: SortOption =
    sortParam === "oldest" ||
    sortParam === "alphabetical" ||
    sortParam === "most_downloaded" ||
    sortParam === "newest"
      ? sortParam
      : "newest";

  const favoritesOnly = searchParams.get("favoritesOnly") === "true";
  const recentOnly = searchParams.get("recentOnly") === "true";
  const deletedOnly = searchParams.get("deletedOnly") === "true";
  const limit = Number(searchParams.get("limit") || 60);
  const offset = Number(searchParams.get("offset") || 0);

  if (deletedOnly && !ctx?.isAdmin) {
    return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
  }

  const result = await listMaterials(
    {
      q,
      categoryId,
      fileType,
      subject,
      visibility,
      dateFrom,
      dateTo,
      sort,
      favoritesOnly,
      recentOnly,
      deletedOnly,
      limit: Number.isFinite(limit) ? limit : 60,
      offset: Number.isFinite(offset) ? offset : 0,
    },
    ctx
  );

  return NextResponse.json(result);
}
