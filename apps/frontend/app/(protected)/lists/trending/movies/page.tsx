import { cacheLife, io } from "next/cache";

import { TrendingDiscoveryPage } from "#app/(protected)/lists/trending/_components/trending-discovery-page/trending-discovery-page.tsx";
import { query } from "#lib/graphql/service-client.ts";

import { GET_FILTERED_TMDB_TRENDING_MOVIES } from "./_queries/get-tmdb-trending-movies.query";

import type { TmdbDiscoveryInput } from "#app/_types/__generated__/graphql.ts";

async function fetchCachedTrendingMoviesPage(
  page: number,
  filters?: TmdbDiscoveryInput,
) {
  "use cache";

  cacheLife("hours");

  const { data } = await query({
    query: GET_FILTERED_TMDB_TRENDING_MOVIES,
    variables: { page, ...(filters && { filters }) },
  });

  return data?.tmdbTrendingMovies ?? [];
}

async function fetchTrendingMoviesPage(
  page: number,
  filters?: TmdbDiscoveryInput,
) {
  "use server";

  const items = await fetchCachedTrendingMoviesPage(page, filters);

  return new Map(items.map((item) => [item.id, item]));
}

/** Infinite-scrolling list of trending movies. */
export default async function TrendingMoviesPage() {
  await io();

  const trendingMoviesPage = await fetchTrendingMoviesPage(1);

  return (
    <TrendingDiscoveryPage
      emptyMessage="No movies found"
      mediaType="movie"
      title="Trending Movies"
      initialData={trendingMoviesPage}
      fetchPage={fetchTrendingMoviesPage}
    />
  );
}
