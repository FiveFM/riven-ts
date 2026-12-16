import { io } from "next/cache";

import { query } from "#lib/graphql/client.ts";

import { GET_ITEM_STATE } from "./_queries/get-item-state.query.ts";
import { LiveItemStateBadge } from "./item-state-badge.client.tsx";

import type { StatusBadgeProps } from "#components/media/status-badge/status-badge.tsx";
import type { MediaItemState } from "@repo/util-plugin-sdk/dto/enums/media-item-state.enum";

interface ItemStateBadgeProps extends Pick<
  StatusBadgeProps,
  "className" | "large"
> {
  /**
   * The Riven ID of the media item (**not** its external TMDB/TVDB ID).
   */
  id: string;
  /**
   * Optional preloaded state to skip a redundant `GetItemState` round-trip.
   */
  initialState?: MediaItemState;
  isRequested?: boolean;
}

/**
 * Status badge for a media item, which updates live as the item's state changes.
 */
export async function ItemStateBadge({
  id,
  initialState,
  isRequested,
  ...props
}: ItemStateBadgeProps) {
  if (initialState !== undefined && isRequested !== undefined) {
    return (
      <LiveItemStateBadge
        {...props}
        id={id}
        isRequested={isRequested}
        initialState={initialState}
      />
    );
  }

  await io();

  const { data, error } = await query({
    query: GET_ITEM_STATE,
    variables: { id },
  });

  if (error) {
    throw error;
  }

  if (!data?.mediaItemById) {
    return null;
  }

  return (
    <LiveItemStateBadge
      {...props}
      id={id}
      isRequested={data.mediaItemById.isRequested}
      initialState={data.mediaItemById.state}
    />
  );
}
