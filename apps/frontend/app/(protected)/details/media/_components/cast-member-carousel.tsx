"use client";

import { useEffect, useState } from "react";

import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from "#components/_ui/carousel.tsx";
import { PortraitCard } from "#components/portrait-card/portrait-card.tsx";

import type { CastMember } from "#app/_types/__generated__/graphql.ts";
import type { CarouselApi } from "#components/_ui/carousel.tsx";

const BATCH_SIZE = 20;

type Cast = Pick<CastMember, "id" | "name" | "character" | "profileUrl">[];

interface CastMemberCarouselProps {
  cast: Cast;
}

/** Keep the initial render small without dropping any of the cast. */
export function CastMemberCarousel({ cast }: CastMemberCarouselProps) {
  const [api, setApi] = useState<CarouselApi>();
  const [limit, setLimit] = useState(BATCH_SIZE);

  useEffect(() => {
    if (!api || limit >= cast.length) {
      return;
    }

    const loadMore = () => {
      if (api.slidesInView().some((index) => index >= limit - 4)) {
        setLimit(limit + BATCH_SIZE);
      }
    };

    api.on("slidesInView", loadMore);
    loadMore();

    return () => {
      api.off("slidesInView", loadMore);
    };
  }, [api, cast.length, limit]);

  return (
    <Carousel
      aria-label="Cast"
      tabIndex={0}
      setApi={setApi}
      opts={{ dragFree: true, slidesToScroll: "auto" }}
    >
      <CarouselContent className="-ml-3">
        {cast.slice(0, limit).map((member) => (
          <CarouselItem key={member.id} className="basis-auto pl-3">
            <PortraitCard
              title={member.name}
              subtitle={member.character}
              image={member.profileUrl}
              imagePreset="profile"
              className="
                w-32
                md:w-36
                lg:w-40
              "
            />
          </CarouselItem>
        ))}
      </CarouselContent>
    </Carousel>
  );
}
