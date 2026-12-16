import { gql } from "@apollo/client";

import type {
  GetMediaItemStateQuery,
  GetMediaItemStateQueryVariables,
} from "./get-media-item-state.query.typegen.ts";
import type { TypedDocumentNode } from "@apollo/client";

export const GET_MEDIA_ITEM_STATE: TypedDocumentNode<
  GetMediaItemStateQuery,
  GetMediaItemStateQueryVariables
> = gql`
  query GetMediaItemState($tmdbId: String, $tvdbId: String) {
    itemRequestByExternalIds(tmdbId: $tmdbId, tvdbId: $tvdbId) {
      id
      primaryMediaItem {
        ... on MediaItem {
          id
          isRequested
          state
        }
      }
    }
  }
`;
