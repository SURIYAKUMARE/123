import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth";
import { listCategoriesWithCounts } from "@/lib/materials-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { categorySchema, slugify } from "@/lib/validation";

export async function GET() {
  const ctx = await getCurrentUserContext();
  const categories = await listCategoriesWithCounts(ctx);
  return NextResponse.json({ categories });
}

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!ctx.isAdmin) {
    return NextResponse.json({ error: "Forbidden: Only admins can create categories." }, { status: 403 });
  }
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Server configuration incomplete." }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = categorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const slug = slugify(parsed.data.name);
  if (!slug) {
    return NextResponse.json({ error: "Category name must contain alphanumeric characters." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("categories")
    .insert({
      name: parsed.data.name,
      slug,
      description: parsed.data.description,
      color: parsed.data.color,
    } as never)
    .select("*")
    .single();

  if (error) {
    const isConflict = error.code === "23505";
    return NextResponse.json(
      { error: isConflict ? "A category with this name already exists." : error.message },
      { status: isConflict ? 409 : 500 }
    );
  }

  return NextResponse.json({ category: { ...(data as object), material_count: 0 } }, { status: 201 });
}
