import { describe, expect, it, vi } from "vitest";

import {
  browseAnime,
  fetchAnime,
  fetchMapping,
  parseAnime,
} from "./catalog.ts";

vi.mock(import("next/cache"), () => ({ cacheLife: vi.fn<() => void>() }));

const item = {
  id: 20_464,
  title: { english: "HAIKYU!!", romaji: "Haikyuu!!", native: "ハイキュー!!" },
  format: "TV",
  isAdult: false,
  startDate: { year: 2014 },
  coverImage: { large: "https://unexpected.invalid/image.png" },
};
const details = {
  ...item,
  episodes: 25,
  synonyms: [" High Kyuu!! ", "high kyuu!!", "haikyu!!", null],
  relations: {
    edges: [
      { relationType: "SEQUEL", node: { ...item, id: 20_992, type: "ANIME" } },
      { relationType: "SEQUEL", node: { ...item, id: 4, type: "MANGA" } },
      {
        relationType: "PREQUEL",
        node: { ...item, id: 5, isAdult: true, type: "ANIME" },
      },
    ],
  },
};

describe("the AniList catalog", () => {
  it("retains distinct aliases and only non-adult anime relations", () => {
    const result = parseAnime({ data: { Media: details } }, item.id);

    expect(result?.aliases).toStrictEqual([
      "Haikyuu!!",
      "ハイキュー!!",
      "High Kyuu!!",
    ]);
    expect(result?.related.map((related) => related.id)).toStrictEqual([
      20_992,
    ]);
    expect(result?.image).toBeNull();
    expect(parseAnime({ data: { Media: details } }, 1)).toBeNull();
    expect(
      parseAnime({ data: { Media: { ...details, isAdult: true } } }, item.id),
    ).toBeNull();
  });
  it("submits title searches as variables and returns paginated results", async ({
    onTestFinished,
  }) => {
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });

    const page = { media: [item], pageInfo: { hasNextPage: true } };
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ data: { Page: page } }));

    vi.stubGlobal("fetch", request);

    const result = await browseAnime("ハイキュー!!", 2);

    expect(result?.media[0]?.id).toBe(item.id);
    expect(result?.pageInfo.hasNextPage).toBe(true);
    expect(request).toHaveBeenCalledWith(
      "https://graphql.anilist.co",
      expect.objectContaining({
        body: expect.stringContaining('"term":"ハイキュー!!"'),
      }),
    );
  });
  it("keeps unavailable upstreams out of normal Riven navigation", async ({
    onTestFinished,
  }) => {
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockRejectedValue(new Error("offline")),
    );

    await expect(browseAnime("", 1)).resolves.toBeNull();
    await expect(fetchAnime(20_464)).resolves.toBeNull();
    await expect(fetchMapping(20_464, "TV")).resolves.toBeNull();
  });
  it("backs off after receiving a rate limit", async ({ onTestFinished }) => {
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });

    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(null, { status: 429, headers: { "retry-after": "30" } }),
      );

    vi.stubGlobal("fetch", request);

    await expect(browseAnime("", 1)).resolves.toBeNull();
    await expect(fetchAnime(20_464)).resolves.toBeNull();

    expect(request).toHaveBeenCalledOnce();
  });
});
