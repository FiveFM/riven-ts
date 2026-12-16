import { z } from "zod";

const id = z.int().positive();
const mapping = z.object({
  mappings: z.object({
    anilist_id: id,
    type: z.string(),
    thetvdb_id: id.nullish(),
    themoviedb_id: z
      .union([
        id,
        z
          .string()
          .regex(/^[1-9]\d*$/u)
          .transform(Number)
          .pipe(id),
      ])
      .nullish(),
  }),
  episodes: z.record(z.string(), z.unknown()).optional(),
});
const episode = z.object({
  tvdbShowId: id,
  seasonNumber: z.int().nonnegative(),
  episodeNumber: id,
});

export interface AnimeSeason {
  number: number;
  episodes: number[];
}

/** Ignore bonus tracks (S1, OP1, etc.) and never infer a season from release order. */
export function resolveMapping(
  anilistId: number,
  format: string | null,
  payload: unknown,
) {
  const result = mapping.safeParse(payload);

  if (!result.success || result.data.mappings.anilist_id !== anilistId) {
    return null;
  }

  const { mappings, episodes } = result.data;

  if (format === "MOVIE" || mappings.type === "MOVIE") {
    if (
      format !== "MOVIE" ||
      mappings.type !== "MOVIE" ||
      !mappings.themoviedb_id
    ) {
      return null;
    }

    return { type: "movie", id: String(mappings.themoviedb_id) } as const;
  }

  if (!mappings.thetvdb_id) {
    return null;
  }

  const groups = new Map<number, Set<number>>();

  for (const [key, value] of Object.entries(episodes ?? {})) {
    if (!/^[1-9]\d*$/u.test(key)) {
      continue;
    }

    const parsed = episode.safeParse(value);

    if (!parsed.success || parsed.data.tvdbShowId !== mappings.thetvdb_id) {
      continue;
    }

    const { seasonNumber, episodeNumber } = parsed.data;
    const numbers = groups.get(seasonNumber) ?? new Set<number>();

    numbers.add(episodeNumber);
    groups.set(seasonNumber, numbers);
  }

  const seasons = [...groups]
    .map(([number, numbers]) => ({
      number,
      episodes: [...numbers].toSorted((a, b) => a - b),
    }))
    .toSorted((a, b) => a.number - b.number);

  return { type: "show", id: String(mappings.thetvdb_id), seasons } as const;
}

export type AnimeMapping = ReturnType<typeof resolveMapping>;

/** Only link to seasons and episode numbers present in Riven's own catalog. */
export function matchSeasons(
  mapped: AnimeSeason[],
  catalog: { number: number; episodes: { number: number }[] }[],
) {
  return mapped.flatMap((season) => {
    const found = catalog.find((item) => item.number === season.number);

    if (!found) {
      return [];
    }

    const available = new Set(found.episodes.map((item) => item.number));

    return [
      {
        number: season.number,
        episodes: season.episodes.filter((number) => available.has(number)),
      },
    ];
  });
}

export function episodeRanges(numbers: number[]) {
  const ranges: string[] = [];
  let [start] = numbers;

  for (const [index, number] of numbers.entries()) {
    if (numbers[index + 1] === number + 1) {
      continue;
    }

    ranges.push(
      start === number
        ? String(number)
        : `${String(start)}–${number.toString()}`,
    );

    start = numbers[index + 1];
  }

  return ranges.join(", ");
}
