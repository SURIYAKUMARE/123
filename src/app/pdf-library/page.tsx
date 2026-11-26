import { getCurrentUserContext } from "@/lib/auth";
import { listCategoriesWithCounts, listMaterials } from "@/lib/materials-service";
import { MaterialCatalog } from "@/components/materials/material-catalog";

export const dynamic = "force-dynamic";

export default async function PdfLibraryPage() {
  const ctx = await getCurrentUserContext();
  const [materialsRes, categories] = await Promise.all([
    listMaterials({ fileType: "pdf", sort: "newest", limit: 80 }, ctx),
    listCategoriesWithCounts(ctx),
  ]);

  return (
    <MaterialCatalog
      title="PDF Library"
      description="All uploaded PDF manuals, notes, and documents with auto-generated first-page cover thumbnails."
      lockedFileType="pdf"
      initialMaterials={materialsRes.items}
      initialCategories={categories}
    />
  );
}
