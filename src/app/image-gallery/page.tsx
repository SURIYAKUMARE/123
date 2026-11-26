import { getCurrentUserContext } from "@/lib/auth";
import { listCategoriesWithCounts, listMaterials } from "@/lib/materials-service";
import { MaterialCatalog } from "@/components/materials/material-catalog";

export const dynamic = "force-dynamic";

export default async function ImageGalleryPage() {
  const ctx = await getCurrentUserContext();
  const [materialsRes, categories] = await Promise.all([
    listMaterials({ fileType: "image", sort: "newest", limit: 80 }, ctx),
    listCategoriesWithCounts(ctx),
  ]);

  return (
    <MaterialCatalog
      title="Image Gallery"
      description="Visual gallery of diagrams, study charts, and high-resolution JPG, PNG, and WEBP assets."
      lockedFileType="image"
      defaultViewMode="gallery"
      initialMaterials={materialsRes.items}
      initialCategories={categories}
    />
  );
}
