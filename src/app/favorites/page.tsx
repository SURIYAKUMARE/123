import { getCurrentUserContext } from "@/lib/auth";
import { listCategoriesWithCounts, listMaterials } from "@/lib/materials-service";
import { MaterialCatalog } from "@/components/materials/material-catalog";

export const dynamic = "force-dynamic";

export default async function FavoritesPage() {
  const ctx = await getCurrentUserContext();
  const [materialsRes, categories] = await Promise.all([
    listMaterials({ favoritesOnly: true, sort: "newest", limit: 80 }, ctx),
    listCategoriesWithCounts(ctx),
  ]);

  return (
    <MaterialCatalog
      title="Favorites"
      description="Quick access to materials you bookmarked in PostgreSQL across sessions and devices."
      favoritesOnly
      initialMaterials={materialsRes.items}
      initialCategories={categories}
    />
  );
}
