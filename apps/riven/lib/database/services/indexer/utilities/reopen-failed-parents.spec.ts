import { ItemRequest, MediaItem } from "@repo/util-plugin-sdk/dto/entities";

import { DateTime } from "luxon";
import { expect } from "vitest";

import { it as baseIt } from "#__tests__/test-context.ts";

import type { ShowIndexData } from "./persist-show-indexer-data.ts";
import type { UUID } from "node:crypto";

const tvdbId = "121361";

const it = baseIt
  // Indexes a show that has the given number of episodes per season
  .extend(
    "indexShow",
    ({ services: { indexerService } }) =>
      async (
        id: UUID,
        seasons: Record<number, number>,
        status: ShowIndexData["status"] = "ended",
      ) => {
        const { item } = await indexerService.indexItem({
          id,
          title: "Test Show",
          imdbId: null,
          contentRating: "tv-14",
          genres: [],
          type: "show",
          network: "Test Network",
          status,
          seasons: Object.fromEntries(
            Object.entries(seasons).map(([season, episodeCount]) => [
              season,
              {
                number: Number(season),
                title: null,
                episodes: Array.from({ length: episodeCount }, (_, index) => ({
                  absoluteNumber: index + 1,
                  contentRating: "tv-14" as const,
                  number: index + 1,
                  airedAt: DateTime.utc(
                    2020,
                    Number(season),
                    index + 1,
                  ).toISO(),
                  title: `Episode ${(index + 1).toString()}`,
                  runtime: 30,
                })),
              },
            ]),
          ),
        });

        return item;
      },
  )
  // Riven gives up on episodes, which their season, show and request follow
  .extend("giveUp", ({ orm }) => async (requestId: UUID) => {
    const em = orm.em.fork();
    const episodes = await em.find(MediaItem, {
      itemRequest: requestId,
      type: "episode",
      isRequested: true,
    });

    for (const episode of episodes) {
      episode.state = "failed";
    }

    await em.flush();
  })
  .extend("findStates", ({ orm }) => async (requestId: UUID) => {
    const items = await orm.em
      .fork()
      .find(MediaItem, { itemRequest: requestId, isRequested: true });

    return Object.fromEntries(
      items.map(({ fullTitle, state }) => [
        fullTitle.replace(/ - Episode \d+$/u, ""),
        state,
      ]),
    );
  });

it.for([
  { name: "is already in the library", seasons: { 1: 1, 2: 1 } },
  { name: "is not in the library yet", seasons: { 1: 1 } },
])(
  "searches for a new season of a failed show when the season $name",
  async (
    { seasons },
    {
      orm,
      indexShow,
      giveUp,
      findStates,
      services: { itemRequestService, mediaItemService },
    },
  ) => {
    const { item: request } = await itemRequestService.requestShow({
      tvdbId,
      seasons: [1],
    });

    // Season 3 is never requested, so this stays a request for some of the seasons
    await indexShow(request.id, { ...seasons, 3: 1 });
    await giveUp(request.id);

    await expect(
      orm.em.fork().findOneOrFail(ItemRequest, request.id),
    ).resolves.toMatchObject({ state: "failed" });

    await itemRequestService.requestShow({ tvdbId, seasons: [2] });

    const show = await indexShow(request.id, { 1: 1, 2: 1, 3: 1 });

    await expect(
      mediaItemService.getItemsToProcess(show.id),
    ).resolves.toStrictEqual([
      expect.objectContaining({ type: "season", number: 2 }),
    ]);

    await expect(findStates(request.id)).resolves.toStrictEqual({
      "Test Show": "indexed",
      "Test Show - S01": "failed",
      "Test Show - S01E01": "failed",
      "Test Show - S02": "indexed",
      "Test Show - S02E01": "indexed",
    });
  },
);

it("searches for a season that is released after Riven gave up on the show", async ({
  indexShow,
  giveUp,
  findStates,
  services: { itemRequestService, mediaItemService },
}) => {
  const { item: request } = await itemRequestService.requestShow({ tvdbId });

  await indexShow(request.id, { 1: 1 }, "continuing");
  await giveUp(request.id);

  const show = await indexShow(request.id, { 1: 1, 2: 1 }, "continuing");

  await expect(
    mediaItemService.getItemsToProcess(show.id),
  ).resolves.toStrictEqual([
    expect.objectContaining({ type: "season", number: 2 }),
  ]);

  await expect(findStates(request.id)).resolves.toMatchObject({
    "Test Show - S01": "failed",
    "Test Show - S01E01": "failed",
  });
});

it("searches for an episode that is added to a failed season", async ({
  indexShow,
  giveUp,
  findStates,
  services: { itemRequestService, mediaItemService },
}) => {
  const { item: request } = await itemRequestService.requestShow({ tvdbId });

  await indexShow(request.id, { 1: 1 }, "continuing");
  await giveUp(request.id);

  const show = await indexShow(request.id, { 1: 2 }, "continuing");

  await expect(
    mediaItemService.getItemsToProcess(show.id),
  ).resolves.toStrictEqual([
    expect.objectContaining({ type: "season", number: 1 }),
  ]);

  await expect(findStates(request.id)).resolves.toStrictEqual({
    "Test Show": "indexed",
    "Test Show - S01": "indexed",
    "Test Show - S01E01": "failed",
    "Test Show - S01E02": "indexed",
  });
});

it("leaves a failed show alone when it is re-indexed without anything new", async ({
  indexShow,
  giveUp,
  findStates,
  services: { itemRequestService, mediaItemService },
}) => {
  const { item: request } = await itemRequestService.requestShow({ tvdbId });

  await indexShow(request.id, { 1: 1 }, "continuing");
  await giveUp(request.id);

  const show = await indexShow(request.id, { 1: 1 }, "continuing");

  await expect(
    mediaItemService.getItemsToProcess(show.id),
  ).resolves.toStrictEqual([]);

  await expect(findStates(request.id)).resolves.toStrictEqual({
    "Test Show": "failed",
    "Test Show - S01": "failed",
    "Test Show - S01E01": "failed",
  });
});
