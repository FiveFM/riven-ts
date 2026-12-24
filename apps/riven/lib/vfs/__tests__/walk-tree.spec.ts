import { plugin } from "@repo/plugin-library-profiles";
import { LibraryAliases } from "@repo/util-plugin-sdk";
import { Show } from "@repo/util-plugin-sdk/dto/entities";
import { PluginSettings } from "@repo/util-plugin-sdk/utilities/plugin-settings";

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { expect } from "vitest";

import { it as baseIt } from "#__tests__/test-context.ts";
import { logger } from "#utilities/logger/logger.ts";
import { getattrSync } from "#vfs/operations/getattr.ts";
import { readDirSync } from "#vfs/operations/readdir.ts";
import { attrCache } from "#vfs/utilities/attr-cache.ts";

import type { LibraryProfiles } from "@repo/util-plugin-sdk";

/** Deeper than any real path, so that a folder which lists itself fails the test instead of hanging it. */
const MAX_DEPTH = 6;

// oxlint-disable-next-line no-bitwise
const dirMode = fs.constants.S_IFDIR | 0o755;
// oxlint-disable-next-line no-bitwise
const fileMode = fs.constants.S_IFREG | 0o644;

const getMode = async (target: string) => {
  const { promise, resolve } = Promise.withResolvers<number | undefined>();

  getattrSync(target, (_error, stats) => {
    resolve(stats?.mode);
  });

  return promise;
};

const readDir = async (target: string) => {
  const { promise, resolve } = Promise.withResolvers<string[] | undefined>();

  readDirSync(target, (_error, names) => {
    resolve(names);
  });

  return promise;
};

/** Lists the mount the way a media server does: stat every name, then open whatever is a directory. */
async function walk(directory = "/"): Promise<string[]> {
  const names = await readDir(directory);

  assert.ok(names, `Unable to list ${directory}`);

  const files: string[] = [];

  for (const name of names) {
    const target = path.join(directory, name);
    const mode = await getMode(target);

    if (mode === dirMode) {
      assert.ok(
        target.split("/").length <= MAX_DEPTH,
        `${target} is nested too deeply`,
      );

      files.push(...(await walk(target)));
    } else {
      assert.equal(mode, fileMode, `${target} is not a file`);

      files.push(target);
    }
  }

  return files;
}

const it = baseIt.extend(
  "library",
  async ({ completedShowContext: { completedShow }, em, factories }) => {
    const [firstSeason] = await completedShow.seasons.load();

    expect.assert(firstSeason);

    const { indexedAt, itemRequest, tvdbId } = completedShow;
    const shared = { indexedAt, itemRequest, tvdbId, show: completedShow };

    const specials = await factories.seasonFactory.createOne({
      ...shared,
      number: 0,
    });

    const added = [
      { season: specials, number: 0 },
      { season: specials, number: 1 },
      { season: specials, number: 64 },
      { season: firstSeason, number: 0 },
    ];

    for (const { season, number } of added) {
      const episode = await factories.episodeFactory.createOne({
        ...shared,
        season,
        number,
        absoluteNumber: 0,
      });

      await factories.mediaEntryFactory.createOne({
        mediaItem: episode,
      });
      await factories.subtitleEntryFactory.createOne({
        mediaItem: episode,
        language: "nl",
      });
    }

    em.clear();

    const folder = completedShow.getPrettyName();
    const file = (season: number, episode: number, suffix: string) => {
      const seasonNumber = season.toString().padStart(2, "0");
      const episodeNumber = episode.toString().padStart(2, "0");

      return `Season ${seasonNumber}/${folder} - s${seasonNumber}e${episodeNumber}${suffix}`;
    };

    const seeded = completedShow.seasons
      .getItems()
      .filter(({ number }) => number > 0)
      .flatMap(({ number }) =>
        Array.from({ length: 10 }, (_, index) =>
          file(number, index + 1, ".mkv"),
        ),
      );

    return {
      show: completedShow,
      folder,
      /** Every file of the show, relative to its folder. */
      files: [
        ...seeded,
        ...added.flatMap(({ season, number }) => [
          file(season.number, number, ".mkv"),
          file(season.number, number, ".nl.srt"),
        ]),
      ],
    };
  },
);

const under = (root: string, files: string[]) =>
  files.map((file) => `${root}/${file}`);

it.beforeEach(({ services: { vfsService } }) => {
  attrCache.clear();

  return () => {
    vfsService.setLibraryProfiles(undefined);
  };
});

it("lists every episode once without library profiles", async ({
  library: { folder, files },
}) => {
  const found = await walk();

  expect(found.toSorted()).toStrictEqual(
    under(`/shows/${folder}`, files).toSorted(),
  );
});

it.for([
  { genres: ["Anime"], profile: "anime" },
  { genres: ["Drama"], profile: "non_anime" },
])(
  "lists every episode once under the $profile profile",
  async (
    { genres, profile },
    { em, library: { show, folder, files }, services: { vfsService } },
  ) => {
    await em.nativeUpdate(Show, { id: show.id }, { genres });

    const prefix = "REPO_PLUGIN_LIBRARY_PROFILES";
    const settings = new PluginSettings({}, [prefix], logger, false);

    settings.set(
      prefix,
      plugin.settingsSchema,
      plugin.settingsSchema.parse({}),
      [],
    );

    const profiles = await plugin.libraryProfiles?.(settings);

    expect.assert(profiles);
    vfsService.setLibraryProfiles(profiles);

    const found = await walk();

    expect(found.toSorted()).toStrictEqual(
      [
        ...under(`/shows/${folder}`, files),
        ...under(`/${profile}/shows/${folder}`, files),
      ].toSorted(),
    );
  },
);

it("lists every episode once when a profile keeps old Plex names", async ({
  library: { show, folder, files },
  services: { vfsService },
}) => {
  const oldFolder = `Old name (1999) {tvdb-${show.tvdbId}}`;
  const oldNames = ["s00e00", "s00e64", "s01e00", "s01e02"];
  const names = ["old", "other"];

  const profiles: LibraryProfiles = {
    names,
    aliases: new LibraryAliases(
      oldNames.map(
        (number) =>
          `old/shows/${oldFolder}/Season ${number.slice(1, 3)}/Old name - ${number}`,
      ),
      names,
    ),
    select: () => "other",
  };

  vfsService.setLibraryProfiles(profiles);

  const renamed = files.map((file) =>
    oldNames.some((number) => file.includes(` - ${number}.`))
      ? file.replace(folder, "Old name")
      : file,
  );

  const found = await walk();

  expect(found.toSorted()).toStrictEqual(
    [
      ...under(`/shows/${folder}`, files),
      ...under(`/old/shows/${oldFolder}`, renamed),
    ].toSorted(),
  );
});
