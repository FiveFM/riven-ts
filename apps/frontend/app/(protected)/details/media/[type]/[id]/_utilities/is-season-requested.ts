/**
 * Mirrors Riven's indexer when a request exists before the season is indexed.
 * A null season filter includes all regular seasons, never specials by default.
 */
export function isSeasonRequested(
  request: { seasons: readonly number[] | null } | null | undefined,
  seasonNumber: number,
) {
  if (!request) {
    return false;
  }

  return request.seasons === null
    ? seasonNumber > 0
    : request.seasons.includes(seasonNumber);
}
