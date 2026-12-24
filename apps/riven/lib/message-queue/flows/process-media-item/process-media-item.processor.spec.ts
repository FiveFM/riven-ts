import { MediaItem } from "@repo/util-plugin-sdk/dto/entities";

import { DelayedError, UnrecoverableError, WaitingChildrenError } from "bullmq";
import { DateTime } from "luxon";
import { randomUUID } from "node:crypto";
import { expect, vi } from "vitest";

import { it as baseIt } from "#__tests__/test-context.ts";
import { flow } from "#message-queue/flows/producer.ts";

import { processMediaItemProcessor } from "./process-media-item.processor.ts";

import type { ProcessMediaItemFlow } from "./process-media-item.schema.ts";
import type { FlowJob } from "bullmq";

const enqueuedQueues = (spy: { mock: { calls: [FlowJob, ...unknown[]][] } }) =>
  spy.mock.calls.map(([node]) => node.queueName);

const it = baseIt
  .extend("spyOnAddBulk", () => () => vi.spyOn(flow, "addBulk"))
  .extend(
    "processJob",
    ({ mockFlowProcessorContext, mockSentryScope }) =>
      async (job: Parameters<typeof processMediaItemProcessor>[0]["job"]) =>
        processMediaItemProcessor(
          { job, token: "token", scope: mockSentryScope },
          mockFlowProcessorContext,
        ),
  )
  .extend("childJob", async ({ createMockJob, flowAddSpy }) => {
    const child = await createMockJob({});

    flowAddSpy.mockResolvedValue({ job: child });

    return child;
  })
  .extend(
    "createProcessorJob",
    ({ createMockJob }) =>
      async (
        item: Pick<MediaItem, "id" | "type" | "fullTitle">,
        data: Partial<ProcessMediaItemFlow["input"]>,
        {
          ignoredChildren = {},
          hasPendingChildren = false,
        }: {
          ignoredChildren?: Record<string, string>;
          hasPendingChildren?: boolean;
        } = {},
      ) => {
        const job = await createMockJob<ProcessMediaItemFlow["input"]>({
          step: "scrape",
          isRootItem: true,
          mediaItem: {
            id: item.id,
            type: item.type,
            fullTitle: item.fullTitle,
          },
          ...data,
        });

        vi.spyOn(job, "updateData").mockImplementation(async (newData) => {
          job.data = newData;

          return Promise.resolve();
        });
        vi.spyOn(job, "moveToWaitingChildren").mockResolvedValue(
          hasPendingChildren,
        );
        vi.spyOn(job, "getIgnoredChildrenFailures").mockResolvedValue(
          ignoredChildren,
        );
        vi.spyOn(job, "moveToDelayed").mockResolvedValue();

        return job;
      },
  );

it("enqueues the item for scraping and waits for the scrape to finish", async ({
  childJob,
  createProcessorJob,
  processJob,
  indexedMovieContext: { indexedMovie },
  flowAddSpy,
}) => {
  const job = await createProcessorJob(
    indexedMovie,
    { step: "scrape" },
    { hasPendingChildren: true },
  );

  await expect(processJob(job)).rejects.toBeInstanceOf(WaitingChildrenError);

  expect(enqueuedQueues(flowAddSpy)).toStrictEqual(["scrape-item"]);
  expect(flowAddSpy).toHaveBeenCalledWith(
    expect.objectContaining({
      data: { id: indexedMovie.id },
      opts: expect.objectContaining({
        parent: { id: job.id, queue: job.queueQualifiedName },
      }),
    }),
  );
  expect(job.data.step).toBe("validate-scrape");
  expect(job.data.childJobId).toBe(childJob.id);
});

it("fails without scraping an item that has exhausted its scrape attempts", async ({
  em,
  createProcessorJob,
  processJob,
  overrideRuntimeSettings,
  indexedMovieContext: { indexedMovie },
  flowAddSpy,
}) => {
  overrideRuntimeSettings({
    general: { scraping: { maximumFailedAttempts: 3 } },
  });

  // Bypasses the subscribers, so the item remains scrapable
  await em.nativeUpdate(
    MediaItem,
    { id: indexedMovie.id },
    { failedScrapeAttempts: 3 },
  );

  const job = await createProcessorJob(
    indexedMovie,
    { step: "scrape" },
    { hasPendingChildren: true },
  );

  await expect(processJob(job)).rejects.toThrow(
    new UnrecoverableError(
      `${indexedMovie.fullTitle} has exhausted all scrape attempts and cannot be scraped again`,
    ),
  );

  expect(flowAddSpy).not.toHaveBeenCalled();
});

it("enqueues the item for downloading after a successful scrape", async ({
  childJob,
  createProcessorJob,
  processJob,
  scrapedMovieContext: { scrapedMovie },
  flowAddSpy,
}) => {
  const job = await createProcessorJob(
    scrapedMovie,
    { step: "validate-scrape" },
    { hasPendingChildren: true },
  );

  await expect(processJob(job)).rejects.toBeInstanceOf(WaitingChildrenError);

  expect(enqueuedQueues(flowAddSpy)).toStrictEqual(["download-item"]);
  expect(job.data.step).toBe("validate-download");
  expect(job.data.childJobId).toBe(childJob.id);
});

