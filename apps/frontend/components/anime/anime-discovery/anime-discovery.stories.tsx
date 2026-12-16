import { HttpResponse } from "msw/http";
import { expect, fn, within, waitFor } from "storybook/test";
import { INITIAL_VIEWPORTS } from "storybook/viewport";

import { preview } from "#.storybook/preview.tsx";
import { GET_MEDIA_ITEM_ACTIONS } from "#app/(protected)/details/media/[type]/[id]/_components/item-action-toolbar/_queries/get-media-item-actions.query.ts";
import { REQUEST_ITEM } from "#app/(protected)/details/media/[type]/[id]/_components/item-action-toolbar/actions/request-item/_mutations/request-item.mutation.ts";
import { GET_ITEM_SEASONS } from "#app/(protected)/details/media/[type]/[id]/_components/item-seasons/_queries/get-item-seasons.query.ts";
import { GET_MEDIA_ITEM_STATE } from "#app/(protected)/details/media/[type]/[id]/_queries/get-media-item-state.query.ts";
import { GET_SEASON_STATE } from "#app/(protected)/details/media/[type]/[id]/seasons/[seasonNumber]/_queries/get-season-state.query.ts";
import { api } from "#mocks/graphql.ts";
import { createHasPermissionHandler } from "#mocks/handlers/has-permission.handler.ts";
import { mockItemRequestChanges } from "#mocks/handlers/media-details.handler.ts";

import {
  AnimeDiscovery,
  AnimeDetails,
  AnimeLinks,
} from "./anime-discovery.tsx";

const item = {
  id: 113_538,
  title: "HAIKYU!! TO THE TOP Part 2",
  year: 2020,
  format: "TV",
  names: [],
  image: null,
};

const meta = preview.meta({
  title: "Anime / AnimeDiscovery",
  component: AnimeDiscovery,
  args: {
    term: "Haikyuu!!",
    page: 1,
    results: { media: [item], pageInfo: { hasNextPage: true } },
  },
});

export const Default = meta.story();

Default.test(
  "Preserves the title across result pages",
  async ({ canvas, args }) => {
    await expect(canvas.getByRole("searchbox")).toHaveValue(args.term);
    await expect(canvas.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      `/anime?q=${encodeURIComponent(args.term)}&page=2`,
    );
    await expect(canvas.getByRole("link", { name: /HAIKYU/u })).toHaveAttribute(
      "href",
      "/anime/113538",
    );
  },
);

export const Unavailable = meta.story({ args: { results: null } });

Unavailable.test(
  "Keeps search available during an outage",
  async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      /temporarily unavailable/u,
    );
    await expect(
      canvas.getByRole("button", { name: "Search AniList" }),
    ).toBeEnabled();
  },
);

const recordRequest = fn();

function requestHandlers(externalId: string) {
  recordRequest.mockClear();

  return [
    mockItemRequestChanges(externalId).handler,
    createHasPermissionHandler({ item: ["request"] }),
    api.query(GET_MEDIA_ITEM_ACTIONS, () =>
      HttpResponse.json({ data: { itemRequestByExternalIds: null } }),
    ),
    api.mutation(REQUEST_ITEM, ({ variables }) => {
      recordRequest(variables.input);

      return HttpResponse.json({ data: { requestItem: true } });
    }),
  ];
}

export const SplitSeason = meta.story({
  beforeEach({ msw }) {
    msw.use(
      ...requestHandlers("278157"),
      api.query(GET_SEASON_STATE, () =>
        HttpResponse.json({ data: { itemRequestByExternalIds: null } }),
      ),
      api.query(GET_ITEM_SEASONS, () =>
        HttpResponse.json({
          data: {
            tmdbItem: {
              __typename: "TmdbIndexerData",
              id: "278157",
              type: "show",
              seasons: [0, 1, 2, 3, 4].map((number) => ({
                __typename: "IndexerSeason",
                id: String(number),
                number,
                title: `Season ${String(number)}`,
                episodes: [],
                posterUrl: null,
              })),
            },
          },
        }),
      ),
    );
  },
  render: () => (
    <AnimeDetails
      item={{
        ...item,
        episodes: 12,
        aliases: ["Haikyuu!! TO THE TOP 2", "ハイキュー!!"],
        related: [],
      }}
    >
      <AnimeLinks
        title={item.title}
        mapping={{
          type: "show",
          id: "278157",
          seasons: [
            {
              number: 4,
              episodes: Array.from({ length: 12 }, (_, i) => i + 14),
            },
          ],
        }}
      />
    </AnimeDetails>
  ),
  parameters: { viewport: { options: INITIAL_VIEWPORTS } },
  globals: { viewport: { value: "iphone5", isRotated: false } },
});

