import { addBlacklistRecords } from "./add-blacklist-records.ts";
import { findCommonBlacklistItems } from "./find-common-blacklist-items.ts";
import { lockItemsUsingStream } from "./lock-items-using-stream.ts";

import type { EntityManager } from "@mikro-orm/core";
import type { UUID } from "node:crypto";

/**
 * Blacklists a stream for a media item and every item that shares it.
 *
 * An item may already have the stream blacklisted while it is still active, e.g. a failed season download
 * blacklists the stream for the episodes that are playing from it. Those records are kept as they are.
 */
export async function blacklistStream(
  em: EntityManager,
  mediaItemId: UUID,
  infoHash: string,
  plugin: string,
  provider: string | null,
) {
  // Without this, another job could add the same records after they were looked up
  await lockItemsUsingStream(em, mediaItemId, infoHash);

  const itemsToBlacklist = await findCommonBlacklistItems(
    em,
    mediaItemId,
    infoHash,
    plugin,
    provider,
  );

  await addBlacklistRecords(em, itemsToBlacklist, infoHash, plugin, provider);

  return {
    blacklistedItems: itemsToBlacklist,
    infoHash,
  };
}
