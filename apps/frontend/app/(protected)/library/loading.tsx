import { Skeleton } from "#components/_ui/skeleton.tsx";
import { ItemGrid } from "#components/item-grid/item-grid.tsx";
import { PageShell } from "#components/page-shell/page-shell.tsx";
import { PortraitCardSkeleton } from "#components/portrait-card/portrait-card-skeleton.tsx";

export default function LibraryLoading() {
  return (
    <PageShell className="relative z-10 flex min-h-screen flex-col bg-transparent">
      <div className="relative z-10 mx-auto flex w-full max-w-600 flex-col gap-8">
        <div
          className="
            flex flex-col justify-between gap-6
            md:flex-row md:items-end
          "
        >
          <div className="space-y-3">
            <Skeleton
              className="
                h-12 w-48
                md:h-16 md:w-64
              "
            />
            <Skeleton className="h-4 w-36" />
          </div>
          <div className="flex flex-wrap gap-3">
            <Skeleton className="h-10 w-52 rounded-md" />
            <Skeleton className="h-10 w-28 rounded-md" />
            <Skeleton className="h-10 w-28 rounded-md" />
          </div>
        </div>
        <ItemGrid>
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index} className="aspect-2/3 w-full">
              <PortraitCardSkeleton />
            </div>
          ))}
        </ItemGrid>
      </div>
    </PageShell>
  );
}
