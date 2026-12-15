import { RivenPluginPackage } from "@repo/util-plugin-sdk";
import { createMockPluginSettings } from "@repo/util-plugin-testing/create-mock-plugin-settings";

import { readFile } from "node:fs/promises";
import { expect, it, vi } from "vitest";

import { plugin } from "./index.ts";
import { LibraryProfilesSettings } from "./library-profiles-settings.schema.ts";

vi.mock(import("node:fs/promises"), { spy: true });

it("registers an SDK provider that classifies source metadata", async () => {
  const { plugin: registered } = RivenPluginPackage.parse({ plugin });
  const settings = createMockPluginSettings(LibraryProfilesSettings, {});
  const profiles = await registered.libraryProfiles?.(settings);

  expect.assert(profiles);
  expect(profiles.names).toStrictEqual(["anime", "non_anime"]);
  expect(
    profiles.select({ type: "show", genres: ["Anime"], language: "en" }),
  ).toBe("anime");
  expect(
    profiles.select({
      type: "movie",
      genres: ["Animation"],
      language: "ja-JP",
    }),
  ).toBe("anime");
  expect(
    profiles.select({ type: "movie", genres: ["animation"], language: "ENG" }),
  ).toBe("non_anime");
  expect(
    profiles.select({ type: "show", genres: ["Drama"], language: "ja" }),
  ).toBe("non_anime");
});

it("uses the first matching profile and falls back on missing metadata", async () => {
  const settings = createMockPluginSettings(LibraryProfilesSettings, {
    profiles: [
      { name: "films", rules: [{ types: ["movie"], languages: ["ja"] }] },
      { name: "series", rules: [{ types: ["show"] }, { genres: ["Drama"] }] },
      { name: "other" },
    ],
  });
  const profiles = await plugin.libraryProfiles?.(settings);

  expect.assert(profiles);
  expect(
    profiles.select({ type: "movie", genres: ["Drama"], language: "jpn" }),
  ).toBe("films");
  expect(profiles.select({ type: "movie", genres: ["Drama"] })).toBe("series");
  expect(profiles.select({ type: "show" })).toBe("series");
  expect(profiles.select({ type: "movie" })).toBe("other");
});

it.for(["movies", "shows", "../bad", "bad/name", "anime"])(
  "rejects reserved, unsafe or duplicate roots (%s)",
  (name) => {
    expect(
      LibraryProfilesSettings.safeParse({
        profiles: [{ name: "anime", rules: [{ types: ["show"] }] }, { name }],
      }).success,
    ).toBe(false);
  },
);

it("rejects rules without a fallback and empty rules", () => {
  expect(
    LibraryProfilesSettings.safeParse({
      profiles: [{ name: "a", rules: [{}] }, { name: "b" }],
    }).success,
  ).toBe(false);
  expect(
    LibraryProfilesSettings.safeParse({
      profiles: [
        { name: "a", rules: [{ types: ["movie"] }] },
        { name: "b", rules: [{ types: ["show"] }] },
      ],
    }).success,
  ).toBe(false);
});

it("loads prior library names only when the operator opts in", async ({
  onTestFinished,
}) => {
  const read = vi
    .mocked(readFile)
    .mockResolvedValue(
      JSON.stringify([
        "anime/movies/Previous (2020) {tmdb-42}/Previous (2020)",
      ]),
    );

  onTestFinished(() => {
    read.mockRestore();
  });

  const registered = RivenPluginPackage.parse({ plugin }).plugin;
  const fresh = createMockPluginSettings(LibraryProfilesSettings, {});

  await registered.libraryProfiles?.(fresh);

  expect(read).not.toHaveBeenCalled();

  const migrated = createMockPluginSettings(LibraryProfilesSettings, {
    useLegacyPaths: true,
  });
  const provider = await registered.libraryProfiles?.(migrated);

  expect(read).toHaveBeenCalledWith("library-names.json", "utf8");
  expect(provider?.aliases?.get("Renamed (2021) {tmdb-42}")?.folder).toBe(
    "Previous (2020) {tmdb-42}",
  );

  read.mockRejectedValueOnce(new Error("Missing inventory"));

  await expect(registered.libraryProfiles?.(migrated)).rejects.toThrow(
    "Missing inventory",
  );
});
