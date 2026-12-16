import Link from "next/link";
import { Suspense } from "react";

import { ItemActionToolbar } from "#app/(protected)/details/media/[type]/[id]/_components/item-action-toolbar/item-action-toolbar.tsx";
import { ItemMediaStateBadge } from "#app/(protected)/details/media/[type]/[id]/_components/item-media-state-badge.tsx";
import { SeasonStateBadge } from "#app/(protected)/details/media/[type]/[id]/seasons/[seasonNumber]/_components/season-state-badge.tsx";
import { Button } from "#components/_ui/button.tsx";
import { Input } from "#components/_ui/input.tsx";
import { ErrorFallback } from "#components/error-fallback/error-fallback.tsx";
import { ItemGrid } from "#components/item-grid/item-grid.tsx";
import { PosterCarousel } from "#components/list-carousel/list-carousel.tsx";
import { SectionHeading } from "#components/media/section-heading/section-heading.tsx";
import { PortraitCard } from "#components/portrait-card/portrait-card.tsx";
import { episodeRanges } from "#lib/anime/mapping.ts";

import type { AnimeCard, fetchAnime } from "#lib/anime/catalog.ts";
import type { AnimeMapping } from "#lib/anime/mapping.ts";

function AnimePoster({ item }: { item: AnimeCard }) {
  return (
    <Link
      href={`/anime/${item.id.toString()}`}
      prefetch={false}
      className="
        group block rounded-xl
        focus-visible:ring-2 focus-visible:ring-primary
      "
    >
      <PortraitCard
        image={item.image}
        title={item.title}
        subtitle={[item.format?.replaceAll("_", " "), item.year]
          .filter(Boolean)
          .join(" • ")}
      />
    </Link>
  );
}

export function AnimeCarousel({ items }: { items: AnimeCard[] }) {
  return (
    <PosterCarousel ignoreAnimation>
      {items.map((item) => (
        <AnimePoster key={item.id} item={item} />
      ))}
    </PosterCarousel>
  );
}

export interface AnimeDiscoveryProps {
  term: string;
  page: number;
  results: { media: AnimeCard[]; pageInfo: { hasNextPage: boolean } } | null;
}

/** Browse trending anime or explicitly submit a title to AniList. */
export function AnimeDiscovery({ term, page, results }: AnimeDiscoveryProps) {
  const pageHref = (number: number) =>
    `/anime?q=${encodeURIComponent(term)}&page=${number.toString()}` as const;

  return (
    <div className="flex flex-col gap-6 pb-24">
      <h1 className="text-2xl font-bold">
        {term ? "Anime search" : "Trending Anime"}
      </h1>
      <search aria-label="Anime">
        <form
          action="/anime"

          className="flex max-w-xl gap-2"
        >
          <Input
            key={term}
            type="search"
            name="q"
            defaultValue={term}
            maxLength={120}
            className="h-10"
            aria-label="Anime title"
            placeholder="English, romaji or Japanese title"
          />
          <Button type="submit" className="h-10">
            Search AniList
          </Button>
        </form>
      </search>
      {term && (
        <Link
          className="
            w-fit text-sm
            hover:underline
          "
          href="/anime"
        >
          All trending anime
        </Link>
      )}
      {!results && (
        <output>
          AniList is temporarily unavailable. Please try again shortly.
        </output>
      )}
      {results?.media.length === 0 && <p>No anime found. Try another title.</p>}
      {results && (
        <>
          {" "}
          <h2 className="sr-only">Anime results</h2>
          <ItemGrid>
            {results.media.map((item) => (
              <AnimePoster key={item.id} item={item} />
            ))}
          </ItemGrid>
        </>
      )}
      <nav aria-label="Anime pages" className="flex flex-wrap gap-3">
        {page > 1 && (
          <Button asChild variant="outline">
            <Link prefetch={false} href={pageHref(page - 1)}>
              Previous
            </Link>
          </Button>
        )}
        {results?.pageInfo.hasNextPage && (
          <Button asChild variant="outline">
            <Link prefetch={false} href={pageHref(page + 1)}>
              Next
            </Link>
          </Button>
        )}
      </nav>
    </div>
  );
}

