import { TopLevelMediaItemType } from "@repo/util-plugin-sdk/dto/enums/top-level-media-item-type.enum";
import { LibraryProfileName } from "@repo/util-plugin-sdk/schemas/library-profiles.schema";

import z from "zod";

const languages = z
  .array(z.string().regex(/^(?:[a-z]{2,3}|unknown)$/iu))
  .min(1);
const rule = z
  .strictObject({
    types: z.array(TopLevelMediaItemType).min(1).optional(),
    genres: z.array(z.string().trim().min(1)).min(1).optional(),
    languages: languages.optional(),
    excludeLanguages: languages.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Empty library rule");

const profile = z.strictObject({
  name: LibraryProfileName,
  rules: z.array(rule).min(1).optional(),
});

export const LibraryProfilesSettings = z
  .object({
    useLegacyPaths: z
      .boolean()
      .default(false)
      .describe(
        "Read prior Plex names from library-names.json in the Riven working directory.",
      ),
    profiles: z
      .array(profile)
      .min(2)
      .refine(
        (profiles) =>
          new Set(profiles.map(({ name }) => name)).size === profiles.length,
        "Duplicate profile name",
      )
      .refine(
        (profiles) =>
          profiles.every(({ rules }, index) =>
            index === profiles.length - 1 ? !rules : Boolean(rules),
          ),
        "Only the last profile must omit rules",
      )
      .default([
        {
          name: "anime",
          rules: [
            { types: ["show"], genres: ["Anime"] },
            { genres: ["Animation", "Anime"], excludeLanguages: ["en"] },
          ],
        },
        { name: "non_anime" },
      ])
      .describe(
        "Ordered virtual folders. The first matching profile wins. The final profile catches unmatched titles.",
      ),
  })
  .meta({ title: "Library Profiles" });

export type LibraryProfilesSettings = z.infer<typeof LibraryProfilesSettings>;
