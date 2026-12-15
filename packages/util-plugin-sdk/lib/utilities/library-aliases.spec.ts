import { expect, it } from "vitest";

import { LibraryAliases } from "./library-aliases.ts";

const folder = "Previous (1999) {tvdb-20}";
const series = `anime/shows/${folder}/Season 01`;
const old = `${series}/Previous - s01e100`;
const current = "Renamed (2000) {tvdb-20}";

it("matches the Python inventory by TVDB ID and retains new episodes", () => {
  const aliases = new LibraryAliases([old], ["anime"]);
  const title = aliases.get(current);

  expect.assert(title);
  expect(title.folder).toBe(folder);
  expect(title.display(`${current} - s01e100.nl.srt`)).toBe(
    "Previous - s01e100.nl.srt",
  );
  expect(title.resolve("Previous - s01e100.mkv", current)).toBe(
    `${current} - s01e100.mkv`,
  );
  expect(title.display(`${current} - s01e101.mkv`)).toBe(
    `${current} - s01e101.mkv`,
  );
  expect(aliases.get("New (2000) {tvdb-21}")).toBeUndefined();
  expect(aliases.get("Movie (2000) {tmdb-20}")).toBeUndefined();
});

it("accepts an existing filename map and preserves media and subtitle extensions", () => {
  const title = new LibraryAliases(
    {
      "regular/movies/Film (2000) {tmdb-7}/Film (2000) {tmdb-7}":
        "regular/movies/Film (1999) {tmdb-7}/Film (1999)",
    },
    ["regular"],
  ).get("Film (2000) {tmdb-7}");

  expect.assert(title);
  expect(title.display("Film (2000) {tmdb-7}.mp4")).toBe("Film (1999).mp4");
  expect(title.resolve("Film (1999).en-US.srt", "Film (2000) {tmdb-7}")).toBe(
    "Film (2000) {tmdb-7}.en-US.srt",
  );
});

it.for([
  [],
  [old, old.replace("Previous (1999)", "Other (1999)")],
  [old, old.replace("Previous -", "Other -")],
  [old.replace("Season 01", "Season 02")],
  [old.replace("tvdb", "tmdb")],
  [old.replace("anime/", "unknown/")],
  [old.replace("Previous -", "../Previous -")],
  [old.replace("Previous -", String.raw`..\Previous -`)],
  ["anime/movies/Example {tmdb-1}/.."],
])(
  "rejects unsafe, inconsistent or ambiguous inventories (%#)",
  (inventory) => {
    expect(() => new LibraryAliases(inventory, ["anime"])).toThrow(Error);
  },
);
