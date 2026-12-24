import { Episode, Season, Show } from "@repo/util-plugin-sdk/dto/entities";

import type { EntityManager } from "@mikro-orm/core";

/**
 * Reopens the failed seasons of a show, and the show itself, if they have gained something to search for.
 *
 * Riven doesn't process anything that belongs to a failed show, so a season that is requested or released
 * after it gave up on the others would never be searched for. Items that failed themselves stay failed.
 */
export async function reopenFailedParents(em: EntityManager, show: Show) {
  const pendingEpisodes = await em.find(
    Episode,
    {
      show: show.id,
      isRequested: true,
      state: { $nin: ["failed", "paused"] },
    },
    { fields: ["season"], disableIdentityMap: true },
  );

  if (pendingEpisodes.length === 0) {
    return;
  }

  const pendingSeasonIds = new Set(
    pendingEpisodes.map((episode) => episode.season.id),
  );

  await em.nativeUpdate(
    Season,
    { id: { $in: [...pendingSeasonIds] }, state: "failed" },
    { state: "indexed" },
  );

  const reopenedShowCount = await em.nativeUpdate(
    Show,
    { id: show.id, state: "failed" },
    { state: "indexed" },
  );

  if (reopenedShowCount > 0) {
    await em.refreshOrFail(show);
  }
}
