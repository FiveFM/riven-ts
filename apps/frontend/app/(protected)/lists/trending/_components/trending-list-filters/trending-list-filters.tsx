"use client";

import { MovieContentRating } from "@repo/util-plugin-sdk/dto/enums/content-ratings.enum";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUpDownIcon, FilterIcon, XIcon } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";

import { Badge } from "#components/_ui/badge.tsx";
import { Button } from "#components/_ui/button.tsx";
import { Label } from "#components/_ui/label.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "#components/_ui/popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#components/_ui/select.tsx";
import { Separator } from "#components/_ui/separator.tsx";
import { Slider } from "#components/_ui/slider.tsx";
import { DatePicker } from "#components/date-picker/date-picker.tsx";
import { SelectablePill } from "#components/selectable-pill/selectable-pill.tsx";

import {
  LANGUAGE_OPTIONS,
  MOVIE_GENRES,
  SORT_OPTIONS,
  TV_GENRES,
} from "./constants.ts";
import { TrendingListFiltersFormSchema } from "./trending-list-filters.form-schema.ts";

import type { SortOptionValue } from "./constants.ts";
import type { TrendingListFiltersFormValues } from "./trending-list-filters.form-schema.ts";
import type { MediaItemType } from "@repo/util-plugin-sdk/dto/enums/media-item-type.enum";

export interface TrendingListFiltersProps {
  hasActiveFilters: boolean;
  sortBy?: SortOptionValue | undefined;
  onClear: () => void;
  onApply: (data: TrendingListFiltersFormValues) => void;
  onSortChange: (value: SortOptionValue) => void;
  mediaType: Extract<MediaItemType, "movie" | "show">;
}

/**
 * Filter sheet for trending lists with sort, genre and content-rating options
 * for movies or shows.
 */
