import { describe, expect, it } from "vitest";

import { episodeRanges, matchSeasons, resolveMapping } from "./mapping.ts";

const showId = 278_157;
const episode = (seasonNumber: number, episodeNumber: number) => ({
  tvdbShowId: showId,
  seasonNumber,
  episodeNumber,
});
const mappings = {
  type: "TV",
  anilist_id: 113_538,
  thetvdb_id: showId,
  themoviedb_id: "60863",
};

describe("the AniList to Riven mapping", () => {
  it.each([
    [20_464, 1, 1, 25],
    [20_992, 2, 1, 25],
    [21_698, 3, 1, 10],
    [106_625, 4, 1, 13],
    [113_538, 4, 14, 25],
  ] as const)(
    "maps Haikyu!! entry %i to its TVDB episode range",
    (id, season, first, last) => {
      const numbers = Array.from(
        { length: last - first + 1 },
        (_, index) => first + index,
      );
      const episodes = Object.fromEntries(
        numbers.map((number, index) => [
          String(index + 1),
          episode(season, number),
        ]),
      );

      expect(
        resolveMapping(id, "TV", {
          mappings: { ...mappings, anilist_id: id },
          episodes: { ...episodes, S1: episode(0, 1) },
        }),
      ).toStrictEqual({
        id: String(showId),
        type: "show",
        seasons: [{ number: season, episodes: numbers }],
      });
    },
  );
  it("uses explicit numbers for specials, gaps and multiple seasons", () => {
    expect(
      resolveMapping(113_538, "TV", {
        mappings,
        episodes: {
          1: episode(0, 4),
          2: episode(1, 9),
          3: episode(1, 7),
          4: episode(1, 7),
          5: { ...episode(2, 1), tvdbShowId: 42 },
          6: episode(-1, 0),
          7: null,
        },
      }),
    ).toStrictEqual({
      type: "show",
      id: String(showId),
      seasons: [
        { number: 0, episodes: [4] },
        { number: 1, episodes: [7, 9] },
      ],
    });
    expect(episodeRanges([2, 4, 5, 6, 9, 10, 12])).toBe("2, 4–6, 9–10, 12");
  });
  it("never substitutes a TMDB show ID or guesses a movie from a TV mapping", () => {
    expect(
      resolveMapping(113_538, "TV", {
        mappings: { ...mappings, thetvdb_id: null },
      }),
    ).toBeNull();
    expect(resolveMapping(113_538, "MOVIE", { mappings })).toBeNull();
    expect(resolveMapping(1, "TV", { mappings })).toBeNull();
    expect(resolveMapping(1, "TV", null)).toBeNull();
    expect(
      resolveMapping(199, "MOVIE", {
        mappings: { anilist_id: 199, type: "MOVIE", themoviedb_id: "129" },
      }),
    ).toStrictEqual({ type: "movie", id: "129" });
  });
  it("only exposes matching season and episode numbers", () => {
    expect(
      matchSeasons(
        [
          { number: 4, episodes: [13, 14, 15] },
          { number: 5, episodes: [1] },
        ],
        [{ number: 4, episodes: [{ number: 14 }, { number: 15 }] }],
      ),
    ).toStrictEqual([{ number: 4, episodes: [14, 15] }]);
  });
});
