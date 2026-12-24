import { MediaEntry, MediaItem } from "@repo/util-plugin-sdk/dto/entities";

import { DateTime } from "luxon";
import { expect } from "vitest";

import { it as baseIt } from "#__tests__/test-context.ts";

import type { UUID } from "node:crypto";

const it = baseIt
  // Bypasses the subscribers, so the item keeps exactly the given values
  .extend("giveUpOn", ({ em }) => async (...items: { id: UUID }[]) => {
    await em.nativeUpdate(
      MediaItem,
      { id: { $in: items.map(({ id }) => id) } },
      {
        state: "failed",
        failedScrapeAttempts: 12,
        searchStartedAt: DateTime.utc().minus({ days: 31 }).toJSDate(),
        scrapedAt: DateTime.utc().minus({ days: 1 }).toJSDate(),
      },
    );
  })
  .extend("restartSearch", ({ services }) => async ({ id }: { id: UUID }) => {
    const { restartedItems } =
      await services.mediaItemService.restartSearch(id);

    return restartedItems;
  })
  .extend(
    "findItem",
    ({ orm }) =>
      async ({ id }: { id: UUID }) =>
        orm.em.fork().findOneOrFail(MediaItem, id),
  );

const NEW_SCHEDULE = {
  state: "indexed",
  failedScrapeAttempts: 0,
  searchStartedAt: null,
  scrapedAt: null,
};

it("starts a new schedule for a movie Riven gave up on", async ({
  giveUpOn,
  restartSearch,
  findItem,
  indexedMovieContext: { indexedMovie },
}) => {
  await giveUpOn(indexedMovie);
  await restartSearch(indexedMovie);

  await expect(findItem(indexedMovie)).resolves.toMatchObject(NEW_SCHEDULE);
});

it("only restarts the missing episode of a show and keeps the files of the others", async ({
  em,
  giveUpOn,
  restartSearch,
  findItem,
  seeders: { seedPartiallyCompletedShow },
}) => {
  const { show } = await seedPartiallyCompletedShow();
  const [missingEpisode] = await show.getIncompleteEpisodes();

  expect.assert(missingEpisode);

  await giveUpOn(missingEpisode);

  const countFiles = async () => em.fork().count(MediaEntry, {});
  const filesBefore = await countFiles();

  expect(filesBefore).toBeGreaterThan(0);

  const restartedItems = await restartSearch(show);

  await expect(findItem(missingEpisode)).resolves.toMatchObject(NEW_SCHEDULE);
  await expect(findItem(show)).resolves.toMatchObject({
    state: "partially_completed",
  });
  await expect(countFiles()).resolves.toBe(filesBefore);

  expect(
    restartedItems.filter(({ state }) => state === "completed"),
  ).toStrictEqual([]);
});

it("revives a show Riven gave up on when one of its episodes is retried", async ({
  giveUpOn,
  restartSearch,
  findItem,
  indexedShowContext: { indexedShow, seasons, episodes },
}) => {
  const [episode] = episodes;

  expect.assert(episode);

  await giveUpOn(indexedShow, ...seasons, ...episodes);
  await restartSearch(episode);

  await expect(findItem(episode)).resolves.toMatchObject(NEW_SCHEDULE);
  await expect(
    findItem(await episode.season.loadOrFail()),
  ).resolves.toMatchObject({
    state: "indexed",
  });
  await expect(findItem(indexedShow)).resolves.toMatchObject({
    state: "indexed",
  });
});

it("leaves a completed movie alone", async ({
  restartSearch,
  findItem,
  completedMovieContext: { completedMovie },
}) => {
  await expect(restartSearch(completedMovie)).resolves.toHaveLength(0);
  await expect(findItem(completedMovie)).resolves.toMatchObject({
    state: "completed",
  });
});
