import { expect, it } from "vitest";

import {
  RequestShowFormSchema,
  selectedSeasonNumbers,
} from "./request-show.form-schema.ts";

it("includes only selected seasons, including specials", () => {
  expect(
    selectedSeasonNumbers({ 0: true, 1: false, 2: true, 3: undefined }),
  ).toStrictEqual([0, 2]);
});

it("rejects empty show selections while preserving movie requests", () => {
  expect(
    RequestShowFormSchema.safeParse({ requestedSeasons: {} }).success,
  ).toBe(false);
  expect(
    RequestShowFormSchema.safeParse({ requestedSeasons: { 1: false } }).success,
  ).toBe(false);
  expect(RequestShowFormSchema.safeParse({}).success).toBe(true);
});