export function TrendingListFilters({
  hasActiveFilters,
  sortBy,
  onClear,
  onApply,
  onSortChange,
  mediaType,
}: TrendingListFiltersProps) {
  const [isOpen, setIsOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const applied = useRef<TrendingListFiltersFormValues | undefined>(undefined);

  const sortOptions = useMemo(
    () =>
      SORT_OPTIONS.filter(({ allowedFor }) =>
        (allowedFor as readonly string[]).includes(mediaType),
      ),
    [mediaType],
  );

  const availableGenres = new Set(
    (mediaType === "movie" ? MOVIE_GENRES : TV_GENRES).entries(),
  )
    .values()
    .toArray();

  const availableContentRatings = MovieContentRating.exclude([
    "unknown",
  ]).options;

  const form = useForm({
    resolver: zodResolver(TrendingListFiltersFormSchema),
    shouldUseNativeValidation: true,
    progressive: true,
    defaultValues: {
      releaseDateFrom: "",
      releaseDateTo: "",
      contentRatings: Object.fromEntries(
        availableContentRatings.map((rating) => [rating, false]),
      ),
      genres: Object.fromEntries(availableGenres.map(([, id]) => [id, false])),
      language: "",
      runtime: [0, 400] as const,
      voteAverage: [0, 10] as const,
      voteCount: [0, 1000] as const,
    },
  });

  const {
    runtime,
    voteAverage,
    voteCount,
    language,
    releaseDateFrom,
    releaseDateTo,
    genres,
    contentRatings,
  } = form.watch();

  const count = [
    runtime[0] !== 0 || runtime[1] !== 400,
    voteAverage[0] !== 0 || voteAverage[1] !== 10,
    voteCount[0] !== 0 || voteCount[1] !== 1000,
    Boolean(releaseDateFrom || releaseDateTo),
    Object.values(genres).some(Boolean),
    Boolean(language),
    Object.values(contentRatings).some(Boolean),
  ].filter(Boolean).length;

  function clear() {
    form.reset();

    applied.current = undefined;

    onClear();
    setIsOpen(false);
  }

  const handleSubmit = form.handleSubmit((data) => {
    if (!count) {
      clear();

      return;
    }

    applied.current = data;

    onApply(data);
    setIsOpen(false);
  });

  function createRangeValueUpdater(
    fieldName: keyof TrendingListFiltersFormValues,
  ) {
    return function updateRangeValue(value: number[]) {
      const [lowerBound, upperBound] = value;

      if (lowerBound == null || upperBound == null) {
        return;
      }

      form.setValue(fieldName, [lowerBound, upperBound], { shouldDirty: true });
    };
  }

  return (
    <div className="flex max-w-full flex-wrap items-center gap-2">
      <Select value={sortBy ?? ""} onValueChange={onSortChange}>
        <SelectTrigger
          aria-label="Sort by"
          className="
            h-9 w-45 max-w-full gap-2
            max-sm:grow
          "
        >
          <ArrowUpDownIcon className="size-4 text-muted-foreground" />
          <SelectValue placeholder="Trending" />
        </SelectTrigger>
        <SelectContent
          className="
            rounded-2xl border-none bg-popover shadow-2xl shadow-black/50
          "
        >
          {sortOptions.map((option) => (
            <SelectItem value={option.value} key={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div
        className="
          mx-2 h-6 w-px bg-border
          max-sm:hidden
        "
      />
      <Popover
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) {
            form.reset(applied.current, { keepDefaultValues: true });
          }

          setIsOpen(open);
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="
              gap-2
              max-sm:h-10
            "
            type="button"
          >
            <FilterIcon className="size-4" />
            Filters
            {count > 0 && (
              <Badge variant="secondary" className="px-1.5 py-0 text-xs">
                {count}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="
            max-h-[min(80dvh,var(--radix-popover-content-available-height))]
            w-96 max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl
            border-none bg-popover shadow-2xl shadow-black/50
          "
          align="end"
          collisionPadding={8}
          onOpenAutoFocus={(event) => {
            event.preventDefault();

            heading.current?.focus({ preventScroll: true });
          }}
          aria-label="Filters"
        >
          <FormProvider {...form}>
            <form
              className="flex min-h-0 flex-col gap-4"
              onSubmit={(event) => {
                void handleSubmit(event);
              }}
            >
              <div className="flex shrink-0 items-center justify-between">
                <h2
                  ref={heading}
                  tabIndex={-1}
                  className="font-semibold outline-none"
                >
                  Filters
                </h2>
                {count > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={clear}
                    className="h-7 px-2 text-xs"
                  >
                    Clear all
                  </Button>
                )}
              </div>

              <Separator />

              <div
                className="
                  flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain
                  px-1 pb-3
                  *:shrink-0
                "
              >
                {/* <!-- Release Date --> */}
                <div className="space-y-2">
                  <span className="text-sm font-medium">Release Date</span>
                  <div
                    className="
                      grid gap-2
                      min-[410px]:grid-cols-2
                    "
                  >
                    <div className="space-y-1">
                      <Label>
                        <div>
                          <p className="text-xs text-muted-foreground">From</p>
                          <DatePicker
                            aria-label="Release Date From"
                            name="releaseDateFrom"
                            placeholder="Pick a date"
                          />
                        </div>
                      </Label>
                    </div>
                    <div className="space-y-1">
                      <Label>
                        <div>
                          <p className="text-xs text-muted-foreground">To</p>
                          <DatePicker
                            aria-label="Release Date To"
                            name="releaseDateTo"
                            placeholder="Pick a date"
                          />
                        </div>
                      </Label>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* <!-- Genres --> */}
                <div className="space-y-2">
                  <span className="text-sm font-medium">Genres</span>
                  <div className="flex flex-wrap gap-1">
                    {availableGenres.map(([name, id]) => (
                      <SelectablePill
                        key={id}
                        value={id}
                        label={name}
                        name="genres"
                      />
                    ))}
                  </div>
                </div>

                <Separator />

                {/* <!-- Language --> */}
                <Label className="space-y-2">
                  <div>
                    <span className="text-sm font-medium">Language</span>
                    <Select
                      value={language || "all"}
                      onValueChange={(value) => {
                        form.setValue(
                          "language",
                          value === "all" ? "" : value,
                          { shouldDirty: true },
                        );
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="All Languages" />
                      </SelectTrigger>
                      <SelectContent
                        className="
                          rounded-2xl border-none bg-popover shadow-2xl
                          shadow-black/50
                        "
                      >
                        {LANGUAGE_OPTIONS.map((lang) => (
                          <SelectItem
                            key={lang.value}
                            value={lang.value || "all"}
                            className="text-xs"
                          >
                            {lang.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </Label>

                {mediaType === "movie" && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      <span className="text-sm font-medium">
                        Content Rating
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {availableContentRatings.map((rating) => (
                          <SelectablePill
                            key={rating}
                            value={rating}
                            label={rating.toUpperCase()}
                            name="contentRatings"
                          />
                        ))}
                      </div>
                    </div>
                  </>
                )}
                <Separator />

                {/* <!-- Runtime --> */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Runtime</span>
                    <span className="text-xs text-muted-foreground">
                      {runtime.join("-")}
                      {runtime[1] === 400 ? "+" : ""} min
                    </span>
                  </div>
                  <Slider
                    aria-label="Runtime"
                    value={runtime}
                    min={0}
                    max={400}
                    step={10}
                    onValueChange={createRangeValueUpdater("runtime")}
                  />
                </div>

                <Separator />

                {/* <!-- User Score --> */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">User Score</span>
                    <span className="text-xs text-muted-foreground">
                      {voteAverage.join("-")}
                    </span>
                  </div>
                  <Slider
                    aria-label="Vote average"
                    value={voteAverage}
                    min={0}
                    max={10}
                    step={0.5}
                    onValueChange={createRangeValueUpdater("voteAverage")}
                  />
                </div>

                <Separator />

                {/* <!-- Vote Count --> */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Vote Count</span>
                    <span className="text-xs text-muted-foreground">
                      {voteCount.join("-")}
                      {voteCount[1] === 1000 ? "+" : ""}
                    </span>
                  </div>
                  <Slider
                    aria-label="Vote count"
                    value={voteCount}
                    min={0}
                    max={1000}
                    step={50}
                    onValueChange={createRangeValueUpdater("voteCount")}
                  />
                </div>
              </div>

              {(form.formState.errors.releaseDateFrom ??
                form.formState.errors.releaseDateTo) && (
                <p role="alert" className="text-sm">
                  Enter dates from 1800 to 2099 in YYYY-MM-DD format, earliest
                  first.
                </p>
              )}
              <Separator />

              {/* <!-- Actions --> */}
              <div className="flex shrink-0 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="
                    flex-1
                    max-sm:h-10
                  "
                  type="button"
                  onClick={clear}
                  disabled={!count && !hasActiveFilters}
                >
                  Clear
                </Button>
                <Button
                  size="sm"
                  className="
                    flex-1
                    max-sm:h-10
                  "
                  type="submit"
                  disabled={!count && !hasActiveFilters}
                >
                  Apply
                </Button>
              </div>
            </form>
          </FormProvider>
        </PopoverContent>
      </Popover>
      {hasActiveFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={clear}
          className="gap-1"
          type="button"
        >
          <XIcon className="size-4" />
          Clear
        </Button>
      )}
    </div>
  );
}
