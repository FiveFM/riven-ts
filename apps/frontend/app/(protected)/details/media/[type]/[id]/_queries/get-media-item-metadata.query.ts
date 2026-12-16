import { gql } from "@apollo/client";

import type {
  GetMediaItemMetadataQuery,
  GetMediaItemMetadataQueryVariables,
} from "./get-media-item-metadata.query.typegen.ts";
import type { TypedDocumentNode } from "@apollo/client";

export const GET_MEDIA_ITEM_METADATA: TypedDocumentNode<
  GetMediaItemMetadataQuery,
  GetMediaItemMetadataQueryVariables
> = gql`
  query GetMediaItemMetadata($id: ID!, $type: TopLevelMediaItemType!) {
    tmdbItem(id: $id, type: $type) {
      id
      type
      backdropUrl
      logo(width: 750) {
        aspectRatio
        url
        height
        width
      }
      trailer {
        id
        name
        site
        key
        url
      }
      title
      posterUrl
      overview
      genres {
        id
        name
      }
      year
      runtime
      language
      certification
      status
      originCountry
      productionCompanies {
        id
        name
        logoPath
        originCountry
      }
      revenue
      budget
      imdbId
      isRequestable
    }
  }
`;
