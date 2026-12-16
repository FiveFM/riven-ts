import { cn } from "cn";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";

import { fly } from "#components/_animations/fly.ts";
import { Button } from "#components/_ui/button.tsx";
import { AnimeCarousel } from "#components/anime/anime-discovery/anime-discovery.tsx";
import { SectionHeading } from "#components/media/section-heading/section-heading.tsx";
import { browseAnime } from "#lib/anime/catalog.ts";

import { RecentlyAdded } from "./_components/recently-added/recently-added.tsx";
import { TMDBNowPlaying } from "./_components/tmdb-now-playing/tmdb-now-playing.tsx";
import { TMDBTrendingMovies } from "./_components/tmdb-trending-movies/tmdb-trending-movies.tsx";
import { TMDBTrendingShows } from "./_components/tmdb-trending-shows/tmdb-trending-shows.tsx";

async function TrendingAnime() {
  await io();

  const results = await browseAnime("", 1);

  if (!results?.media.length) {
    return null;
  }

  return (
    <section
      className={cn(
        `
          flex flex-col gap-4 [contain-intrinsic-size:auto_320px]
          [content-visibility:auto]
        `,
        fly,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading title="Trending Anime" />
        <Button
          asChild
          variant="ghost"
          className="
            h-9 rounded-xl border border-white/10 bg-black/20 text-xs font-bold
            text-muted-foreground shadow-inner backdrop-blur-md
            hover:bg-black/40 hover:text-foreground
            sm:w-24
          "
        >
          <Link href="/anime">View All</Link>
        </Button>
      </div>
      <AnimeCarousel items={results.media} />
    </section>
  );
}

/**
 * Home route with the now-playing hero, recently added items and trending
 * movie/show carousels.
 */
export default function HomePage() {
  return (
    <div
      className="
        relative z-10 flex w-full flex-col gap-10 pb-24
        md:gap-12
      "
    >
      <div
        className={cn(
          `
            w-full px-4 fill-mode-backwards
            md:px-8
          `,
          fly,
        )}
      >
        <TMDBNowPlaying heightClass="h-[50vh] min-h-[500px] max-h-[800px]" />
      </div>
      <div
        className="
          mx-auto flex w-full max-w-600 flex-col gap-12 px-6
          md:px-12
          lg:px-16
        "
      >
        <RecentlyAdded />
        <div
          className={cn(
            `
              flex flex-col gap-4 [contain-intrinsic-size:auto_320px]
              [content-visibility:auto]
            `,
            fly,
          )}
        >
          <TMDBTrendingMovies />
        </div>
        <div
          className={cn(
            `
              flex flex-col gap-4 [contain-intrinsic-size:auto_320px]
              [content-visibility:auto]
            `,
            fly,
          )}
        >
          <TMDBTrendingShows />
        </div>
        <Suspense fallback={null}>
          <TrendingAnime />
        </Suspense>
      </div>
    </div>
  );
}
