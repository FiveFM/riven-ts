import { MediaEntry, Movie } from "@repo/util-plugin-sdk/dto/entities";

import { gql } from "@apollo/client";
import { DateTime, Duration } from "luxon";
import { expect } from "vitest";

import { it } from "#__tests__/test-context.ts";
import { createQueue } from "#message-queue/utilities/create-queue.ts";

import type {
  MediaItemResolverSpecGetProcessingQuery,
  MediaItemResolverSpecGetProcessingQueryVariables,
  MediaItemResolverSpecResetMutation,
  MediaItemResolverSpecResetMutationVariables,
  MediaItemResolverSpecRetryMutation,
  MediaItemResolverSpecRetryMutationVariables,
} from "./processing.spec.typegen.ts";
import type { TypedDocumentNode } from "@apollo/client";

const GET_PROCESSING: TypedDocumentNode<
  MediaItemResolverSpecGetProcessingQuery,
  MediaItemResolverSpecGetProcessingQueryVariables
> = gql`
  query MediaItemResolverSpecGetProcessing($id: ID!) {
    mediaItemById(id: $id) {
      ... on MediaItem {
        processorJobId
        nextScrapeAttemptAt
      }
    }
  }
`;

const RESET_MEDIA_ITEM: TypedDocumentNode<
  MediaItemResolverSpecResetMutation,
  MediaItemResolverSpecResetMutationVariables
> = gql`
  mutation MediaItemResolverSpecReset($mediaItemId: ID!) {
    resetMediaItem(mediaItemId: $mediaItemId) {
      ... on MediaItem {
        id
      }
    }
  }
`;

const RETRY_MEDIA_ITEM: TypedDocumentNode<
  MediaItemResolverSpecRetryMutation,
  MediaItemResolverSpecRetryMutationVariables
> = gql`
  mutation MediaItemResolverSpecRetry($mediaItemId: ID!) {
    retryMediaItem(mediaItemId: $mediaItemId) {
      ... on MediaItem {
        id
        state
      }
    }
  }
`;

it("resetMediaItem removes the item's streams and files and enqueues it for processing", async ({
  em,
  gqlContext,
  gqlServer,
  completedMovieContext: { completedMovie },
}) => {
  createQueue("process-media-item");

  const { body } = await gqlServer.executeOperation<
    MediaItemResolverSpecResetMutation,
    MediaItemResolverSpecResetMutationVariables
  >(
    {
      query: RESET_MEDIA_ITEM,
      variables: { mediaItemId: completedMovie.id },
    },
    { contextValue: gqlContext },
  );

  expect.assert(body.kind === "single");
  expect(body.singleResult.errors).toBeUndefined();
  expect(body.singleResult.data?.resetMediaItem).toStrictEqual([
    expect.objectContaining({ id: completedMovie.id }),
  ]);

  const fork = em.fork();
  const movie = await fork.findOneOrFail(Movie, completedMovie.id, {
    populate: ["streams"],
  });

  expect(movie.activeStream).toBeNull();
  expect(movie.streams).toHaveLength(0);

  await expect(
    fork.count(MediaEntry, { mediaItem: completedMovie.id }),
  ).resolves.toBe(0);

  const { body: processingBody } = await gqlServer.executeOperation<
    MediaItemResolverSpecGetProcessingQuery,
    MediaItemResolverSpecGetProcessingQueryVariables
  >(
    { query: GET_PROCESSING, variables: { id: completedMovie.id } },
    { contextValue: gqlContext },
  );

  expect.assert(processingBody.kind === "single");
  expect(processingBody.singleResult.errors).toBeUndefined();
  expect(processingBody.singleResult.data?.mediaItemById).toMatchObject({
    processorJobId: expect.any(String),
  });
});

it("processing fields are empty when the item is not being processed", async ({
  gqlContext,
  gqlServer,
  indexedMovieContext: { indexedMovie },
}) => {
  createQueue("process-media-item");

  const { body } = await gqlServer.executeOperation<
    MediaItemResolverSpecGetProcessingQuery,
    MediaItemResolverSpecGetProcessingQueryVariables
  >(
    { query: GET_PROCESSING, variables: { id: indexedMovie.id } },
    { contextValue: gqlContext },
  );

  expect.assert(body.kind === "single");
  expect(body.singleResult.errors).toBeUndefined();
  expect({ ...body.singleResult.data?.mediaItemById }).toStrictEqual({
    processorJobId: null,
    nextScrapeAttemptAt: null,
  });
});

it("processing fields resolve the processor job and when the item is next searched for", async ({
  em,
  gqlContext,
  gqlServer,
  indexedMovieContext: { indexedMovie },
}) => {
  createQueue("process-media-item");

  const { flow } = await import("#message-queue/flows/producer.ts");
  const lastSearchAt = DateTime.utc().startOf("second");

  await em.nativeUpdate(
    Movie,
    { id: indexedMovie.id },
    {
      searchStartedAt: lastSearchAt.toJSDate(),
      scrapedAt: lastSearchAt.toJSDate(),
    },
  );

  const { job } = await flow.add({
    name: "process",
    queueName: "process-media-item",
    opts: {
      deduplication: { id: `process-movie-${indexedMovie.id}` },
    },
  });

  const { body } = await gqlServer.executeOperation<
    MediaItemResolverSpecGetProcessingQuery,
    MediaItemResolverSpecGetProcessingQueryVariables
  >(
    { query: GET_PROCESSING, variables: { id: indexedMovie.id } },
    { contextValue: gqlContext },
  );

  expect.assert(body.kind === "single");
  expect(body.singleResult.errors).toBeUndefined();
  expect({ ...body.singleResult.data?.mediaItemById }).toStrictEqual({
    processorJobId: job.id,
    nextScrapeAttemptAt: lastSearchAt
      .plus({ hours: 1 })
      .toJSDate()
      .toISOString(),
  });
});

it("retryMediaItem searches for a failed item again without waiting for its old job", async ({
  em,
  gqlContext,
  gqlServer,
  indexedMovieContext: { indexedMovie },
}) => {
  const queue = createQueue("process-media-item");
  const { flow } = await import("#message-queue/flows/producer.ts");
  const deduplicationId = `process-movie-${indexedMovie.id}`;

  await em.nativeUpdate(
    Movie,
    { id: indexedMovie.id },
    {
      state: "failed",
      searchStartedAt: DateTime.utc().minus({ days: 31 }).toJSDate(),
      scrapedAt: DateTime.utc().minus({ days: 1 }).toJSDate(),
    },
  );

  const { job: oldJob } = await flow.add({
    name: "process",
    queueName: "process-media-item",
    opts: {
      delay: Duration.fromObject({ days: 1 }).toMillis(),
      deduplication: { id: deduplicationId },
    },
  });

  const { body } = await gqlServer.executeOperation<
    MediaItemResolverSpecRetryMutation,
    MediaItemResolverSpecRetryMutationVariables
  >(
    { query: RETRY_MEDIA_ITEM, variables: { mediaItemId: indexedMovie.id } },
    { contextValue: gqlContext },
  );

  expect.assert(body.kind === "single");
  expect(body.singleResult.errors).toBeUndefined();
  expect(body.singleResult.data?.retryMediaItem).toMatchObject({
    id: indexedMovie.id,
    state: "indexed",
  });

  const jobId = await queue.getDeduplicationJobId(deduplicationId);

  expect(jobId).toStrictEqual(expect.any(String));
  expect(jobId).not.toBe(oldJob.id);
});