export function AnimeLinks({
  mapping,
  title,
}: {
  mapping: AnimeMapping;
  title: string;
}) {
  if (!mapping) {
    return (
      <div className="space-y-3">
        <p>No confirmed Riven match is available. Try searching by title.</p>
        <Button asChild>
          <Link
            prefetch={false}
            href={`/explore?query=${encodeURIComponent(title)}`}
          >
            Search Riven
          </Link>
        </Button>
      </div>
    );
  }

  const season =
    mapping.type === "show" && mapping.seasons.length === 1
      ? mapping.seasons[0]
      : undefined;

  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <ErrorFallback message="Unable to load request status.">
          <Suspense fallback={null}>
            {season ? (
              <SeasonStateBadge
                showId={mapping.id}
                seasonNumber={season.number}
                large
              />
            ) : (
              <ItemMediaStateBadge
                externalId={mapping.id}
                mediaType={mapping.type}
              />
            )}
          </Suspense>
        </ErrorFallback>
        <ErrorFallback message="Unable to load request options.">
          <Suspense fallback={<span>Checking request options…</span>}>
            <ItemActionToolbar
              externalId={mapping.id}
              mediaType={mapping.type}
              title={title}
              requestsOnly
            />
          </Suspense>
        </ErrorFallback>
        <Link
          prefetch={false}
          className="
            inline-flex min-h-10 items-center text-sm underline
            underline-offset-4
          "
          href={`/details/media/${mapping.type}/${mapping.id}`}
        >
          {mapping.type === "show" ? "Series details" : "Movie details"}
        </Link>
      </div>
      {mapping.type === "show" && (
        <>
          {mapping.seasons.length === 0 ? (
            <p>
              Season mapping is unavailable. Choose seasons by their Riven
              numbers.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Riven requests the full season, even when AniList splits it into
              parts.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {mapping.seasons.map(({ number, episodes }) => (
              <Button
                key={number}
                asChild
                variant="outline"
                className="h-auto min-h-10 whitespace-normal"
              >
                <Link
                  prefetch={false}
                  href={`/details/media/show/${mapping.id}/seasons/${number.toString()}`}
                >
                  {number === 0 ? "Specials" : `Season ${number.toString()}`}
                  {episodes.length > 0 &&
                    ` · Episode${episodes.length === 1 ? "" : "s"} ${episodeRanges(episodes)}`}
                </Link>
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function AnimeDetails({
  item,
  seasons,
  children,
}: {
  item: NonNullable<Awaited<ReturnType<typeof fetchAnime>>>;
  children: React.ReactNode;
  seasons?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-8 pb-24">
      <Link
        href="/anime"
        className="
          w-fit text-sm
          hover:underline
        "
      >
        Browse anime
      </Link>
      <div
        className="
          flex flex-col gap-6
          sm:flex-row
        "
      >
        <PortraitCard
          image={item.image}
          title={item.title}
          showContent={false}
          className="
            w-36 shrink-0 self-start
            md:w-52
          "
        />
        <div className="min-w-0 space-y-4 wrap-anywhere">
          <h1 className="text-2xl font-bold">{item.title}</h1>
          <p>
            {[
              item.format?.replaceAll("_", " "),
              item.year,
              item.episodes &&
                `${item.episodes.toString()} episode${item.episodes === 1 ? "" : "s"}`,
            ]
              .filter(Boolean)
              .join(" • ")}
          </p>
          {children}
          {item.aliases.length > 0 && (
            <section>
              <SectionHeading title="Alternative titles" />
              <ul className="space-y-2 text-sm">
                {item.aliases.map((alias) => (
                  <li key={alias}>
                    <Link
                      prefetch={false}
                      href={`/explore?query=${encodeURIComponent(alias)}`}
                      className="underline underline-offset-4"
                      aria-label={`Search Riven for ${alias}`}
                    >
                      {alias}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <a
            className="
              inline-block text-sm
              hover:underline
            "
            href={`https://anilist.co/anime/${item.id.toString()}`}
            rel="noreferrer"
          >
            View on AniList ↗
          </a>
        </div>
      </div>
      {seasons}
      {item.related.length > 0 && (
        <section className="mx-6">
          <SectionHeading title="Prequels & sequels" />
          <AnimeCarousel items={item.related} />
        </section>
      )}
    </div>
  );
}
