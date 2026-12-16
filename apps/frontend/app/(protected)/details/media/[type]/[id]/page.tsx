import { TopLevelMediaItemType } from "@repo/util-plugin-sdk/dto/enums/top-level-media-item-type.enum";

import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { query } from "#lib/graphql/service-client.ts";

import { ItemMediaStateBadge } from "./_components/item-media-state-badge.tsx";
import { MediaDetailsSkeleton } from "./_components/media-details-skeleton.tsx";
import { GET_MEDIA_ITEM_METADATA } from "./_queries/get-media-item-metadata.query.ts";
import { MediaDetailsPage as MediaDetailsPageClient } from "./page.client.tsx";

async function fetchMediaItemMetadata(id: string, type: TopLevelMediaItemType) {
  "use cache";

  const { data, error } = await query({
    query: GET_MEDIA_ITEM_METADATA,
    errorPolicy: "all",
    variables: {
      id,
      type,
    },
  });

  // A transient upstream failure should not become a day-long missing title.
  if (error || !data?.tmdbItem) {
    cacheLife("seconds");
  } else {
    cacheLife("days");
  }

  return data?.tmdbItem ?? null;
}

async function MediaDetails({
  params,
}: Pick<PageProps<"/details/media/[type]/[id]">, "params">) {
  const { id, type } = await params;

  const parsedType = TopLevelMediaItemType.safeParse(type);

  if (!parsedType.success) {
    return notFound();
  }

  const metadata = await fetchMediaItemMetadata(id, parsedType.data);

  if (!metadata) {
    return notFound();
  }

  return (
    <MediaDetailsPageClient
      data={metadata}
      stateBadge={
        <Suspense fallback={null}>
          <ItemMediaStateBadge
            externalId={metadata.id}
            mediaType={metadata.type}
          />
        </Suspense>
      }
    />
  );
}

export default function MediaDetailsPage({
  params,
}: PageProps<"/details/media/[type]/[id]">) {
  return (
    <Suspense fallback={<MediaDetailsSkeleton />}>
      <MediaDetails params={params} />
    </Suspense>
  );
}
