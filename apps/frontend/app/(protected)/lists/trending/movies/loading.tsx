import { Skeleton } from "#components/_ui/skeleton.tsx";
import { ItemGrid } from "#components/item-grid/item-grid.tsx";
import { PortraitCardSkeleton } from "#components/portrait-card/portrait-card-skeleton.tsx";

export default function TrendingMoviesLoading() {
  return (
    <div
      className="
        mx-auto flex w-full max-w-600 flex-col gap-6 px-6 py-8
        md:px-12
        lg:px-16
      "
    >
      <Skeleton className="h-10 w-56" />
      <ItemGrid>
        {Array.from({ length: 12 }, (_, index) => (
          <div key={index} className="aspect-2/3 w-full">
            <PortraitCardSkeleton />
          </div>
        ))}
      </ItemGrid>
    </div>
  );
}
