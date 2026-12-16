import { cn } from "cn";

import { fly } from "#components/_animations/fly.ts";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "#components/_ui/carousel.tsx";
import { ListItem } from "#components/list-item/list-item.tsx";

import type { ReactElement, ComponentProps } from "react";

export function PosterCarousel({
  children,
  ignoreAnimation,
}: {
  children: ReactElement[];
  ignoreAnimation?: boolean | undefined;
}) {
  return (
    <Carousel
      opts={{
        dragFree: true,
        slidesToScroll: "auto",
      }}
      className="mt-0"
    >
      <CarouselContent className="-ml-3">
        {children.map((child) => (
          <CarouselItem
            key={child.key}
            className={cn("basis-auto pl-3", !ignoreAnimation && fly)}
          >
            <div
              className="
                w-36
                md:w-44
                lg:w-48
              "
            >
              {child}
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious className="max-md:-left-9" type="button" />
      <CarouselNext className="max-md:-right-9" type="button" />
    </Carousel>
  );
}

interface ListCarouselProps {
  items: ComponentProps<typeof ListItem>["mediaItem"][];
  ignoreAnimation?: boolean;
}

/** Horizontally scrollable carousel of `ListItem` posters. */
export function ListCarousel({ items, ignoreAnimation }: ListCarouselProps) {
  return (
    <PosterCarousel ignoreAnimation={ignoreAnimation}>
      {items.map((item) => (
        <ListItem
          key={item.id}
          mediaItem={item}
          href={`/details/media/${item.type}/${item.id}`}
        />
      ))}
    </PosterCarousel>
  );
}
