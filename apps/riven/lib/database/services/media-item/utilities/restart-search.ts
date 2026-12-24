import {
  Episode,
  MediaItem,
  Season,
  Show,
} from "@repo/util-plugin-sdk/dto/entities";

import type { EntityManager } from "@mikro-orm/core";
import type { UUID } from "node:crypto";

async function getAncestors(item: MediaItem) {
  if (item instanceof Episode) {
    return [await item.season.loadOrFail(), await item.show.loadOrFail()];
  }

  if (item instanceof Season) {
    return [await item.show.loadOrFail()];
  }

  return [];
}

async function getDescendants(item: MediaItem) {
  if (item instanceof Show) {
    return [
      ...(await item.seasons.loadItems()),
      ...(await item.episodes.loadItems()),
    ];
  }

  if (item instanceof Season) {
    return item.episodes.loadItems();
  }

  return [];
}

/**
 * Starts a new search schedule for an item and any missing parts of it.
 *
 * Unlike resetting an item, this keeps every file and stream that was already found.
 */
export async function restartSearch(em: EntityManager, id: UUID) {
  const item = await em.getRepository(MediaItem).findOneOrFail(id);

  const restartedItems = [item, ...(await getDescendants(item))].filter(
    ({ isRequested, state }) => isRequested && state !== "completed",
  );

  for (const restartedItem of restartedItems) {
    restartedItem.searchStartedAt = null;
    restartedItem.scrapedAt = null;
    restartedItem.failedScrapeAttempts = 0;

    if (restartedItem.state === "failed") {
      restartedItem.state = "indexed";
    }
  }

  if (restartedItems.length > 0) {
    // A failed parent would otherwise stay failed, which stops all of its parts from being processed
    for (const ancestor of await getAncestors(item)) {
      if (ancestor.state === "failed") {
        ancestor.state = "indexed";
      }
    }
  }

  return { item, restartedItems };
}
