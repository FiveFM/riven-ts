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

it("requires at least one season for a show", () => {
  expect(
    RequestShowFormSchema.safeParse({ requestedSeasons: {} }).success,
  ).toBe(false);
  expect(
    RequestShowFormSchema.safeParse({ requestedSeasons: { 1: false } }).success,
  ).toBe(false);
  expect(RequestShowFormSchema.safeParse({}).success).toBe(false);
  expect(
    RequestShowFormSchema.safeParse({ requestedSeasons: { 0: true } }).success,
  ).toBe(true);
});

it.each(["", "abc", "-1", "1.5", "00", "1e2", "2147483648"])(
  "rejects invalid season key %j",
  (key) => {
    expect(
      RequestShowFormSchema.safeParse({ requestedSeasons: { [key]: true } })
        .success,
    ).toBe(false);
  },
);
