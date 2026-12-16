import { Suspense } from "react";

import { AnimeDiscovery } from "#components/anime/anime-discovery/anime-discovery.tsx";
import { browseAnime } from "#lib/anime/catalog.ts";

async function Results({
  searchParams,
}: Pick<PageProps<"/anime">, "searchParams">) {
  const { q: query, page: requested } = await searchParams;
  const term = typeof query === "string" ? query.trim().slice(0, 120) : "";
  const page =
    typeof requested === "string" && /^[1-9]\d{0,3}$/u.test(requested)
      ? Number(requested)
      : 1;

  return (
    <AnimeDiscovery
      term={term}
      page={page}
      results={await browseAnime(term, page)}
    />
  );
}

export default function AnimePage({ searchParams }: PageProps<"/anime">) {
  return (
    <Suspense fallback={<p>Loading anime…</p>}>
      <Results searchParams={searchParams} />
    </Suspense>
  );
}
