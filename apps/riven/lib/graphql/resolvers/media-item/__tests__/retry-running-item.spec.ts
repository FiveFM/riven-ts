import { gql } from "@apollo/client";
import { expect, vi } from "vitest";

import { it } from "#__tests__/test-context.ts";
import { enqueueProcessMediaItem } from "#message-queue/flows/process-media-item/enqueue-process-media-item.ts";
import { processMediaItemProcessor } from "#message-queue/flows/process-media-item/process-media-item.processor.ts";
import { ProcessMediaItemFlow } from "#message-queue/flows/process-media-item/process-media-item.schema.ts";
import { scrapeItemProcessor } from "#message-queue/flows/process-media-item/steps/scrape/scrape-item.processor.ts";
import { ScrapeItemFlow } from "#message-queue/flows/process-media-item/steps/scrape/scrape-item.schema.ts";
import { ParseScrapeResultsSandboxedJob } from "#message-queue/sandboxed-jobs/jobs/parse-scrape-results/parse-scrape-results.schema.ts";

import type {
  MediaItemResolverSpecRetryRunningMutation,
  MediaItemResolverSpecRetryRunningMutationVariables,
} from "./retry-running-item.spec.typegen.ts";
import type { TypedDocumentNode } from "@apollo/client";

type SearchResult = ParseScrapeResultsSandboxedJob["output"];

const RETRY_MEDIA_ITEM: TypedDocumentNode<
  MediaItemResolverSpecRetryRunningMutation,
  MediaItemResolverSpecRetryRunningMutationVariables
> = gql`
  mutation MediaItemResolverSpecRetryRunning($mediaItemId: ID!) {
    retryMediaItem(mediaItemId: $mediaItemId) {
      ... on MediaItem {
        id
      }
    }
  }
`;

it("retryMediaItem gives the new search to the new job when a search is already running", async ({
  createFlowWorker,
  gqlContext,
  gqlServer,
  indexedMovieContext: { indexedMovie },
}) => {
  const finishSearches = Promise.withResolvers<SearchResult>();
  const search = vi.fn<() => Promise<SearchResult>>(
    async () => finishSearches.promise,
  );

  createFlowWorker(ParseScrapeResultsSandboxedJob, search);
  createFlowWorker(ScrapeItemFlow, scrapeItemProcessor);

  const { queue, worker } = createFlowWorker(
    ProcessMediaItemFlow,
    processMediaItemProcessor,
  );

  await enqueueProcessMediaItem({ id: indexedMovie.id });

  await vi.waitFor(() => {
    expect(search).toHaveBeenCalledOnce();
  });

  // The old job must not run again while it's being removed, as it would use up the restarted search
  const startedJobIds = new Set<string | undefined>();

  worker.on("active", ({ id }) => {
    startedJobIds.add(id);
  });

  const { body } = await gqlServer.executeOperation<
    MediaItemResolverSpecRetryRunningMutation,
    MediaItemResolverSpecRetryRunningMutationVariables
  >(
    { query: RETRY_MEDIA_ITEM, variables: { mediaItemId: indexedMovie.id } },
    { contextValue: gqlContext },
  );

  expect.assert(body.kind === "single");
  expect(body.singleResult.errors).toBeUndefined();

  // Without its own search, the new job would be delayed until the next one is due
  await vi.waitFor(async () => {
    await expect(queue.getWaitingChildrenCount()).resolves.toBe(1);
  });

  const newJobId = await queue.getDeduplicationJobId(
    `process-movie-${indexedMovie.id}`,
  );

  expect([...startedJobIds]).toStrictEqual([newJobId]);
  expect(search).toHaveBeenCalledTimes(2);

  finishSearches.resolve({ id: indexedMovie.id, results: {} });
});
