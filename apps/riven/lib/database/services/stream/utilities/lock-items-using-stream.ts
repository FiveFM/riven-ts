import { MediaItem } from "@repo/util-plugin-sdk/dto/entities";

import { LockMode } from "@mikro-orm/core";

import type { EntityManager } from "@mikro-orm/core";
import type { UUID } from "node:crypto";

/**
 * Makes jobs that blacklist the same stream take turns, until the current transaction ends.
 *
 * Files of a dead torrent are often opened together. Without taking turns, every job sees that its item still uses
 * the stream, so each one resets the items again, removing files that were replaced in the meantime.
 *
 * @param mediaItemId The item to blacklist the stream for, which is locked even if it doesn't use the stream
 */
export async function lockItemsUsingStream(
  em: EntityManager,
  mediaItemId: UUID,
  infoHash: string,
) {
  await em.find(
    MediaItem,
    { $or: [{ id: mediaItemId }, { activeStream: infoHash }] },
    {
      fields: ["id"],
      lockMode: LockMode.PESSIMISTIC_WRITE,
      // Locking in the same order everywhere prevents deadlocks
      orderBy: { id: "asc" },
      disableIdentityMap: true,
    },
  );
}
