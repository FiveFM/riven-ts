import { fromPromise } from "xstate";

import { enqueueIncompleteItems } from "#message-queue/flows/process-media-item/enqueue-incomplete-items.ts";

import type { MediaItem } from "@repo/util-plugin-sdk/dto/entities";

export interface FanOutDownloadInput {
  item: MediaItem;
}

export const fanOutDownload = fromPromise<undefined, FanOutDownloadInput>(
  async ({ input: { item } }) => {
    await enqueueIncompleteItems(item.id);
  },
);
