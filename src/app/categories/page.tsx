import { getCurrentUserContext } from "@/lib/auth";
import { listCategoriesWithCounts } from "@/lib/materials-service";
import { CategoriesClient } from "@/components/categories/categories-client";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const ctx = await getCurrentUserContext();
  const categories = await listCategoriesWithCounts(ctx);
  return <CategoriesClient initialCategories={categories} />;
}
