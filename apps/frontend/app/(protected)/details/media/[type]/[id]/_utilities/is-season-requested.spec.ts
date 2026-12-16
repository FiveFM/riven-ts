import { expect, it } from "vitest";

import { isSeasonRequested } from "./is-season-requested.ts";

it("keeps explicitly requested seasons selected before indexing", () => {
  const request = { seasons: [1, 2, 3] };

  expect(isSeasonRequested(request, 3)).toBe(true);
  expect(isSeasonRequested(request, 4)).toBe(false);
  expect(isSeasonRequested(request, 0)).toBe(false);
  expect(isSeasonRequested({ seasons: [0] }, 0)).toBe(true);
});

it("distinguishes all regular seasons from a missing or empty request", () => {
  expect(isSeasonRequested({ seasons: null }, 3)).toBe(true);
  expect(isSeasonRequested({ seasons: null }, 0)).toBe(false);
  expect(isSeasonRequested({ seasons: [] }, 3)).toBe(false);
  expect(isSeasonRequested(null, 3)).toBe(false);
  expect(isSeasonRequested(undefined, 3)).toBe(false);
});
