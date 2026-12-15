import z from "zod";

import { TopLevelMediaItemType } from "../dto/enums/top-level-media-item-type.enum.ts";
import { LibraryAliases } from "../utilities/library-aliases.ts";

export const LibraryProfileName = z
  .string()
  .regex(/^[a-z][a-z0-9_-]{0,62}$/u)
  .refine(
    (name) => name !== "movies" && name !== "shows",
    "Reserved library root",
  );

const LibraryTitle = z.object({
  type: TopLevelMediaItemType,
  genres: z.array(z.string()).nullish(),
  language: z.string().nullish(),
});

export type LibraryTitle = z.infer<typeof LibraryTitle>;

/** A provider selects one of its declared roots. Paths and file access stay in core. */
export const LibraryProfiles = z.object({
  names: z
    .array(LibraryProfileName)
    .min(1)
    .refine(
      (names) => new Set(names).size === names.length,
      "Duplicate library root",
    ),
  aliases: z.instanceof(LibraryAliases).optional(),
  select: z.function({ input: [LibraryTitle], output: LibraryProfileName }),
});

export type LibraryProfiles = z.infer<typeof LibraryProfiles>;
