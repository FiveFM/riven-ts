import { DateTime, Duration } from "luxon";

import type { MediaItem } from "@repo/util-plugin-sdk/dto/entities";

/**
 * How often to search for an item, depending on how long ago Riven first searched for it.
 *
 * Searching stops for good after the last phase, which allows at most 71 searches per item.
 */
const SEARCH_PHASES = [
  {
    until: Duration.fromObject({ hours: 24 }),
    interval: Duration.fromObject({ hours: 1 }),
  },
  {
    until: Duration.fromObject({ days: 7 }),
    interval: Duration.fromObject({ hours: 6 }),
  },
  {
    until: Duration.fromObject({ days: 30 }),
    interval: Duration.fromObject({ days: 1 }),
  },
];

/**
 * Determines when an item may be searched for next, using only what is stored on the item.
 * This means that restarting Riven neither adds searches nor extends the schedule.
 *
 * @returns The time of the next search, which may be in the past, or `null` if the schedule has ended.
 */
export function getNextSearchAt({
  searchStartedAt,
  scrapedAt,
}: Pick<MediaItem, "searchStartedAt" | "scrapedAt">) {
  const now = DateTime.utc();

  if (!searchStartedAt || !scrapedAt) {
    return now;
  }

  const startedAt = DateTime.fromJSDate(searchStartedAt, { zone: "utc" });
  const lastSearchAt = DateTime.fromJSDate(scrapedAt, { zone: "utc" });

  const phase = SEARCH_PHASES.find(
    ({ until }) => lastSearchAt < startedAt.plus(until),
  );
  const lastPhase = SEARCH_PHASES.at(-1);

  if (!phase || !lastPhase) {
    return null;
  }

  const endsAt = startedAt.plus(lastPhase.until);
  const nextSearchAt = lastSearchAt.plus(phase.interval);

  return nextSearchAt < endsAt && now < endsAt ? nextSearchAt : null;
}
