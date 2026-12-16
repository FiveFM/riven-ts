import Image from "next/image";

import { BackdropBackground } from "#components/media/backdrop-background/backdrop-background.tsx";
import { HeroBanner } from "#components/media/hero-banner/hero-banner.tsx";
import { getOptimizedImageProps } from "#lib/utils/optimize-image.ts";

import type { GetSeasonQuery } from "../_queries/get-season.query.typegen.ts";
import type { PropsWithChildren } from "react";

interface ShowChildLayoutProps {
  show: Pick<GetSeasonQuery["tmdbItem"], "backdropUrl" | "logo">;
}

/**
 * Layout for the pages of a show's seasons and episodes, which keeps the
 * show's backdrop and logo in view.
 */
export function ShowChildLayout({
  show,
  children,
}: PropsWithChildren<ShowChildLayoutProps>) {
  const blurredBackdrop = show.backdropUrl
    ? getOptimizedImageProps(show.backdropUrl, "backdropBlur")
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
          backdropUrl={show.backdropUrl}
          logo={show.logo ?? null}
          trailer={null}
        />
        <div
          className="
            px-8 pb-24
            md:px-20
            lg:px-24
          "
        >
          {children}
        </div>
      </div>
    </div>
  );
}
