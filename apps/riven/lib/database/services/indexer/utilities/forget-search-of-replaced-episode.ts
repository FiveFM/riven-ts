import { Episode } from "@repo/util-plugin-sdk/dto/entities";

import type { EntityManager } from "@mikro-orm/core";

type EpisodeDetails = Pick<Episode, "title" | "releaseDate">;

/**
 * Determines whether the searches for an episode were meant for another one.
 *
 * TVDB occasionally moves an episode, after which its number can be given to a different episode.
 * As a new title or a corrected air date is common, only a change of both points to another episode.
 * An episode can't have been searched for before its release either.
 */
function isReplaced(
  previous: EpisodeDetails,
  current: EpisodeDetails,
  searchStartedAt: Date,
) {
  const isDifferentEpisode =
    previous.title !== current.title &&
    previous.releaseDate?.getTime() !== current.releaseDate?.getTime();

  const isReleasedAfterSearch =
    current.releaseDate !== null && current.releaseDate > searchStartedAt;

  return isDifferentEpisode || isReleasedAfterSearch;
}

/**
 * Starts over for an episode that turns out to be a different one than Riven searched for before.
 *
 * It would otherwise inherit the search schedule of the previous episode, which may already be over.
 * Episodes with a file are left alone.
 */
export async function forgetSearchOfReplacedEpisode(
  em: EntityManager,
  previous: EpisodeDetails & { searchStartedAt: Date | null },
  episode: Episode,
) {
  const { searchStartedAt } = previous;

  if (!searchStartedAt || !isReplaced(previous, episode, searchStartedAt)) {
    return;
  }

  await em.nativeUpdate(
    Episode,
    { id: episode.id, state: { $in: ["indexed", "scraped", "failed"] } },
    {
      searchStartedAt: null,
      scrapedAt: null,
      failedScrapeAttempts: 0,
      state: episode.isReleased ? "indexed" : "unreleased",
    },
  );
}
