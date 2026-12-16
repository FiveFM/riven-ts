import { cn } from "cn";
import { Controller, useFormContext, useWatch } from "react-hook-form";

import { Checkbox } from "#components/_ui/checkbox.tsx";
import { Field, FieldGroup, FieldLabel } from "#components/_ui/field.tsx";

import type {
  IndexerEpisode,
  IndexerSeason,
} from "#app/_types/__generated__/graphql.ts";
import type { RequestShowFormValues } from "../_schemas/request-show.form-schema";
import type { HTMLAttributes } from "react";

interface SeasonSelectorProps extends Pick<
  HTMLAttributes<HTMLDivElement>,
  "className"
> {
  seasons: (Pick<IndexerSeason, "id" | "number"> & {
    episodes?: Pick<IndexerEpisode, "id" | "number">[];
    episodeCount?: number;
  })[];
  requestedSeasons: Set<number>;
}

export function SeasonSelector({
  className,
  seasons,
  requestedSeasons,
}: SeasonSelectorProps) {
  const { setValue, control } = useFormContext<RequestShowFormValues>();
  const { requestedSeasons: selectedSeasonNumbers = {} } = useWatch({
    control,
  });

  const available = seasons.filter(
    ({ number }) => !requestedSeasons.has(number),
  );
  const allSelected =
    available.length > 0 &&
    available.every(({ number }) => selectedSeasonNumbers[number] === true);

  return (
    <div
      className={cn(
        className,
        "flex max-h-60 w-full flex-col gap-0.5 overflow-y-auto",
      )}
    >
      <div className="flex items-center justify-end">
        <button
          type="button"
          className="
            text-xs text-zinc-400 transition
            hover:text-zinc-200
            disabled:cursor-not-allowed disabled:opacity-50
          "
          onClick={() => {
            setValue(
              "requestedSeasons",
              Object.fromEntries(
                available.map(({ number }) => [number, !allSelected]),
              ),
              { shouldDirty: true, shouldValidate: true },
            );
          }}
          disabled={available.length === 0}
        >
          {allSelected ? "Deselect all" : "Select all"}
        </button>
      </div>
      {seasons.map(({ id, number, episodes, episodeCount }) => {
        const isPreviouslyRequested = requestedSeasons.has(number);
        const resolvedEpisodeCount = episodeCount ?? episodes?.length ?? 0;

        function renderContent() {
          if (isPreviouslyRequested) {
            return (
              <span className="text-xs font-normal opacity-70">Requested</span>
            );
          }

          // A season summary can arrive without its episode list.
          if (resolvedEpisodeCount === 0) {
            return null;
          }

          return (
            <span className="text-xs font-normal text-muted-foreground opacity-70">
              {resolvedEpisodeCount} eps
            </span>
          );
        }

        const name = `requestedSeasons.${number.toString()}` as const;

        return (
          <FieldGroup key={id}>
            <Field orientation="horizontal">
              <Controller
                name={name}
                control={control}
                disabled={isPreviouslyRequested}
                render={({ field }) => (
                  <>
                    <Checkbox
                      {...field}
                      id={name}
                      checked={isPreviouslyRequested || field.value === true}
                      onCheckedChange={(checked) => {
                        setValue(name, checked === true, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }}
                      value="1"
                    />
                    <FieldLabel className="min-h-8 flex-1" htmlFor={name}>
                      <span>Season {number}</span>
                    </FieldLabel>
                  </>
                )}
              />
              {renderContent()}
            </Field>
          </FieldGroup>
        );
      })}
    </div>
  );
}
