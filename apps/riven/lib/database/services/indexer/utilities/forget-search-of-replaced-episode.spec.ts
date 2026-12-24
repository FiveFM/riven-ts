import { Episode } from "@repo/util-plugin-sdk/dto/entities";

import { DateTime } from "luxon";
import { expect } from "vitest";

import { it as baseIt } from "#__tests__/test-context.ts";

import type { EntityData } from "@mikro-orm/core";

const now = DateTime.utc().startOf("second");

const oldEpisode = {
  title: "Happy Hell-O-Ween",
  airedAt: now.minus({ days: 80 }),
};

const it = baseIt
  .extend("itemRequest", ({ factories: { showItemRequestFactory } }) =>
    showItemRequestFactory.createOne({ state: "requested", seasons: null }),
  )
  // Indexes a show of which TVDB has the given episode as S25E01
  .extend(
    "indexEpisode",
    ({ itemRequest, services: { indexerService } }) =>
      async ({ title, airedAt }: { title: string; airedAt: DateTime }) =>
        indexerService.indexItem({
          id: itemRequest.id,
          title: "Test Show",
          imdbId: null,
          contentRating: "tv-14",
          genres: [],
          type: "show",
          network: "Test Network",
          status: "continuing",
          seasons: {
            25: {
              number: 25,
              title: null,
              episodes: [
                {
                  absoluteNumber: 1,
                  contentRating: "tv-14",
                  number: 1,
                  airedAt: airedAt.toISO(),
                  title,
                  runtime: 30,
                },
              ],
            },
          },
        }),
  )
  .extend(
    "findEpisode",
    ({ orm }) =>
      async () =>
        orm.em.fork().findOneOrFail(Episode, { number: 1 }),
  )
  // Bypasses the subscribers, so the episode keeps exactly the given values
  .extend(
    "updateEpisode",
    ({ orm }) =>
      async (data: EntityData<Episode>) =>
        orm.em.fork().nativeUpdate(Episode, { number: 1 }, data),
  );

const givenUp = {
  searchStartedAt: now.minus({ days: 79 }).toJSDate(),
  scrapedAt: now.minus({ days: 49 }).toJSDate(),
  failedScrapeAttempts: 71,
  state: "failed" as const,
};

const searching = {
  searchStartedAt: now.minus({ days: 3 }).toJSDate(),
  scrapedAt: now.minus({ hours: 2 }).toJSDate(),
  failedScrapeAttempts: 30,
  state: "indexed" as const,
};

it.for([
  { name: "aired later", airedAt: now.minus({ hours: 1 }) },
  { name: "aired earlier", airedAt: now.minus({ days: 90 }) },
])(
  "searches for another episode that takes over a number and $name",
  async (
    { airedAt },
    { indexEpisode, updateEpisode, findEpisode, services: { scraperService } },
  ) => {
    await indexEpisode(oldEpisode);
    await updateEpisode(givenUp);
    await indexEpisode({ title: "Acts of Crime", airedAt });

    const episode = await findEpisode();

    expect(episode).toMatchObject({
      title: "Acts of Crime",
      state: "indexed",
      searchStartedAt: null,
      scrapedAt: null,
      failedScrapeAttempts: 0,
    });

    await expect(
      scraperService.claimSearch(episode.id, "episode"),
    ).resolves.toMatchObject({ status: "due" });
  },
);

it("waits for the release of another episode that takes over a number", async ({
  indexEpisode,
  updateEpisode,
  findEpisode,
  services: { scraperService },
}) => {
  await indexEpisode(oldEpisode);
  await updateEpisode(givenUp);
  await indexEpisode({
    title: "Acts of Crime",
    airedAt: now.plus({ days: 30 }),
  });

  await expect(findEpisode()).resolves.toMatchObject({
    state: "unreleased",
    searchStartedAt: null,
  });

  await indexEpisode({
    title: "Acts of Crime",
    airedAt: now.minus({ hours: 1 }),
  });

  const episode = await findEpisode();

  await expect(
    scraperService.claimSearch(episode.id, "episode"),
  ).resolves.toMatchObject({ status: "due" });
});

it("starts over when an episode is postponed until after its search started", async ({
  indexEpisode,
  updateEpisode,
  findEpisode,
}) => {
  await indexEpisode(oldEpisode);
  await updateEpisode(searching);
  await indexEpisode({ ...oldEpisode, airedAt: now.plus({ days: 7 }) });

  await expect(findEpisode()).resolves.toMatchObject({
    state: "unreleased",
    searchStartedAt: null,
  });
});

it.for([
  { name: "nothing changed", update: oldEpisode },
  {
    name: "only its title changed",
    update: { ...oldEpisode, title: "Happy Halloween" },
  },
  {
    name: "only its air date was corrected",
    update: { ...oldEpisode, airedAt: oldEpisode.airedAt.plus({ days: 1 }) },
  },
])(
  "keeps the search schedule of an episode when $name",
  async ({ update }, { indexEpisode, updateEpisode, findEpisode }) => {
    await indexEpisode(oldEpisode);
    await updateEpisode(givenUp);
    await indexEpisode(update);

    await expect(findEpisode()).resolves.toMatchObject(givenUp);
  },
);

it("leaves an episode that has a file alone", async ({
  em,
  indexEpisode,
  updateEpisode,
  findEpisode,
  factories: { mediaEntryFactory },
}) => {
  await indexEpisode(oldEpisode);
  await updateEpisode(searching);

  const episode = await em.findOneOrFail(Episode, { number: 1 });

  episode.filesystemEntries.add(
    mediaEntryFactory.makeOne({ mediaItem: episode }),
  );

  await em.flush();

  await indexEpisode({
    title: "Acts of Crime",
    airedAt: now.minus({ hours: 1 }),
  });

  await expect(findEpisode()).resolves.toMatchObject({
    state: "completed",
    searchStartedAt: searching.searchStartedAt,
  });
});
