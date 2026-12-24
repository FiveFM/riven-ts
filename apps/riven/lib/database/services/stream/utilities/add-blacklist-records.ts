import { BlacklistedStream } from "@repo/util-plugin-sdk/dto/entities";

import type { EntityManager } from "@mikro-orm/core";
import type { MediaItem } from "@repo/util-plugin-sdk/dto/entities";

/**
 * Blacklists a stream for the given items. Items that already have it blacklisted keep their record as it is.
 */
export async function addBlacklistRecords(
  em: EntityManager,
  items: MediaItem[],
  infoHash: string,
  plugin: string,
  provider: string | null,
) {
  const existingRecords = await em.find(
    BlacklistedStream,
    {
      mediaItem: { $in: items.map((item) => item.id) },
      stream: infoHash,
      plugin,
      provider,
    },
    // A tracked record without a provider has an incomplete primary key, so the next flush would insert it again
    { disableIdentityMap: true },
  );

  const alreadyBlacklistedIds = new Set(
    existingRecords.map((record) => record.mediaItem.id),
  );

  for (const item of items) {
    if (alreadyBlacklistedIds.has(item.id)) {
      continue;
    }

    em.create(BlacklistedStream, {
      mediaItem: item,
      stream: infoHash,
      plugin,
      provider,
    });
  }
}
