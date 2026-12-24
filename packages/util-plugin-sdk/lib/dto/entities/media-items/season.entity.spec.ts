import { ref } from "@mikro-orm/core";
import { DateTime } from "luxon";
import { expect } from "vitest";

import { it as baseIt } from "../../../__tests__/test-context.ts";
import { Episode, ItemRequest, Season, Show } from "../index.ts";

const test = baseIt
  .extend("itemRequest", ({ em }) =>
    em.create(ItemRequest, {
      requestedBy: "@repo/plugin-test",
      state: "completed",
      type: "show",
    }),
  )
  .extend("show", async ({ em, itemRequest }) => {
    const show = em.create(Show, {
      title: "Test Show",
      fullTitle: "Test Show",
      contentRating: "tv-14",
      status: "ended",
      tvdbId: "1",
      itemRequest,
      isRequested: true,
      indexedAt: DateTime.utc().toJSDate(),
    });

    await em.flush();

    return show;
  });

test("isSpecial is true if the season number is 0", async ({
  em,
  show,
  itemRequest,
}) => {
  const season = em.create(Season, {
    title: "Test Season",
    fullTitle: "Test Show - Season 0",
    isRequested: true,
    number: 0,
    show,
    itemRequest,
    tvdbId: "1",
    indexedAt: DateTime.utc().toJSDate(),
  });

  await em.flush();

  expect(season.isSpecial).toBe(true);
});

test("saving an episode keeps its season marked as special when the season is not loaded", async ({
  em,
  show,
  itemRequest,
}) => {
  const season = em.create(Season, {
    title: "Specials",
    fullTitle: "Test Show - Season 0",
    isRequested: true,
    number: 0,
    show,
    itemRequest,
    tvdbId: "1",
    indexedAt: DateTime.utc().toJSDate(),
  });

  await em.flush();

  const { id } = em.create(Episode, {
    title: "Special",
    fullTitle: "Test Show - S00E01",
    contentRating: "tv-14",
    isRequested: true,
    isSpecial: true,
    number: 1,
    absoluteNumber: 1,
    releaseDate: null,
    runtime: null,
    season: ref(season),
    show: ref(show),
    itemRequest,
    tvdbId: "1",
    indexedAt: DateTime.utc().toJSDate(),
  });

  await em.flush();

  const episodeEm = em.fork();
  const episode = await episodeEm.findOneOrFail(Episode, id);

  episode.title = "A brand new title";

  await episodeEm.flush();

  await expect(em.fork().count(Season, { isSpecial: true })).resolves.toBe(1);
});
