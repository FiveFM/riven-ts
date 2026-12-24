import { DateTime } from "luxon";
import { expect, vi } from "vitest";

import { it as baseIt } from "#__tests__/test-context.ts";

import { getNextSearchAt } from "./get-next-search-at.ts";

const startedAt = DateTime.fromISO("2026-01-01T00:00:00Z", { zone: "utc" });

const it = baseIt.extend("setNow", ({}, { onCleanup }) => {
  onCleanup(() => {
    vi.useRealTimers();
  });

  return (now: DateTime) => {
    vi.useFakeTimers({ now: now.toJSDate(), toFake: ["Date"] });
  };
});

it("searches straight away for an item that was never searched for", ({
  setNow,
}) => {
  setNow(startedAt);

  expect(
    getNextSearchAt({ searchStartedAt: null, scrapedAt: null }),
  ).toStrictEqual(startedAt);
});

it("searches straight away for an item that was last searched for before schedules existed", ({
  setNow,
}) => {
  setNow(startedAt);

  expect(
    getNextSearchAt({
      searchStartedAt: null,
      scrapedAt: startedAt.minus({ minutes: 1 }).toJSDate(),
    }),
  ).toStrictEqual(startedAt);
});

it.for([
  { age: { hours: 0 }, wait: { hours: 1 } },
  { age: { hours: 23 }, wait: { hours: 1 } },
  { age: { hours: 24 }, wait: { hours: 6 } },
  { age: { days: 6, hours: 23 }, wait: { hours: 6 } },
  { age: { days: 7 }, wait: { days: 1 } },
  { age: { days: 28 }, wait: { days: 1 } },
])("waits $wait after a search at age $age", ({ age, wait }, { setNow }) => {
  const scrapedAt = startedAt.plus(age);

  setNow(scrapedAt);

  expect(
    getNextSearchAt({
      searchStartedAt: startedAt.toJSDate(),
      scrapedAt: scrapedAt.toJSDate(),
    }),
  ).toStrictEqual(scrapedAt.plus(wait));
});

it.for([
  { reason: "the next search would be too late", now: { days: 29 } },
  { reason: "Riven was offline until then", now: { days: 31 } },
])("stops after 30 days because $reason", ({ now }, { setNow }) => {
  setNow(startedAt.plus(now));

  expect(
    getNextSearchAt({
      searchStartedAt: startedAt.toJSDate(),
      scrapedAt: startedAt.plus({ days: 29 }).toJSDate(),
    }),
  ).toBeNull();
});