SplitSeason.test(
  "Links the second part to the existing fourth season",
  async ({ canvas }) => {
    await expect(
      canvas.getByRole("link", { name: "Season 4 · Episodes 14–25" }),
    ).toHaveAttribute("href", "/details/media/show/278157/seasons/4");
    await expect(
      canvas.getByRole("link", { name: /ハイキュー/u }),
    ).toHaveAttribute(
      "href",
      `/explore?query=${encodeURIComponent("ハイキュー!!")}`,
    );
  },
);

export const Unmapped = meta.story({
  render: () => <AnimeLinks title={item.title} mapping={null} />,
});

Unmapped.test(
  "Offers a manual search without a guessed request",
  async ({ canvas }) => {
    await expect(canvas.getByRole("link")).toHaveAttribute(
      "href",
      `/explore?query=${encodeURIComponent(item.title)}`,
    );
  },
);

SplitSeason.test(
  "Requests only the chosen TVDB season without leaving the anime page",
  async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole("button", { name: "Request" }),
    );

    const controls = within(
      within(canvasElement.ownerDocument.body).getByRole("alertdialog"),
    );
    const submit = controls.getByRole("button", { name: "Request Selected" });

    await expect(submit).toBeDisabled();
    await userEvent.click(controls.getByRole("checkbox", { name: "Season 4" }));
    await waitFor(async () => {
      await expect(submit).toBeEnabled();
    });
    await userEvent.click(submit);
    await waitFor(async () => {
      await expect(recordRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "show",
          tvdbId: "278157",
          requestedSeasons: [4],
        }),
      );
    });
  },
);

export const Movie = meta.story({
  render: () => (
    <AnimeLinks title="Spirited Away" mapping={{ type: "movie", id: "129" }} />
  ),
  beforeEach({ msw }) {
    msw.use(
      ...requestHandlers("129"),
      api.query(GET_MEDIA_ITEM_STATE, () =>
        HttpResponse.json({ data: { itemRequestByExternalIds: null } }),
      ),
    );
  },
});

Movie.test(
  "Confirms the film with its TMDB ID",
  async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole("button", { name: "Request" }),
    );

    const dialog = within(canvasElement.ownerDocument.body).getByRole(
      "alertdialog",
    );

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Request" }),
    );
    await waitFor(async () => {
      await expect(recordRequest).toHaveBeenCalledWith(
        expect.objectContaining({ type: "movie", tmdbId: "129" }),
      );
    });
  },
);

export const Pending = SplitSeason.extend({
  beforeEach({ msw }) {
    const request = {
      __typename: "ItemRequest" as const,
      id: "pending",
      seasons: [0, 1, 2, 3, 4],
    };

    msw.use(
      api.query(GET_SEASON_STATE, () =>
        HttpResponse.json({
          data: {
            itemRequestByExternalIds: { ...request, primaryMediaItem: null },
          },
        }),
      ),
      api.query(GET_MEDIA_ITEM_ACTIONS, () =>
        HttpResponse.json({
          data: {
            itemRequestByExternalIds: {
              ...request,
              mediaItem: {
                __typename: "Show",
                id: "show",
                availableActions: ["request_more", "reset", "delete"],
              },
            },
          },
        }),
      ),
    );
  },
});

Pending.test(
  "Shows pending status without duplicate or destructive actions",
  async ({ canvas }) => {
    await expect(await canvas.findByLabelText("Requested")).toBeInTheDocument();
    await waitFor(async () => {
      await expect(
        canvas.queryByText("Checking request options…"),
      ).not.toBeInTheDocument();
    });
    await expect(
      canvas.queryByRole("button", { name: /request|reset|delete/iu }),
    ).not.toBeInTheDocument();
  },
);
