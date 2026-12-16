import { notFound } from "next/navigation";
import { Suspense } from "react";

import { fetchItemSeasons } from "#app/(protected)/details/media/[type]/[id]/_components/item-seasons/_data-access/fetch-item-seasons.ts";
import { ItemSeasons } from "#app/(protected)/details/media/[type]/[id]/_components/item-seasons/item-seasons.tsx";
import { fetchSeason } from "#app/(protected)/details/media/[type]/[id]/seasons/[seasonNumber]/_data-access/fetch-season.ts";
import {
  AnimeDetails,
  AnimeLinks,
} from "#components/anime/anime-discovery/anime-discovery.tsx";
import { fetchAnime, fetchMapping } from "#lib/anime/catalog.ts";
import { matchSeasons } from "#lib/anime/mapping.ts";

async function verifiedMapping(id: number, format: string | null) {
  const mapping = await fetchMapping(id, format);

  if (mapping?.type !== "show") {
    return mapping;
  }

  // Summary seasons omit episodes. Check a single season directly, but avoid
  // fetching dozens of season pages for long-running anime.
  const [first] = mapping.seasons;

  if (first && mapping.seasons.length === 1) {
    const data = await fetchSeason(mapping.id, first.number).catch(() => null);

    if (data?.season) {
      return {
        ...mapping,
        seasons: matchSeasons(mapping.seasons, [data.season]),
      };
    }
  }

  const seasons = await fetchItemSeasons(mapping.id).catch(() => null);

  return seasons
    ? {
        ...mapping,
        seasons: mapping.seasons.filter((mapped) =>
          seasons.some((season) => season.number === mapped.number),
        ),
      }
    : null;
}

interface MappingProps {
  mapping: ReturnType<typeof verifiedMapping>;
}

async function AnimeSeasons({ mapping }: MappingProps) {
  const item = await mapping;

  return item?.type === "show" ? <ItemSeasons id={item.id} /> : null;
}

async function AnimeControls({
  mapping,
  title,
}: MappingProps & { title: string }) {
  return <AnimeLinks mapping={await mapping} title={title} />;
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

  const mapping = verifiedMapping(item.id, item.format);

  return (
    <AnimeDetails
      item={item}
      seasons={
        <Suspense fallback={null}>
          <AnimeSeasons mapping={mapping} />
        </Suspense>
      }
    >
      <Suspense fallback={<p>Checking Riven for this title…</p>}>
        <AnimeControls mapping={mapping} title={item.title} />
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
