import { getCurrentUserContext } from "@/lib/auth";
import { listCategoriesWithCounts, listMaterials } from "@/lib/materials-service";
import { MaterialCatalog } from "@/components/materials/material-catalog";

export const dynamic = "force-dynamic";

export default async function AllMaterialsPage({
  searchParams,
}: {
  searchParams: Promise<{ categoryId?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await getCurrentUserContext();
  const [materialsRes, categories] = await Promise.all([
    listMaterials({ categoryId: sp.categoryId, sort: "newest", limit: 80 }, ctx),
    listCategoriesWithCounts(ctx),
  ]);

  return (
    <MaterialCatalog
      title="All Materials"
      description="Browse, filter, preview, download, and share all authorized digital materials."
      initialCategoryId={sp.categoryId}
      initialMaterials={materialsRes.items}
      initialCategories={categories}
    />
  );
}
