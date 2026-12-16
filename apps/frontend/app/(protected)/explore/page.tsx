import { cacheLife } from "next/cache";
import Link from "next/link";

import { query } from "#lib/graphql/service-client.ts";

import { InfiniteItemGrid } from "../_components/infinite-item-grid/infinite-item-grid";
import { GET_SEARCH_RESULTS } from "./_queries/get-search-results.query";

async function fetchCachedSearchResults(searchQuery: string, page: number) {
  "use cache";

  const { data } = await query({
    query: GET_SEARCH_RESULTS,
    variables: {
      query: searchQuery,
      page,
    },
  });

  if (!data) {
    throw new Error("Failed to load search results");
  }

  if (data.search.errors.length > 0) {
    cacheLife("seconds");
  } else {
    cacheLife("minutes");
  }

  return data.search;
}

async function fetchSearchResults(searchQuery: string, page: number) {
  const search = await fetchCachedSearchResults(searchQuery, page);

  // Item IDs are only unique within a plugin and media type
  const items = new Map(
    search.results.map(({ plugin, item }) => [
      `${plugin}:${item.type}:${item.id}`,
      item,
    ]),
  );

  return { items, errors: search.errors };
}

async function fetchSearchResultsPage(searchQuery: string, page: number) {
  "use server";

  const { items } = await fetchSearchResults(searchQuery, page);

  return items;
}

/**
 * Explore route showing paged search results for the `query` search param,
 * noting any sources that failed to search.
 */
export default async function ExplorePage({
  searchParams,
}: PageProps<"/explore">) {
  const { query: searchQuery } = await searchParams;

  if (!searchQuery) {
    return (
      <>
        <p className="col-span-full text-muted-foreground">
          Enter a search term to find movies and shows.
        </p>
        <Link className="col-span-full w-fit underline" href="/anime">
          Browse anime
        </Link>
      </>
    );
  }

  if (typeof searchQuery !== "string") {
    throw new TypeError("Invalid search query");
  }

  const { items, errors } = await fetchSearchResults(searchQuery, 1);

  return (
    <>
      <Link
        prefetch={false}
        className="col-span-full w-fit text-sm underline underline-offset-4"
        href={`/anime?q=${encodeURIComponent(searchQuery)}`}
      >
        Search AniList
      </Link>
      {errors.length > 0 && (
        <p className="col-span-full text-sm text-muted-foreground">
          Some sources could not be searched:{" "}
          {errors
            .map(({ plugin, message }) => `${plugin} (${message})`)
            .join(", ")}
        </p>
      )}
      <InfiniteItemGrid
        key={searchQuery}
        fetchPage={fetchSearchResultsPage.bind(null, searchQuery)}
        initialData={items}
        noItemsFoundMessage={`No items found matching "${searchQuery}"`}
      />
    </>
  );
}
