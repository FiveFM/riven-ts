import { notFound } from "next/navigation";
import { Suspense } from "react";

import { fetchItemSeasons } from "#app/(protected)/details/media/[type]/[id]/_components/item-seasons/_data-access/fetch-item-seasons.ts";
import { fetchSeason } from "#app/(protected)/details/media/[type]/[id]/seasons/[seasonNumber]/_data-access/fetch-season.ts";
import {
  AnimeDetails,
  AnimeLinks,
} from "#components/anime/anime-discovery/anime-discovery.tsx";
import { fetchAnime, fetchMapping } from "#lib/anime/catalog.ts";
import { matchSeasons } from "#lib/anime/mapping.ts";

async function Mapping({
  id,
  format,
  title,
}: {
  id: number;
  format: string | null;
  title: string;
}) {
  const mapping = await fetchMapping(id, format);

  if (mapping?.type !== "show") {
    return <AnimeLinks title={title} mapping={mapping} />;
  }

  // Summary seasons omit episodes. Check a single season directly, but avoid
  // fetching dozens of season pages for long-running anime.
  const [first] = mapping.seasons;

  if (first && mapping.seasons.length === 1) {
    const data = await fetchSeason(mapping.id, first.number).catch(() => null);

    if (data?.season) {
      return (
        <AnimeLinks
          title={title}
          mapping={{
            ...mapping,
            seasons: matchSeasons(mapping.seasons, [data.season]),
          }}
        />
      );
    }
  }

  const seasons = await fetchItemSeasons(mapping.id).catch(() => null);

  return (
    <AnimeLinks
      title={title}
      mapping={
        seasons
          ? {
              ...mapping,
              seasons: mapping.seasons.filter((mapped) =>
                seasons.some((season) => season.number === mapped.number),
              ),
            }
          : null
      }
    />
  );
}

async function Details({ params }: Pick<PageProps<"/anime/[id]">, "params">) {
  const { id } = await params;

  if (!/^[1-9]\d{0,8}$/u.test(id)) {
    notFound();
  }

  const item = await fetchAnime(Number(id));

  if (!item) {
    return <p>AniList could not load this title. Please try again shortly.</p>;
  }

  return (
    <AnimeDetails item={item}>
      <Suspense fallback={<p>Checking Riven for this title…</p>}>
        <Mapping id={item.id} format={item.format} title={item.title} />
      </Suspense>
    </AnimeDetails>
  );
}

export default function AnimePage({ params }: PageProps<"/anime/[id]">) {
  return (
    <Suspense fallback={<p>Loading anime…</p>}>
      <Details params={params} />
    </Suspense>
  );
}
