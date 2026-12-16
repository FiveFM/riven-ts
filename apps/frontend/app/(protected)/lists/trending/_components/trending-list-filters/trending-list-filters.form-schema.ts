import { MediaItemContentRating } from "@repo/util-plugin-sdk/dto/enums/content-ratings.enum";

import z from "zod";

// TMDB silently ignores years outside this range.
const ReleaseDate = z.iso
  .date()
  .refine((date) => date >= "1800-01-01" && date <= "2099-12-31")
  .or(z.literal(""));

const IntRange = z
  .tuple([z.int().nonnegative(), z.int().nonnegative()])
  .refine(([min, max]) => min <= max, {
    message: "Minimum value must be less than or equal to maximum value",
  });

const FloatRange = z
  .tuple([z.number().nonnegative(), z.number().nonnegative()])
  .refine(([min, max]) => min <= max, {
    message: "Minimum value must be less than or equal to maximum value",
  });

export const TrendingListFiltersFormSchema = z
  .object({
    contentRatings: z.partialRecord(MediaItemContentRating, z.boolean()),
    genres: z.record(z.int(), z.boolean()),
    language: z.string(),
    releaseDateFrom: ReleaseDate,
    releaseDateTo: ReleaseDate,
    runtime: IntRange,
    voteAverage: FloatRange,
    voteCount: IntRange,
  })
  .refine(
    ({ releaseDateFrom, releaseDateTo }) =>
      !releaseDateFrom || !releaseDateTo || releaseDateFrom <= releaseDateTo,
    {
      path: ["releaseDateTo"],
      message: "The end date must follow the start date.",
    },
  );

export type TrendingListFiltersFormValues = z.infer<
  typeof TrendingListFiltersFormSchema
>;
