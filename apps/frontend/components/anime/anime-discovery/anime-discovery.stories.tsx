import { expect } from "storybook/test";
import { INITIAL_VIEWPORTS } from "storybook/viewport";

import { preview } from "#.storybook/preview.tsx";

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

export const SplitSeason = meta.story({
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
