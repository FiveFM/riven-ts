import { LibraryAliases } from "@repo/util-plugin-sdk";

import { readFile } from "node:fs/promises";

import type { LibraryProfilesSettings } from "./library-profiles-settings.schema.ts";
import type { LibraryProfiles, LibraryTitle } from "@repo/util-plugin-sdk";

function languageCode(value?: string | null) {
  const code = value?.trim().toLowerCase().split(/[-_]/u)[0];

  if (code === "eng") {
    return "en";
  }

  if (code === "jpn") {
    return "ja";
  }

  return code ?? "unknown";
}

type Rule = NonNullable<
  LibraryProfilesSettings["profiles"][number]["rules"]
>[number];

function matches(title: LibraryTitle, rule: Rule) {
  const language = languageCode(title.language);

  return (
    (!rule.types || rule.types.includes(title.type)) &&
    (!rule.genres ||
      title.genres?.some((genre) =>
        rule.genres?.some(
          (candidate) => genre.trim().toLowerCase() === candidate.toLowerCase(),
        ),
      )) &&
    (!rule.languages ||
      rule.languages.some((code) => languageCode(code) === language)) &&
    !rule.excludeLanguages?.some((code) => languageCode(code) === language)
  );
}

export async function createLibraryProfiles({
  profiles,
  useLegacyPaths,
}: LibraryProfilesSettings) {
  const names = profiles.map(({ name }) => name);
  const aliases = useLegacyPaths
    ? new LibraryAliases(
        JSON.parse(await readFile("library-names.json", "utf8")),
        names,
      )
    : undefined;

  return {
    names,
    aliases,
    select(title) {
      const match = profiles.find(
        ({ rules }) => !rules || rules.some((rule) => matches(title, rule)),
      );

      if (!match) {
        throw new Error("Missing fallback library profile");
      }

      return match.name;
    },
  } satisfies LibraryProfiles;
}
