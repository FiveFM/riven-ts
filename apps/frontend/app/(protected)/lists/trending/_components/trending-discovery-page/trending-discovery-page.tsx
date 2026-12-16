"use client";

import { useRef, useState } from "react";

import { InfiniteItemGrid } from "#app/(protected)/_components/infinite-item-grid/infinite-item-grid.tsx";
import { TrendingListFilters } from "#app/(protected)/lists/trending/_components/trending-list-filters/trending-list-filters.tsx";
import { Button } from "#components/_ui/button.tsx";
import { ItemGrid } from "#components/item-grid/item-grid.tsx";

import type { TrendingListFiltersFormValues } from "#app/(protected)/lists/trending/_components/trending-list-filters/trending-list-filters.form-schema.ts";
import type { TmdbDiscoveryInput } from "#app/_types/__generated__/graphql.ts";
import type { ListItem } from "#components/list-item/list-item.tsx";
import type { SortOptionValue } from "../trending-list-filters/constants.ts";
import type { MediaItemType } from "@repo/util-plugin-sdk/dto/enums/media-item-type.enum";
import type { ComponentProps } from "react";

type DiscoveryFilters = TmdbDiscoveryInput & { sortBy: SortOptionValue };

function selected(options: Record<string, boolean>) {
  return Object.keys(options).filter((key) => options[key]);
}

export interface TrendingDiscoveryPageProps<
  T extends ComponentProps<typeof ListItem>["mediaItem"],
> {
  initialData: Map<string, T>;
  fetchPage: (
    page: number,
    filters?: TmdbDiscoveryInput,
  ) => Promise<Map<string, T>>;
  emptyMessage: string;
  mediaType: Extract<MediaItemType, "movie" | "show">;
  title: string;
}

export function TrendingDiscoveryPage<
  T extends ComponentProps<typeof ListItem>["mediaItem"],
>({
  initialData,
  fetchPage,
  emptyMessage,
  mediaType,
  title,
}: TrendingDiscoveryPageProps<T>) {
  const [filters, setFilters] = useState<DiscoveryFilters>();
  const [results, setResults] = useState<Map<string, T> | "loading" | "error">(
    initialData,
  );
  const requestId = useRef(0);

  async function discover(options: DiscoveryFilters) {
    const id = (requestId.current += 1);

    setFilters(options);
    setResults("loading");

    try {
      const items = await fetchPage(1, options);

      if (id === requestId.current) {
        setResults(items);
      }
    } catch {
      if (id === requestId.current) {
        setResults("error");
      }
    }
  }

  function apply({
    genres,
    contentRatings,
    ...fields
  }: TrendingListFiltersFormValues) {
    void discover({
      ...fields,
      genres: selected(genres).map(Number),
      contentRatings: selected(contentRatings),
      sortBy: filters?.sortBy ?? "popularity.desc",
    });
  }

  const discoveryTitle =
    mediaType === "movie" ? "Discover Movies" : "Discover Shows";

  return (
    <div
      className="
        relative z-10 mx-auto flex w-full max-w-600 flex-col gap-6 px-6 pt-6
        pb-24
        md:px-12 md:pt-16 md:pb-12
        lg:px-16
      "
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1
            className="
              text-3xl font-black tracking-tight text-foreground drop-shadow-md
              sm:text-4xl
              lg:text-5xl
            "
          >
            {filters ? discoveryTitle : title}
          </h1>
          <TrendingListFilters
            hasActiveFilters={Boolean(filters)}
            sortBy={filters?.sortBy}
            mediaType={mediaType}
            onApply={apply}
            onClear={() => {
              requestId.current += 1;

              setFilters(undefined);
              setResults(initialData);
            }}
            onSortChange={(value) => {
              void discover({ ...filters, sortBy: value });
            }}
          />
        </div>
      </div>
      {results === "loading" && <output>Loading results…</output>}
      {results === "error" && filters && (
        <div role="alert">
          Unable to load results.{" "}
          <Button
            type="button"
            onClick={() => {
              void discover(filters);
            }}
          >
            Retry
          </Button>
        </div>
      )}
      {typeof results !== "string" && (
        <>
          <h2 className="sr-only">Results</h2>
          <ItemGrid>
            <InfiniteItemGrid
              key={JSON.stringify(filters)}
              initialData={results}
              fetchPage={(page) => fetchPage(page, filters)}
              noItemsFoundMessage={emptyMessage}
            />
          </ItemGrid>
        </>
      )}
    </div>
  );
}
