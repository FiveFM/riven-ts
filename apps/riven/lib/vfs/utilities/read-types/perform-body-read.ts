import { benchmark } from "@repo/util-plugin-sdk/helpers/benchmark";

import Fuse from "@zkochan/fuse-native";
import assert from "node:assert";
import { Buffer } from "node:buffer";

import { logger } from "#utilities/logger/logger.ts";
import { FuseError } from "#vfs/errors/fuse-error.ts";
import { chunkCache } from "#vfs/utilities/chunk-cache.ts";
import { fetchDiscreteByteRange } from "#vfs/utilities/chunks/fetch-discrete-byte-range.ts";
import { waitForChunk } from "#vfs/utilities/chunks/wait-for-chunk.ts";
import { createStreamRequest } from "#vfs/utilities/requests/create-stream-request.ts";
import { seek } from "#vfs/utilities/seek.ts";
import { getVfsOperationContext } from "#vfs/utilities/vfs-operation-context.ts";

import type { ChunkMetadata } from "#vfs/schemas/chunk.schema.ts";

/**
 * Performs a body read for the given file descriptor and chunks.
 * This is used when there are missing chunks that need to be fetched
 * from the stream, which are then stitched together with any cached chunks.
 *
 * @param chunks The chunks that form the request
 * @returns The requests chunk data
 */
export async function performBodyRead(chunks: readonly ChunkMetadata[]) {
  const { fd, context } = getVfsOperationContext("read");
  const { fileHandleMetadata, currentStreamPosition, responsePromise } =
    context;

  assert.ok(
    fileHandleMetadata.type !== "subtitle",
    new FuseError(
      Fuse.EIO,
      "Body read should not be performed for subtitle files",
    ),
  );

  // Hold references across awaits. Other streams can evict any entry while we read.
  const parts = chunks.map((metadata) => ({
    metadata,
    buffer: chunkCache.get(metadata.cacheKey),
  }));
  const missing = parts.filter((part) => !part.buffer);

  if (!missing[0]) {
    throw new FuseError(Fuse.EIO, "No missing chunks calculated");
  }

  logger.silly(
    [
      `Cached chunks: ${
        parts
          .filter((part) => part.buffer)
          .map(({ metadata }) => metadata.rangeLabel)
          .join(", ") || "none"
      }`,
      `Missing chunks: ${missing.map(({ metadata }) => metadata.rangeLabel).join(", ")}`,
    ].join(" | "),
  );

  const [chunkAlignedStart] = missing[0].metadata.range;

  if (
    currentStreamPosition !== undefined &&
    currentStreamPosition !== chunkAlignedStart
  ) {
    seek(currentStreamPosition, chunkAlignedStart);
  }

  const streamReader =
    (await responsePromise) ??
    (await createStreamRequest(fileHandleMetadata.url, [
      chunkAlignedStart,
      undefined,
    ]));

  const { timeTaken, result } = await benchmark(async () => {
    const fetchedChunksMetadata: ChunkMetadata[] = [];

    let bytesFetched = 0;

    for (const part of missing) {
      const targetChunk = part.metadata;
      // A cached middle chunk leaves the stream behind the next missing range.
      const { chunk, fetchedFromCache } =
        part !== missing[0] &&
        context.currentStreamPosition !== targetChunk.range[0]
          ? {
              chunk: await fetchDiscreteByteRange(
                fileHandleMetadata,
                targetChunk.range,
                false,
              ),
              fetchedFromCache: false,
            }
          : await waitForChunk(streamReader.body, targetChunk);

      if (chunk.byteLength !== targetChunk.size) {
        throw new FuseError(Fuse.EIO, "Incomplete body chunk");
      }

      part.buffer = chunk;

      if (!fetchedFromCache) {
        logger.silly(`Fetched chunk ${targetChunk.rangeLabel}`);

        bytesFetched += chunk.byteLength;

        fetchedChunksMetadata.push(targetChunk);
      }

      chunkCache.set(targetChunk.cacheKey, chunk);
    }

    return {
      bytesFetched,
      fetchedChunksMetadata,
    };
  });

  const { bytesFetched, fetchedChunksMetadata } = result;

  if (fetchedChunksMetadata.length > 0) {
    const chunkLabels = fetchedChunksMetadata
      .map((chunk) => chunk.rangeLabel)
      .join(", ");

    logger.verbose(
      `Fetched ${bytesFetched.toString()} bytes from stream for chunks ${chunkLabels} in ${timeTaken.toFixed(2)}ms.`,
    );
  } else {
    const chunkLabels = chunks.map((chunk) => chunk.rangeLabel).join(", ");

    logger.silly(
      `Response was read from cache for fd ${fd.toString()} | chunks: ${chunkLabels} in ${timeTaken.toFixed(2)}ms.`,
    );
  }

  return Buffer.concat(
    parts.map(({ buffer }) => {
      assert.ok(buffer);

      return buffer;
    }),
  );
}
