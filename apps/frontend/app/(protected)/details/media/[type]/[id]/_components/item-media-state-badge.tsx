import { io } from "next/cache";

import { ItemStateBadge } from "#components/item-state-badge/item-state-badge.tsx";
import { query } from "#lib/graphql/client.ts";

import { GET_MEDIA_ITEM_STATE } from "../_queries/get-media-item-state.query.ts";

import type { TopLevelMediaItemType } from "#app/_types/__generated__/graphql.ts";

interface ItemMediaStateBadgeProps {
  externalId: string;
  mediaType: TopLevelMediaItemType;
}

/**
 * Fetches the item's live Riven state from PostgreSQL independently of the
 * cached TMDB metadata so details pages stream immediately.
 */
export async function ItemMediaStateBadge({
  externalId,
  mediaType,
}: ItemMediaStateBadgeProps) {
  await io();

  const { data } = await query({
    query: GET_MEDIA_ITEM_STATE,
    variables:
      mediaType === "movie" ? { tmdbId: externalId } : { tvdbId: externalId },
  });

  const mediaItem = data?.itemRequestByExternalIds?.primaryMediaItem;

  if (!mediaItem) {
    return null;
  }

  return (
    <ItemStateBadge
      className="inline-block h-8 px-3 py-1.5 text-sm font-medium"
      id={mediaItem.id}
      initialState={mediaItem.state}
      isRequested={mediaItem.isRequested}
      large
    />
  );
}
