import { services } from "#database/database.ts";

import { enqueueProcessMediaItem } from "./enqueue-process-media-item.ts";

import type { UUID } from "node:crypto";

/**
 * Enqueues the missing seasons and episodes of a show or season, each with its own search schedule.
 *
 * Movies and episodes have no parts, so nothing is enqueued for them.
 */
export async function enqueueIncompleteItems(id: UUID) {
  const itemsToProcess =
    await services.downloaderService.getFanOutDownloadItems(id);

  for (const item of itemsToProcess) {
    await enqueueProcessMediaItem(
      { id: item.id },
      {
        // Insert at the front of the queue to process
        // the fanned-out items after the parent item
        lifo: true,
      },
    );
  }
}
