import { io } from "next/cache";

import { query } from "#lib/graphql/client.ts";

import { isSeasonRequested } from "../../../_utilities/is-season-requested.ts";
import { GET_SEASON_STATE } from "../_queries/get-season-state.query.ts";

/**
 * Fetches the Riven state of a show's season and its episodes.
 *
 * @param tvdbId The TVDB ID of the show
 * @param seasonNumber The season number (0 for specials)
 * @returns The indexed season and whether the season has been requested
 */
export async function fetchSeasonState(tvdbId: string, seasonNumber: number) {
  await io();

  const { data, error } = await query({
    query: GET_SEASON_STATE,
    variables: { tvdbId, number: seasonNumber },
  });

  if (error) {
    throw error;
  }

  const request = data?.itemRequestByExternalIds;
  const show = request?.primaryMediaItem;
  const season = show?.__typename === "Show" ? show.season : null;

  return {
    season,
    isRequested:
      season?.isRequested ?? isSeasonRequested(request, seasonNumber),
  };
}
