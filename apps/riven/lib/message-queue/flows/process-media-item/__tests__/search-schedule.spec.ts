import { MediaItem } from "@repo/util-plugin-sdk/dto/entities";

import { DelayedError, UnrecoverableError, WaitingChildrenError } from "bullmq";
import { DateTime } from "luxon";
import { expect, vi } from "vitest";

import { it as baseIt } from "#__tests__/test-context.ts";

import { processMediaItemProcessor } from "../process-media-item.processor.ts";

import type { ProcessMediaItemFlow } from "../process-media-item.schema.ts";

const startedAt = DateTime.fromISO("2026-01-01T00:00:00Z", { zone: "utc" });

const it = baseIt
  .extend("clock", ({}, { onCleanup }) => {
    let now = startedAt;

    vi.useFakeTimers({ now: now.toJSDate(), toFake: ["Date"] });

    onCleanup(() => {
      vi.useRealTimers();
    });

    return {
      now: () => now,
      set: (time: DateTime) => {
        now = time;

        vi.setSystemTime(time.toJSDate());
      },
    };
  })
  /**
   * Processes a brand-new job up to the point where it searches, waits or gives up,
   * which is what happens after a restart when nothing is left in the queue.
   */
  .extend(
    "startFreshJob",
    ({
      createMockJob,
      mockFlowProcessorContext,
      mockSentryScope,
      flowAddSpy,
    }) =>
      async ({ id, type, fullTitle }: MediaItem) => {
        flowAddSpy.mockResolvedValue({ job: { id: "scrape" } } as never);

        const job = await createMockJob<ProcessMediaItemFlow["input"]>({
          step: "scrape",
          mediaItem: { id, type, fullTitle },
        });

        vi.spyOn(job, "updateData").mockResolvedValue();
        vi.spyOn(job, "moveToWaitingChildren").mockResolvedValue(true);

        const moveToDelayed = vi
          .spyOn(job, "moveToDelayed")
          .mockResolvedValue();

        try {
          await processMediaItemProcessor(
            { job, token: "token", scope: mockSentryScope },
            mockFlowProcessorContext,
          );

          return { outcome: "finished" } as const;
        } catch (error) {
          if (error instanceof WaitingChildrenError) {
            return { outcome: "searched" } as const;
          }

          if (error instanceof DelayedError) {
            const [timestamp] = moveToDelayed.mock.lastCall ?? [];

            expect.assert(timestamp);

            return { outcome: "waiting", until: timestamp } as const;
          }

          if (error instanceof UnrecoverableError) {
            return { outcome: "gave up" } as const;
          }

          throw error;
        }
      },
  );

it("searches once when Riven restarts every minute for an hour", async ({
  clock,
  startFreshJob,
  indexedMovieContext: { indexedMovie },
}) => {
  const outcomes: string[] = [];

  for (let restart = 0; restart < 60; restart++) {
    const { outcome } = await startFreshJob(indexedMovie);

    outcomes.push(outcome);
    clock.set(clock.now().plus({ minutes: 1 }));
  }

  expect(outcomes).toStrictEqual([
    "searched",
    ...Array.from({ length: 59 }, () => "waiting"),
  ]);
});

it("searches at most 71 times when Riven keeps restarting until it gives up", async ({
  clock,
  orm,
  startFreshJob,
  indexedMovieContext: { indexedMovie },
}) => {
  const searchAges: number[] = [];

  // Restarts every 30 minutes, for longer than the schedule lasts
  while (clock.now() < startedAt.plus({ days: 40 })) {
    const { outcome } = await startFreshJob(indexedMovie);

    if (outcome === "searched") {
      searchAges.push(clock.now().diff(startedAt).as("hours"));
    }

    clock.set(clock.now().plus({ minutes: 30 }));
  }

  expect(searchAges.filter((age) => age < 24)).toHaveLength(24);
  expect(searchAges.filter((age) => age >= 24 && age < 7 * 24)).toHaveLength(
    24,
  );
  expect(searchAges.filter((age) => age >= 7 * 24)).toHaveLength(23);
  expect(searchAges).toHaveLength(71);

  await expect(
    orm.em.fork().findOneOrFail(MediaItem, indexedMovie.id),
  ).resolves.toMatchObject({ state: "failed" });
}, 120_000);

it("follows the same schedule when Riven never restarts", async ({
  clock,
  startFreshJob,
  indexedMovieContext: { indexedMovie },
}) => {
  let searches = 0;
  let result = await startFreshJob(indexedMovie);

  while (result.outcome !== "gave up") {
    if (result.outcome === "waiting") {
      clock.set(DateTime.fromMillis(result.until, { zone: "utc" }));
    } else {
      searches += 1;
    }

    // The job waits until exactly when the next search is due, except for the very last wait
    if (searches === 71) {
      clock.set(startedAt.plus({ days: 30 }));
    }

    result = await startFreshJob(indexedMovie);
  }

  expect(searches).toBe(71);
});
