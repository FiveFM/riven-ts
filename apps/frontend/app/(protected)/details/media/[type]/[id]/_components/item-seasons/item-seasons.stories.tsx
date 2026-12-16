import { expect } from "storybook/test";

import { preview } from "#.storybook/preview.tsx";
import {
  mockItemSeasons,
  mockItemSeasonStates,
} from "#mocks/handlers/media-details.handler.ts";

import { ItemSeasons } from "./item-seasons.tsx";

const meta = preview.meta({
  title: "Pages / Single Media Item / Components / Item Seasons",
  component: ItemSeasons,
  args: { id: "371028" },
});

export const AwaitingIndex = meta.story({
  beforeEach({ args, msw }) {
    msw.use(
      mockItemSeasonStates({
        __typename: "ItemRequest",
        id: "request",
        seasons: [2],
        primaryMediaItem: null,
      }),
      ...mockItemSeasons(args.id),
    );
  },
});

AwaitingIndex.test(
  "Separates a pending season from an unrequested one before indexing",
  async ({ canvas }) => {
    await expect(
      await canvas.findByRole("link", { name: /season 2/iu }),
    ).toHaveTextContent("Requested");
    await expect(
      canvas.getByRole("link", { name: /season 1/iu }),
    ).toHaveTextContent("Unrequested");
    await expect(canvas.queryByRole("progressbar")).not.toBeInTheDocument();
  },
);

export const PartiallyIndexed = meta.story({
  beforeEach({ args, msw }) {
    msw.use(
      mockItemSeasonStates({
        __typename: "ItemRequest",
        id: "request",
        seasons: [1, 2],
        primaryMediaItem: {
          __typename: "Show",
          id: "show",
          seasons: [
            {
              __typename: "Season",
              id: "season-one",
              number: 1,
              isRequested: true,
              state: "completed",
              completedEpisodeCount: 9,
            },
          ],
        },
      }),
      ...mockItemSeasons(args.id),
    );
  },
});

PartiallyIndexed.test(
  "Keeps an indexed state while the next requested season has no row",
  async ({ canvas }) => {
    await expect(
      await canvas.findByRole("link", { name: /season 2/iu }),
    ).toHaveTextContent("Requested");
    await expect(
      canvas.getByRole("link", { name: /season 1/iu }),
    ).toHaveTextContent("Completed");
    await expect(canvas.getAllByRole("progressbar")).toHaveLength(1);
  },
);
