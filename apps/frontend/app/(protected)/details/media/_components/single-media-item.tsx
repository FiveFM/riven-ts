import Image from "next/image";

import { BackdropBackground } from "#components/media/backdrop-background/backdrop-background.tsx";
import { HeroBanner } from "#components/media/hero-banner/hero-banner.tsx";
import { getOptimizedImageProps } from "#lib/utils/optimize-image.ts";

import { ItemOverview } from "../[type]/[id]/_components/item-overview";

import type { ComponentProps, ReactNode } from "react";

interface SingleMediaItemProps {
  indexerData: ComponentProps<typeof ItemOverview>["data"];
  slots: {
    stateBadge?: ReactNode;
    seasonList?: ReactNode;
    castList?: ReactNode;
    itemMetadata?: ReactNode;
    itemRecommendations?: ReactNode;
    similarItems?: ReactNode;
  };
}

export function SingleMediaItem({ indexerData, slots }: SingleMediaItemProps) {
  const blurredBackdrop = indexerData.backdropUrl
    ? getOptimizedImageProps(indexerData.backdropUrl, "backdropBlur")
    : null;

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      {blurredBackdrop && (
        <BackdropBackground
          image={
            <Image
              alt=""
              className="
                size-full scale-110 object-cover opacity-30 blur-2xl
                transition-opacity duration-300 ease-[easeOutCubic]
                starting:opacity-0
              "
              src={blurredBackdrop.src}
              unoptimized={blurredBackdrop.unoptimized}
              loading="lazy"
              sizes="300px"
              fill
            />
          }
        />
      )}

      <div className="z-10 mx-auto flex size-full max-w-600 flex-col">
        <HeroBanner
          backdropUrl={indexerData.backdropUrl}
          logo={indexerData.logo ?? null}
          trailer={indexerData.trailer}
        />
        <div
          className="
            px-8 pb-24
            md:px-20
            lg:px-24
          "
        >
          <ItemOverview data={indexerData} stateBadge={slots.stateBadge} />
          {slots.seasonList}
          {slots.castList}
          {slots.itemMetadata}
          {slots.itemRecommendations}
          {slots.similarItems}
        </div>
      </div>
    </div>
  );
}
