import { cn } from "cn";
import { headers } from "next/headers";
import { Suspense } from "react";

import { fly } from "#components/_animations/fly.ts";
import { ErrorFallback } from "#components/error-fallback/error-fallback.tsx";
import { ListCarouselSkeleton } from "#components/list-carousel/list-carousel-skeleton.tsx";
import { SectionHeading } from "#components/media/section-heading/section-heading.tsx";
import { resolveLocale } from "#lib/utils/resolve-locale.ts";

import { CastMemberCarousel } from "./cast-member-carousel.tsx";

import type { CastMember } from "#app/_types/__generated__/graphql.ts";
import type { HTMLAttributes } from "react";

type Cast = Pick<CastMember, "id" | "name" | "character" | "profileUrl">[];

interface CastSectionProps extends Pick<
  HTMLAttributes<HTMLElement>,
  "className"
> {
  /**
   * Fetches the cast, localised to the given locale.
   */
  fetchCast: (locale: string) => Promise<Cast | null>;
}

async function CastLoader({ fetchCast }: Pick<CastSectionProps, "fetchCast">) {
  const headersList = await headers();
  const locale = resolveLocale(headersList.get("accept-language"));
  const cast = await fetchCast(locale);

  if (!cast?.length) {
    return <p className="text-muted-foreground">No cast information found.</p>;
  }

  return <CastMemberCarousel cast={cast} />;
}

/**
 * Cast carousel section for the media details pages.
 */
export function CastSection({ className, fetchCast }: CastSectionProps) {
  return (
    <section
      className={cn(
        `
          mt-8
          md:mt-12
        `,
        fly,
        className,
      )}
    >
      <SectionHeading title="Cast" />
      <ErrorFallback message="Unable to load cast information">
        <Suspense fallback={<ListCarouselSkeleton />}>
          <CastLoader fetchCast={fetchCast} />
        </Suspense>
      </ErrorFallback>
    </section>
  );
}
