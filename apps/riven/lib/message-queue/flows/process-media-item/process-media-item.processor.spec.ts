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

it("waits without scraping when the next search is not due yet", async ({
  em,
  createProcessorJob,
  processJob,
  indexedMovieContext: { indexedMovie },
  flowAddSpy,
}) => {
  const lastSearchAt = DateTime.utc().minus({ minutes: 10 });

  await em.nativeUpdate(
    MediaItem,
    { id: indexedMovie.id },
    {
      searchStartedAt: lastSearchAt.toJSDate(),
      scrapedAt: lastSearchAt.toJSDate(),
    },
  );

  const job = await createProcessorJob(indexedMovie, { step: "scrape" });
  const moveToDelayedSpy = vi.spyOn(job, "moveToDelayed");

  await expect(processJob(job)).rejects.toBeInstanceOf(DelayedError);

  expect(flowAddSpy).not.toHaveBeenCalled();
  expect(job.data.step).toBe("scrape");
  expect(moveToDelayedSpy).toHaveBeenCalledExactlyOnceWith(
    lastSearchAt.plus({ hours: 1 }).toMillis(),
    "token",
  );
});

it("fails without scraping an item whose search schedule has ended", async ({
  em,
  createProcessorJob,
  processJob,
  indexedMovieContext: { indexedMovie },
  flowAddSpy,
}) => {
  await em.nativeUpdate(
    MediaItem,
    { id: indexedMovie.id },
    {
      searchStartedAt: DateTime.utc().minus({ days: 30 }).toJSDate(),
      scrapedAt: DateTime.utc().minus({ days: 1 }).toJSDate(),
    },
  );

  const job = await createProcessorJob(indexedMovie, { step: "scrape" });

  await expect(processJob(job)).rejects.toThrow(
    new UnrecoverableError(
      `${indexedMovie.fullTitle} was not found within 30 days and will not be searched for again`,
    ),
  );

  expect(flowAddSpy).not.toHaveBeenCalled();
});

it("processes the missing parts of a partially completed show instead of the whole show", async ({
  spyOnAddBulk,
  createProcessorJob,
  processJob,
  seeders: { seedPartiallyCompletedShow },
  flowAddSpy,
}) => {
  const addBulkSpy = spyOnAddBulk().mockResolvedValue([]);
  const { show } = await seedPartiallyCompletedShow();
  const missingEpisodes = await show.getIncompleteEpisodes();

  expect(missingEpisodes).not.toHaveLength(0);

  const job = await createProcessorJob(show, { step: "scrape" });

  await expect(processJob(job)).resolves.toBeUndefined();

  expect(flowAddSpy).not.toHaveBeenCalled();
  expect(
    addBulkSpy.mock.calls.flatMap(([nodes]) =>
      nodes.map(
        ({ data }) => (data as ProcessMediaItemFlow["input"]).mediaItem.id,
      ),
    ),
  ).toStrictEqual(missingEpisodes.map(({ id }) => id));
});

it("finishes quietly when the item was completed while its next search was waiting", async ({
  createProcessorJob,
  processJob,
  completedMovieContext: { completedMovie },
  flowAddSpy,
}) => {
  const job = await createProcessorJob(completedMovie, { step: "scrape" });

  await expect(processJob(job)).resolves.toBeUndefined();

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

it.for(["scrape", undefined])(
  "waits for the next search when scraping failed (child ID: %s)",
  async (
    childJobId,
    {
      em,
      createProcessorJob,
      processJob,
      indexedMovieContext: { indexedMovie },
      flowAddSpy,
    },
  ) => {
    const lastSearchAt = DateTime.utc();

    await em.nativeUpdate(
      MediaItem,
      { id: indexedMovie.id },
      {
        searchStartedAt: lastSearchAt.toJSDate(),
        scrapedAt: lastSearchAt.toJSDate(),
      },
    );

    const job = await createProcessorJob(
      indexedMovie,
      { step: "validate-scrape", childJobId },
      { ignoredChildren: { "bull:scrape-item:scrape": "No streams" } },
    );
    const moveToDelayedSpy = vi.spyOn(job, "moveToDelayed");

    await expect(processJob(job)).rejects.toBeInstanceOf(DelayedError);

    expect(flowAddSpy).not.toHaveBeenCalled();
    expect(job.data.step).toBe("scrape");
    expect(moveToDelayedSpy).toHaveBeenCalledExactlyOnceWith(
      lastSearchAt.plus({ hours: 1 }).toMillis(),
      "token",
    );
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

it("waits for the next search after a failed download", async ({
  em,
  createProcessorJob,
  processJob,
  scrapedMovieContext: { scrapedMovie },
  flowAddSpy,
}) => {
  const lastSearchAt = DateTime.utc();

  await em.nativeUpdate(
    MediaItem,
    { id: scrapedMovie.id },
    {
      searchStartedAt: lastSearchAt.toJSDate(),
      scrapedAt: lastSearchAt.toJSDate(),
    },
  );

  const job = await createProcessorJob(
    scrapedMovie,
    { step: "validate-download", childJobId: "download" },
    { ignoredChildren: { "bull:download-item:download": "No valid torrent" } },
  );

  const moveToDelayedSpy = vi.spyOn(job, "moveToDelayed");

  await expect(processJob(job)).rejects.toBeInstanceOf(DelayedError);

  expect(flowAddSpy).not.toHaveBeenCalled();
  expect(job.data.step).toBe("scrape");
  expect(moveToDelayedSpy).toHaveBeenCalledExactlyOnceWith(
    lastSearchAt.plus({ hours: 1 }).toMillis(),
    "token",
  );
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
