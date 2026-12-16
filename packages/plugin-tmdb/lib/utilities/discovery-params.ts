import { MovieContentRating } from "@repo/util-plugin-sdk/dto/enums/content-ratings.enum";

import { z } from "zod";

import { discoverMovieQueryParamsSchema } from "../__generated__/zod/discoverMovieSchema.ts";
import { discoverTvQueryParamsSchema } from "../__generated__/zod/discoverTvSchema.ts";

import type { TmdbMediaType } from "../datasource/tmdb.datasource.ts";
import type { TmdbDiscoveryInput } from "../schema/inputs/tmdb-discovery.input.ts";

// TMDB silently ignores years outside this range.
const ReleaseDate = z.iso
  .date()
  .refine((date) => date >= "1800-01-01" && date <= "2099-12-31");

/** Map the shared controls to TMDB's movie and TV Discover endpoints. */
export function discoveryParams(
  type: TmdbMediaType,
  page: number,
  filters: TmdbDiscoveryInput,
) {
  const tv = type === "tv";
  const dateField = tv ? "first_air_date" : "primary_release_date";
  const sortBy = filters.sortBy.replace("primary_release_date", dateField);
  const params: Record<string, string> = {
    page: z.int().min(1).max(500).parse(page).toString(),
    sort_by: (tv
      ? discoverTvQueryParamsSchema
      : discoverMovieQueryParamsSchema
    ).shape.sort_by.parse(sortBy),
    include_adult: "false",
  };

  if (filters.releaseDateFrom) {
    params[`${dateField}.gte`] = ReleaseDate.parse(filters.releaseDateFrom);
  }

  if (filters.releaseDateTo) {
    params[`${dateField}.lte`] = ReleaseDate.parse(filters.releaseDateTo);
  }

  if (filters.language) {
    params["with_original_language"] = z
      .string()
      .regex(/^[a-z]{2}$/u)
      .parse(filters.language);
  }

  if (filters.genres?.length) {
    params["with_genres"] = z
      .array(z.int().positive())
      .max(32)
      .parse(filters.genres)
      .join("|");
  }

  if (!tv && filters.contentRatings?.length) {
    params["certification_country"] = "US";
    params["region"] = "US";
    params["certification"] = MovieContentRating.exclude(["unknown"])
      .array()
      .max(5)
      .parse(filters.contentRatings)
      .join("|")
      .toUpperCase();
  }

  for (const [name, range, limit] of [
    ["with_runtime", filters.runtime, 400],
    ["vote_average", filters.voteAverage, 10],
    ["vote_count", filters.voteCount, 1000],
  ] as const) {
    if (!range) {
      continue;
    }

    const value = z.number().min(0).max(limit);
    const [min, max] = z
      .tuple([value, value])
      .refine(([low, high]) => low <= high)
      .parse(range);

    // Slider endpoints denote no bound, particularly the 1,000+ vote bucket.
    if (min > 0) {
      params[`${name}.gte`] = min.toString();
    }

    if (max < limit) {
      params[`${name}.lte`] = max.toString();
    }
  }

  return params;
}
