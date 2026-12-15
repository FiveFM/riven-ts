import { expect, it } from "vitest";

import { PathInfo } from "./path-info.schema.ts";

it.for([10, 99, 100, 101, 1000])("parses episode %i in full", (episode) => {
  const parsed = PathInfo.parse(
    `/shows/Example (2020) {tvdb-20}/Season 01/Example s01e${episode.toString()}.mkv`,
  );

  expect(parsed.episode).toBe(episode);
});
