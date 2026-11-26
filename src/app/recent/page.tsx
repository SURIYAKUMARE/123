import { getCurrentUserContext } from "@/lib/auth";
import { listCategoriesWithCounts, listMaterials } from "@/lib/materials-service";
import { MaterialCatalog } from "@/components/materials/material-catalog";

export const dynamic = "force-dynamic";

export default async function RecentUploadsPage() {
  const ctx = await getCurrentUserContext();
  const [recentUploadsRes, recentlyViewedRes, categories] = await Promise.all([
    listMaterials({ sort: "newest", limit: 40 }, ctx),
    ctx ? listMaterials({ recentOnly: true, limit: 8 }, ctx) : Promise.resolve({ items: [], total: 0 }),
    listCategoriesWithCounts(ctx),
  ]);

  return (
    <div className="space-y-8">
      {ctx && recentlyViewedRes.items.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Recently Viewed by You
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {recentlyViewedRes.items.slice(0, 4).map((mat) => (
              <a
                key={mat.id}
                href={`/materials/${mat.id}`}
                className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 transition hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="h-14 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                  {mat.thumbnail_url && (
                    <img
                      src={mat.thumbnail_url}
                      alt={mat.title}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {mat.title}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {mat.category?.name || "Uncategorized"}
                  </p>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      <MaterialCatalog
        title="Recent Uploads"
        description="Most recently uploaded materials sorted chronologically from newest to oldest."
        initialMaterials={recentUploadsRes.items}
        initialCategories={categories}
      />
    </div>
  );
}
