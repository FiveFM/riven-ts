import { cacheLife, io } from "next/cache";

import { TrendingDiscoveryPage } from "#app/(protected)/lists/trending/_components/trending-discovery-page/trending-discovery-page.tsx";
import { query } from "#lib/graphql/service-client.ts";

import { GET_FILTERED_TMDB_TRENDING_SHOWS } from "./_queries/get-tmdb-trending-shows.query";

import type { TmdbDiscoveryInput } from "#app/_types/__generated__/graphql.ts";

async function fetchCachedTrendingShowsPage(
  page: number,
  filters?: TmdbDiscoveryInput,
) {
  "use cache";

  cacheLife("hours");

  const { data } = await query({
    query: GET_FILTERED_TMDB_TRENDING_SHOWS,
    variables: { page, ...(filters && { filters }) },
  });

  return data?.tmdbTrendingShows ?? [];
}

async function fetchTrendingShowsPage(
  page: number,
  filters?: TmdbDiscoveryInput,
) {
  "use server";

  const items = await fetchCachedTrendingShowsPage(page, filters);

  return new Map(items.map((item) => [item.id, item]));
}

/** Infinite-scrolling list of trending shows. */
export default async function TrendingShowsPage() {
  await io();

  const initialData = await fetchTrendingShowsPage(1);

  return (
    <TrendingDiscoveryPage
      emptyMessage="No shows found"
      mediaType="show"
      title="Trending Shows"
      initialData={initialData}
      fetchPage={fetchTrendingShowsPage}
    />
  );
}
