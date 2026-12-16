import { TopLevelMediaItemType } from "@repo/util-plugin-sdk/dto/enums/top-level-media-item-type.enum";

import { cn } from "cn";
import { io } from "next/cache";
import { Suspense } from "react";

import { fly } from "#components/_animations/fly.ts";
import { ListCarousel } from "#components/list-carousel/list-carousel.tsx";
import { SectionHeading } from "#components/media/section-heading/section-heading.tsx";
import { query } from "#lib/graphql/client.ts";

import { GET_RECENTLY_ADDED } from "./_queries/get-recently-added.query";

import type { HTMLAttributes } from "react";

async function RecentlyAddedContent({
  className,
}: Pick<HTMLAttributes<HTMLDivElement>, "className">) {
  await io();

  const { data } = await query({
    query: GET_RECENTLY_ADDED,
    errorPolicy: "ignore",
  });

  if (!data?.recentlyAdded.length) {
    return null;
  }

  const filtered = data.recentlyAdded
    .filter(
      (item): item is typeof item & { type: TopLevelMediaItemType } =>
        TopLevelMediaItemType.safeParse(item.type).success,
    )
    .map((item) => ({
      id: item.id,
      title: item.title,
      type: item.type,
      year: item.year,
      posterUrl: item.posterPath,
    }));

  if (filtered.length === 0) {
    return null;
  }

  return (
    <div className={cn("flex flex-col gap-4", fly, className)}>
      <SectionHeading title="Recently Added" />
      <ListCarousel items={filtered} ignoreAnimation />
    </div>
  );
}

export function RecentlyAdded(
  props: Pick<HTMLAttributes<HTMLDivElement>, "className">,
) {
  return (
    <Suspense fallback={null}>
      <RecentlyAddedContent {...props} />
    </Suspense>
  );
}