it.for([
  {
    isRootItem: true,
    childJobId: "scrape",
    error: "failed to scrape after all attempts",
  },
  { isRootItem: false, childJobId: undefined, error: "failed to scrape" },
])(
  "fails when scraping failed (root item: $isRootItem)",
  async (
    { isRootItem, childJobId, error },
    {
      createProcessorJob,
      processJob,
      indexedMovieContext: { indexedMovie },
      flowAddSpy,
    },
  ) => {
    const job = await createProcessorJob(
      indexedMovie,
      { step: "validate-scrape", isRootItem, childJobId },
      { ignoredChildren: { "bull:scrape-item:scrape": "No streams" } },
    );

    await expect(processJob(job)).rejects.toThrow(
      new UnrecoverableError(`${indexedMovie.fullTitle} ${error}`),
    );

    expect(flowAddSpy).not.toHaveBeenCalled();
  },
);

it.for(["new-scrape", undefined])(
  "retries the download after a successful re-scrape despite the previous download failure (child ID: %s)",
  async (
    childJobId,
    {
      childJob,
      createProcessorJob,
      processJob,
      scrapedMovieContext: { scrapedMovie },
      flowAddSpy,
    },
  ) => {
    const job = await createProcessorJob(
      scrapedMovie,
      { step: "validate-scrape", childJobId },
      {
        ignoredChildren: {
          "bull:download-item:old-download": "No valid torrent",
        },
        hasPendingChildren: true,
      },
    );

    await expect(processJob(job)).rejects.toBeInstanceOf(WaitingChildrenError);

    expect(enqueuedQueues(flowAddSpy)).toStrictEqual(["download-item"]);
    expect(job.data.childJobId).toBe(childJob.id);
  },
);

it("completes a successful download retry despite the previous download failure", async ({
  createProcessorJob,
  processJob,
  completedMovieContext: { completedMovie },
  services,
}) => {
  vi.spyOn(
    services.postProcessingService,
    "itemRequiresPostProcessing",
  ).mockReturnValue(false);

  const job = await createProcessorJob(
    completedMovie,
    { step: "validate-download", childJobId: "new-download" },
    {
      ignoredChildren: {
        "bull:download-item:old-download": "No valid torrent",
      },
    },
  );

  await expect(processJob(job)).resolves.toBeUndefined();

  expect(job.data.step).toBe("complete");
});

it("schedules another scrape 30 minutes after a failed download", async ({
  createProcessorJob,
  processJob,
  scrapedMovieContext: { scrapedMovie },
}) => {
  vi.useFakeTimers({
    now: DateTime.utc().startOf("minute").toJSDate(),
    toFake: ["Date"],
  });

  const job = await createProcessorJob(
    scrapedMovie,
    { step: "validate-download", childJobId: "download" },
    { ignoredChildren: { "bull:download-item:download": "No valid torrent" } },
  );

  const moveToDelayedSpy = vi.spyOn(job, "moveToDelayed");

  await expect(processJob(job)).rejects.toBeInstanceOf(DelayedError);

  expect(job.data.step).toBe("scrape");
  expect(moveToDelayedSpy).toHaveBeenCalledExactlyOnceWith(
    DateTime.utc().plus({ minutes: 30 }).toMillis(),
    "token",
  );

  vi.useRealTimers();
});

it.for([
  { requiresPostProcessing: true, enqueued: ["post-process-media-item"] },
  { requiresPostProcessing: false, enqueued: [] },
])(
  "completes a downloaded item (requires post-processing: $requiresPostProcessing)",
  async (
    { requiresPostProcessing, enqueued },
    {
      spyOnAddBulk,
      createProcessorJob,
      processJob,
      services,
      completedMovieContext: { completedMovie },
    },
  ) => {
    const addBulkSpy = spyOnAddBulk().mockResolvedValue([]);

    vi.spyOn(
      services.postProcessingService,
      "itemRequiresPostProcessing",
    ).mockReturnValue(requiresPostProcessing);

    const job = await createProcessorJob(completedMovie, {
      step: "validate-download",
    });

    await expect(processJob(job)).resolves.toBeUndefined();

    expect(job.data.step).toBe("complete");
    expect(
      addBulkSpy.mock.calls.flatMap(([nodes]) =>
        nodes.map(({ queueName }) => queueName),
      ),
    ).toStrictEqual(enqueued);
  },
);

it("fails when the item has not been downloaded after processing", async ({
  createProcessorJob,
  processJob,
  scrapedMovieContext: { scrapedMovie },
}) => {
  const job = await createProcessorJob(scrapedMovie, { step: "complete" });

  await expect(processJob(job)).rejects.toThrow(
    new UnrecoverableError(
      `Processing of ${scrapedMovie.fullTitle} did not complete successfully. Final state: scraped`,
    ),
  );
});

it("fails when the item does not exist", async ({
  createProcessorJob,
  processJob,
}) => {
  const id = randomUUID();
  const job = await createProcessorJob(
    { id, type: "movie", fullTitle: "Missing Movie" },
    { step: "scrape" },
  );

  await expect(processJob(job)).rejects.toThrow(
    new UnrecoverableError(`Media item with ID ${id} not found`),
  );
});
