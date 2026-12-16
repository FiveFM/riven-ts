import { expect, it } from "vitest";
import { ZodError } from "zod";

import { discoveryParams } from "./discovery-params.ts";

it.each(["movie", "tv"] as const)(
  "validates %s discovery dates before TMDB can ignore them",
  (type) => {
    const valid = {
      sortBy: "popularity.desc",
      releaseDateFrom: "1800-01-01",
      releaseDateTo: "2099-12-31",
    };

    expect(() => discoveryParams(type, 1, valid)).not.toThrow();
    expect(() =>
      discoveryParams(type, 1, { ...valid, releaseDateFrom: "1799-12-31" }),
    ).toThrow(ZodError);
    expect(() =>
      discoveryParams(type, 1, { ...valid, releaseDateTo: "2100-01-01" }),
    ).toThrow(ZodError);
  },
);
