"use client";

import { cn } from "cn";
import Autoplay from "embla-carousel-autoplay";
import Fade from "embla-carousel-fade";
import { Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import React, { startTransition, useEffect, useMemo, useState } from "react";
import { useHoverDirty } from "react-use";

import { fly } from "#components/_animations/fly.ts";
import { Button } from "#components/_ui/button.tsx";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from "#components/_ui/carousel.tsx";
import { getOptimizedImageProps } from "#lib/utils/optimize-image.ts";

import { getAlignmentClasses } from "./_utilities/get-alignment-classes.ts";

import type { IndexerData, Rating } from "#app/_types/__generated__/graphql.ts";
import type { CarouselApi } from "#components/_ui/carousel.tsx";
import type { RefObject } from "react";

export interface NowPlayingProps {
  data: Pick<
    IndexerData,
    | "id"
    | "title"
    | "backdropUrl"
    | "type"
    | "ratings"
    | "logo"
    | "certification"
    | "language"
    | "voteAverage"
    | "overview"
    | "genres"
    | "seasonLabel"
  >[];
  autoplayDelay?: number;
  alignment?: "left" | "center" | "right";
  heightClass?: string;
}

/**
 * Autoplaying, fading hero carousel of now-playing titles that pauses on hover.
 */
export function NowPlaying({
  data,
  alignment = "left",
  heightClass = "h-[350px] md:h-[420px]",
  autoplayDelay = 5000,
}: NowPlayingProps) {
  const plugins = useMemo(
    () => [
      Autoplay({
        delay: autoplayDelay,
        stopOnMouseEnter: true,
      }),
      Fade(),
    ],
    [autoplayDelay],
  );

  const [currentIndex, setCurrentIndex] = useState(0);

  const [api, setApi] = React.useState<CarouselApi>();
  const carouselRef = React.useRef<HTMLDivElement>(null);

  const isCarouselHovered = useHoverDirty(
    carouselRef as RefObject<Element>,
    Boolean(carouselRef.current),
  );

  useEffect(() => {
    if (!api) {
      return;
    }

    const { autoplay } = api.plugins();

    if (isCarouselHovered) {
      autoplay.stop();
    } else {
      autoplay.play();
    }
  }, [api, isCarouselHovered]);

  useEffect(() => {
    if (!api) {
      return;
    }

    api.plugins().autoplay.reset();
  }, [api, currentIndex]);

  useEffect(() => {
    if (!api) {
      return;
    }

    const onSelect = () => {
      startTransition(() => {
        setCurrentIndex(api.selectedScrollSnap());
      });
    };

    setCurrentIndex(api.selectedScrollSnap());
    api.on("select", onSelect);

    return () => {
      api.off("select", onSelect);
    };
  }, [api]);

  const slideCount = data.length;
  const shouldMountSlideMedia = (index: number) => {
    if (slideCount <= 3) {
      return true;
    }

    const prevIndex = (currentIndex - 1 + slideCount) % slideCount;
    const nextIndex = (currentIndex + 1) % slideCount;

    return index === currentIndex || index === prevIndex || index === nextIndex;
  };

  return (
    <div
      className="
        relative overflow-hidden rounded-2xl border border-border/50 shadow-2xl
      "
    >
      <Carousel
        setApi={setApi}
        plugins={plugins}
        opts={{ duration: 40, loop: true, watchDrag: false }}
        className="relative"
        aria-label="Now playing movies carousel"
        ref={carouselRef}
      >
        <CarouselContent>
          {data.map((item, i) => {
            const isTV = item.type === "show";

            const backgroundGradient =
              "radial-gradient(120% 160% at 0% 100%, black 0%, transparent 70%), linear-gradient(to bottom, transparent 10%, black 100%)";

            const isCurrent = i === currentIndex;
            const mountMedia = shouldMountSlideMedia(i);
            const animationClass = isCurrent ? fly : "hidden";
            const backdropImage =
              mountMedia && item.backdropUrl
                ? getOptimizedImageProps(item.backdropUrl, "backdrop")
                : null;
            const logoImage =
              mountMedia && item.logo
                ? getOptimizedImageProps(item.logo.url, "logo")
                : null;

            const { __typename: _, ...restRatings } = item.ratings ?? {};
            const ratings = Object.entries(restRatings).filter(
              (entry): entry is [string, Rating] => entry[1] != null,
            );

            return (
              <CarouselItem
                key={item.id}
                className={cn("relative w-full", heightClass)}
              >
                {backdropImage && (
                  <Image
                    src={backdropImage.src}
                    unoptimized={backdropImage.unoptimized}
                    alt={item.title}
                    className="
                      absolute size-full object-cover object-top select-none
                    "
                    loading={i === 0 ? "eager" : "lazy"}
                    priority={i === 0}
                    fetchPriority={i === 0 ? "high" : "auto"}
                    sizes="(max-width: 768px) 100vw, 95vw"
                    fill
                  />
                )}
                <div
                  className="pointer-events-none absolute inset-0 bg-background"
                  style={{
                    WebkitMaskImage: backgroundGradient,
                    maskImage: backgroundGradient,
                  }}
                />
                <div
                  className={cn(
                    `
                      absolute inset-0 z-10 flex flex-col justify-end px-8 pt-2
                      pb-24
                      md:px-32 md:pt-8 md:pb-16
                      lg:inset-x-0
                    `,
                    getAlignmentClasses(alignment, "container"),
                  )}
                >
                  <div className="flex w-full max-w-3xl flex-col">
                    <div
                      className={cn(
                        "flex h-24 items-end animation-duration-200",
                        animationClass,
                      )}
                    >
                      {item.logo ? (
                        <div
                          className="
                            relative mb-4 flex h-[10vw] max-h-35 w-full
                            max-w-125
                          "
                          style={{ aspectRatio: item.logo.aspectRatio }}
                        >
                          {logoImage && (
                            <Image
                              src={logoImage.src}
                              unoptimized={logoImage.unoptimized}
                              alt={item.title}
                              loading={i === 0 ? "eager" : "lazy"}
                              className={cn(
                                `
                                  max-h-full max-w-[80%] object-contain
                                  drop-shadow-2xl
                                `,
                                alignment === "left" && "object-bottom-left",
                                alignment === "right" && "object-bottom-right",
                                alignment === "center" && "object-bottom",
                              )}
                              height={item.logo.height}
                              width={item.logo.width}
                            />
                          )}
                        </div>
                      ) : (
                        <h1
                          className="
                            line-clamp-2
                            text-[clamp(var(--text-3xl),5vw,var(--text-6xl))]
                            font-black tracking-tighter drop-shadow-2xl
                            md:leading-[1.1]
                          "
                        >
                          {item.title}
                        </h1>
                      )}
                    </div>
                    <div
                      className={cn(
                        `
                          mt-2 flex flex-wrap items-center gap-4 text-xs
                          font-medium text-white animation-duration-200
                          md:mt-4 md:text-sm
                        `,
                        getAlignmentClasses(alignment, "flex"),
                        animationClass,
                      )}
                    >
                      <span
                        className="
                          flex items-center justify-center rounded-md border
                          border-white/20 bg-white/10 px-2 py-1 text-[10px]
                          leading-none font-bold tracking-wider uppercase
                          backdrop-blur-md
                          md:text-xs
                        "
                      >
                        {isTV ? "Series" : "Movie"}
                      </span>
                      {item.certification && (
                        <>
                          <span className="text-white/40">|</span>
                          <span
                            className="
                              flex items-center justify-center rounded-sm border
                              border-white/40 px-1.5 py-1 text-[10px]
                              leading-none font-bold tracking-wider uppercase
                              md:text-xs
                            "
                          >
                            {item.certification}
                          </span>
                        </>
                      )}
                      {item.seasonLabel && (
                        <>
                          <span className="text-white/40">|</span>
                          <span className="text-white drop-shadow-md">
                            {item.seasonLabel}
                          </span>
                        </>
                      )}
                      {item.language && (
                        <>
                          <span className="text-white/40">|</span>
                          <span className="text-white uppercase drop-shadow-md">
                            {item.language}
                          </span>
                        </>
                      )}
                      {ratings.length > 0 && (
                        <div className="ml-2 flex items-center gap-4">
                          {ratings.map(([name, rating]) => (
                            <a
                              key={name}
                              href={rating.url}
                              target="_blank"
                              rel="external noopener noreferrer"
                              className="
                                flex items-center gap-1.5 transition-opacity
                                hover:opacity-80
                              "
                              title={name}
                            >
                              {rating.logo && (
                                <div className="relative size-8">
                                  <Image
                                    src={`/rating-logos/${rating.logo}`}
                                    alt={name}
                                    className="h-4 w-auto object-contain"
                                    fill
                                  />
                                </div>
                              )}
                              <span
                                className="
                                  text-xs font-bold text-white drop-shadow-md
                                "
                              >
                                {rating.score}
                              </span>
                            </a>
                          ))}
                        </div>
                      )}
                      {ratings.length === 0 && item.voteAverage && (
                        <>
                          {" "}
                          <span className="text-white/40">|</span>
                          <span
                            className="
                              flex items-center font-bold text-white
                              drop-shadow-md
                            "
                          >
                            <Star
                              className="
                                mr-1 size-3.5 fill-current text-yellow-500
                              "
                            />
                            {item.voteAverage.toFixed(1)}
                          </span>
                        </>
                      )}
                    </div>
                    {item.overview && (
                      <p
                        className={cn(
                          `
                            mt-3 line-clamp-2 max-w-xl text-xs/relaxed
                            text-white/90 drop-shadow-md animation-duration-200
                            md:mt-4 md:text-base
                          `,
                          animationClass,
                        )}
                      >
                        {item.overview}
                      </p>
                    )}
                    {item.genres.length > 0 && (
                      <div
                        className={cn(
                          `
                            mt-4 flex flex-wrap gap-2 animation-duration-200
                            md:mt-6
                          `,
                          getAlignmentClasses(alignment, "flex"),
                          animationClass,
                        )}
                      >
                        {item.genres.slice(0, 4).map((genre) => (
                          <div
                            key={genre.id}
                            className="
                              rounded-full border border-white/20 bg-white/10
                              px-3 py-1 text-xs font-medium text-white
                              backdrop-blur-md transition-colors
                              hover:bg-white/20
                            "
                          >
                            {genre.name}
                          </div>
                        ))}
                      </div>
                    )}
                    <div
                      className={cn(
                        `
                          mt-6 flex flex-wrap gap-4 animation-duration-200
                          md:mt-8
                        `,
                        getAlignmentClasses(alignment, "flex"),
                        animationClass,
                      )}
                    >
                      <Button
                        asChild
                        size="lg"
                        className="
                          flex h-10 items-center justify-center rounded-md
                          border border-white/10 bg-white/10 px-8 text-sm
                          font-bold text-white shadow-sm backdrop-blur-md
                          transition-all
                          hover:scale-[1.02] hover:bg-white/20
                          md:h-12 md:text-base
                        "
                        type="button"
                      >
                        <Link href={`/details/media/${item.type}/${item.id}`}>
                          More Info
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </CarouselItem>
            );
          })}
        </CarouselContent>
      </Carousel>
      <div
        className="
          pointer-events-none absolute inset-0 z-20 flex items-center
          justify-between px-4
        "
      >
        <button
          className="
            pointer-events-auto hidden size-12 items-center justify-center
            rounded-full border border-white/10 bg-black/20 text-white/70
            backdrop-blur-md transition-all
            hover:scale-110 hover:bg-black/40 hover:text-white
            md:flex
          "
          onClick={() => api?.scrollPrev()}
          aria-label="Previous slide"
          type="button"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-6"
          >
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <button
          className="
            pointer-events-auto hidden size-12 items-center justify-center
            rounded-full border border-white/10 bg-black/20 text-white/70
            backdrop-blur-md transition-all
            hover:scale-110 hover:bg-black/40 hover:text-white
            md:flex
          "
          onClick={() => api?.scrollNext()}
          aria-label="Next slide"
          type="button"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-6"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>
      <div
        className="
          absolute bottom-4 left-1/2 z-20 flex max-w-[calc(100%-2rem)]
          -translate-x-1/2 items-center gap-4 rounded-full border
          border-white/10 bg-black/30 px-4 py-2 backdrop-blur-xl
          md:px-6 md:py-2.5
        "
      >
        <span
          className="
            font-mono text-xs font-medium whitespace-nowrap text-white/90
          "
        >
          {currentIndex + 1} / {data.length}
        </span>

        {/* <!-- Desktop Segmented Progress (Hidden until Large screens) --> */}
        <div
          className={`
            hidden gap-1.5
            lg:flex
          `}
        >
          {data.map(({ id }, i) => (
            <button
              key={id}
              className={cn(
                `
                  relative h-1 w-6 cursor-pointer overflow-hidden rounded-full
                  transition-all duration-300
                `,
                i === currentIndex
                  ? "bg-white/20"
                  : `
                    bg-white/20
                    hover:bg-white/40
                  `,
              )}
              onClick={() => api?.scrollTo(i)}
              aria-label={`Go to slide ${(i + 1).toString()}`}
              type="button"
            >
              {i === currentIndex && (
                <div
                  className={cn(
                    !isCarouselHovered && "animate-progress",
                    "absolute inset-y-0 left-0 bg-primary",
                  )}
                />
              )}
            </button>
          ))}
          <style jsx>{`
            @keyframes progress {
              from {
                width: 0%;
              }

              to {
                width: 100%;
              }
            }

            .animate-progress {
              animation: progress ${(autoplayDelay / 1000).toString()}s linear;
            }
          `}</style>
        </div>

        {/* <!-- Mobile/Tablet Simple Progress Bar --> */}
        <div
          className="
            h-1 w-32 overflow-hidden rounded-full bg-white/20
            lg:hidden
          "
        >
          <div
            className="h-full bg-primary transition-all duration-300 ease-out"
            style={{
              width: `${(((currentIndex + 1) / data.length) * 100).toString()}%`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
