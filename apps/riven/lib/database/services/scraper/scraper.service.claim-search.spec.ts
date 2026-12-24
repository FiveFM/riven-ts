import { MediaItem } from "@repo/util-plugin-sdk/dto/entities";

import { ValidationError } from "@mikro-orm/core";
import { DateTime } from "luxon";
import { expect, vi } from "vitest";

import { it as baseIt } from "#__tests__/test-context.ts";

import type { EntityData } from "@mikro-orm/core";
import type { MediaItemType } from "@repo/util-plugin-sdk/dto/enums/media-item-type.enum";
import type { UUID } from "node:crypto";

const it = baseIt
  .extend("setNow", ({}, { onCleanup }) => {
    onCleanup(() => {
      vi.useRealTimers();
    });

    return (now: DateTime) => {
      vi.useFakeTimers({ now: now.toJSDate(), toFake: ["Date"] });
    };
  })
  // Bypasses the subscribers, so the item keeps exactly the given values
  .extend(
    "updateItem",
    ({ em }) =>
      async (id: UUID, data: EntityData<MediaItem>) =>
        em.nativeUpdate(MediaItem, { id }, data),
  )
  .extend(
    "findItem",
    ({ orm }) =>
      async (id: UUID) =>
        orm.em.fork().findOneOrFail(MediaItem, id),
  );

it("records a search before it runs", async ({
  setNow,
  findItem,
  services: { scraperService },
  indexedMovieContext: { indexedMovie },
}) => {
  const now = DateTime.utc().startOf("second");

  setNow(now);

  await expect(
    scraperService.claimSearch(indexedMovie.id, "movie"),
  ).resolves.toMatchObject({ status: "due", item: { id: indexedMovie.id } });

  await expect(findItem(indexedMovie.id)).resolves.toMatchObject({
    searchStartedAt: now.toJSDate(),
    scrapedAt: now.toJSDate(),
  });
});

it("does not search again before the next search is due", async ({
  setNow,
  findItem,
  services: { scraperService },
  indexedMovieContext: { indexedMovie },
}) => {
  const now = DateTime.utc().startOf("second");

  setNow(now);

  await scraperService.claimSearch(indexedMovie.id, "movie");

  setNow(now.plus({ minutes: 59 }));

  await expect(
    scraperService.claimSearch(indexedMovie.id, "movie"),
  ).resolves.toMatchObject({
    status: "waiting",
    nextSearchAt: now.plus({ hours: 1 }),
  });

  await expect(findItem(indexedMovie.id)).resolves.toMatchObject({
    scrapedAt: now.toJSDate(),
  });
});

it("keeps the start of the schedule when searching again", async ({
  setNow,
  findItem,
  services: { scraperService },
  indexedMovieContext: { indexedMovie },
}) => {
  const now = DateTime.utc().startOf("second");

  setNow(now);

  await scraperService.claimSearch(indexedMovie.id, "movie");

  setNow(now.plus({ hours: 1 }));

  await expect(
    scraperService.claimSearch(indexedMovie.id, "movie"),
  ).resolves.toMatchObject({ status: "due" });

  await expect(findItem(indexedMovie.id)).resolves.toMatchObject({
    searchStartedAt: now.toJSDate(),
    scrapedAt: now.plus({ hours: 1 }).toJSDate(),
  });
});

it("gives up on an item once its schedule has ended", async ({
  updateItem,
  findItem,
  services: { scraperService },
  indexedMovieContext: { indexedMovie },
}) => {
  await updateItem(indexedMovie.id, {
    searchStartedAt: DateTime.utc().minus({ days: 31 }).toJSDate(),
    scrapedAt: DateTime.utc().minus({ days: 1 }).toJSDate(),
  });

  await expect(
    scraperService.claimSearch(indexedMovie.id, "movie"),
  ).resolves.toMatchObject({ status: "exhausted" });

  await expect(findItem(indexedMovie.id)).resolves.toMatchObject({
    state: "failed",
  });
});

it("completes an item that turns out to have a file instead of giving up on it", async ({
  updateItem,
  findItem,
  services: { scraperService },
  completedMovieContext: { completedMovie },
}) => {
  await updateItem(completedMovie.id, {
    state: "indexed",
    searchStartedAt: DateTime.utc().minus({ days: 31 }).toJSDate(),
    scrapedAt: DateTime.utc().minus({ days: 1 }).toJSDate(),
  });

  await scraperService.claimSearch(completedMovie.id, "movie");

  await expect(findItem(completedMovie.id)).resolves.toMatchObject({
    state: "completed",
  });
});

it("marks a season as failed once Riven has given up on all of its episodes", async ({
  updateItem,
  findItem,
  services: { scraperService },
  indexedShowContext: {
    seasons: [season],
  },
}) => {
  expect.assert(season);

  for (const { id } of await season.episodes.loadItems()) {
    await updateItem(id, {
      searchStartedAt: DateTime.utc().minus({ days: 31 }).toJSDate(),
      scrapedAt: DateTime.utc().minus({ days: 1 }).toJSDate(),
    });

    await scraperService.claimSearch(id, "episode");
  }

  await expect(findItem(season.id)).resolves.toMatchObject({ state: "failed" });
});

it("hands a season over to its episodes once its own schedule has ended", async ({
  updateItem,
  findItem,
  services: { scraperService },
  indexedShowContext: {
    seasons: [season],
  },
}) => {
  expect.assert(season);

  await updateItem(season.id, {
    searchStartedAt: DateTime.utc().minus({ days: 31 }).toJSDate(),
    scrapedAt: DateTime.utc().minus({ days: 1 }).toJSDate(),
  });

  await expect(
    scraperService.claimSearch(season.id, "season"),
  ).resolves.toMatchObject({ status: "delegated" });

  await expect(findItem(season.id)).resolves.toMatchObject({
    state: "indexed",
  });
});

it("hands a partially completed show over to its missing seasons and episodes", async ({
  findItem,
  seeders: { seedPartiallyCompletedShow },
  services: { scraperService },
}) => {
  const { show } = await seedPartiallyCompletedShow();

  await expect(
    scraperService.claimSearch(show.id, "show"),
  ).resolves.toMatchObject({ status: "delegated" });

  await expect(findItem(show.id)).resolves.toMatchObject({
    searchStartedAt: null,
  });
});

it.for(["completed", "failed"] as const)(
  "has nothing to do for a %s item",
  async (
    state,
    {
      updateItem,
      services: { scraperService },
      indexedMovieContext: { indexedMovie },
    },
  ) => {
    await updateItem(indexedMovie.id, { state });

    await expect(
      scraperService.claimSearch(indexedMovie.id, "movie"),
    ).resolves.toMatchObject({ status: "finished" });
  },
);

it.for<{ state: MediaItem["state"]; type: MediaItemType }>([
  { state: "paused", type: "movie" },
  { state: "unreleased", type: "movie" },
])(
  "refuses to search for a $state item",
  async (
    { state, type },
    {
      updateItem,
      services: { scraperService },
      indexedMovieContext: { indexedMovie },
    },
  ) => {
    await updateItem(indexedMovie.id, { state });

    await expect(
      scraperService.claimSearch(indexedMovie.id, type),
    ).rejects.toBeInstanceOf(ValidationError);
  },
);
