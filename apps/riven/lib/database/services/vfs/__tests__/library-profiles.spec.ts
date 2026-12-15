import { plugin } from "@repo/plugin-library-profiles";
import { LibraryAliases } from "@repo/util-plugin-sdk";
import { MediaEntry, SubtitleEntry } from "@repo/util-plugin-sdk/dto/entities";
import { PluginSettings } from "@repo/util-plugin-sdk/utilities/plugin-settings";

import { expect } from "vitest";

import { it as baseIt } from "#__tests__/test-context.ts";
import { logger } from "#utilities/logger/logger.ts";

const it = baseIt.extend("vfs", async ({ services }, { onCleanup }) => {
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
  services.vfsService.setLibraryProfiles(profiles);
  onCleanup(() => {
    services.vfsService.setLibraryProfiles(undefined);
  });

  return services.vfsService;
});

it("leaves native roots unchanged when disabled", async ({
  services: { vfsService },
}) => {
  await expect(vfsService.getDirectoryEntryPaths("/")).resolves.toStrictEqual([
    "movies",
    "shows",
  ]);
});

it("exposes each movie once and checks direct access", async ({
  vfs,
  completedMovieContext: { completedMovie },
  em,
}) => {
  const entry = await em.findOneOrFail(MediaEntry, {
    mediaItem: completedMovie.id,
  });
  const file = `/movies/${entry.path}`;
  const folders = await vfs.getDirectoryEntryPaths("/movies");
  const anime = await vfs.getDirectoryEntryPaths("/anime/movies");
  const regular = await vfs.getDirectoryEntryPaths("/non_anime/movies");

  expect(folders).toHaveLength(1);
  expect([...anime, ...regular]).toStrictEqual(folders);

  const included = anime.length > 0 ? "/anime" : "/non_anime";
  const excluded = anime.length > 0 ? "/non_anime" : "/anime";

  await expect(vfs.getVfsEntry(included + file)).resolves.toMatchObject({
    id: entry.id,
  });

  await expect(vfs.getEntryStat(excluded + file)).rejects.toThrow(
    "outside library profile",
  );
  await expect(vfs.parsePath(excluded + file)).rejects.toThrow(
    "outside library profile",
  );
  await expect(vfs.getDirectoryEntryPaths("/anime/../movies")).rejects.toThrow(
    "outside library profile",
  );

  await expect(vfs.getDirectoryEntryPaths("/")).resolves.toStrictEqual([
    "movies",
    "shows",
    "anime",
    "non_anime",
  ]);
  await expect(vfs.getDirectoryEntryPaths("/anime")).resolves.toStrictEqual([
    "movies",
    "shows",
  ]);
});

it("places episodes and subtitles under the parent show", async ({
  vfs,
  completedShowContext: { episodes, completedShow },
  em,
  services: { subtitlesService },
}) => {
  const [episode] = episodes;

  expect.assert(episode);

  completedShow.genres = ["Anime"];
  await em.persist(completedShow).flush();

  const entry = await em.findOneOrFail(MediaEntry, { mediaItem: episode.id });

  await subtitlesService.saveSubtitles(
    episode.id,
    new Map([
      [
        "en",
        {
          language: "en",
          content: "test",
          fileHash: "hash",
          fileSize: 4,
          sourceProvider: "test",
        },
      ],
    ]),
  );

  const subtitle = await em.findOneOrFail(SubtitleEntry, {
    mediaItem: episode.id,
  });

  await expect(
    vfs.getDirectoryEntryPaths("/anime/shows"),
  ).resolves.toStrictEqual([completedShow.getPrettyName()]);
  await expect(
    vfs.getDirectoryEntryPaths("/non_anime/shows"),
  ).resolves.toStrictEqual([]);
  await expect(
    vfs.getVfsEntry(`/anime/shows/${entry.path}`),
  ).resolves.toMatchObject({ id: entry.id });
  await expect(
    vfs.getVfsEntry(`/anime/shows/${subtitle.path}`),
  ).resolves.toMatchObject({ id: subtitle.id });

  await expect(
    vfs.getVfsEntry(`/non_anime/shows/${entry.path}`),
  ).rejects.toThrow("outside library profile");
});

it("keeps a legacy show's folder, episode and Dutch subtitle after a title change", async ({
  vfs,
  completedShowContext: { episodes, completedShow },
  services: { subtitlesService },
  em,
}) => {
  const [episode] = episodes;

  expect.assert(episode);

  const entry = await em.findOneOrFail(MediaEntry, { mediaItem: episode.id });
  const [, season, filename] = entry.path.split("/");

  expect.assert(filename && season);

  const number = /s\d{2}e\d+/u.exec(filename)?.[0];

  expect.assert(number);

  const folder = `Old name (1999) {tvdb-${completedShow.tvdbId}}`;
  const dir = `anime/shows/${folder}/${season}`;
  const old = `${dir}/Old name - ${number}`;
  const media = `/${old}${filename.slice(filename.lastIndexOf("."))}`;

  vfs.setLibraryProfiles({
    names: ["anime", "other"],
    aliases: new LibraryAliases([old], ["anime", "other"]),
    select: () => "other",
  });

  await subtitlesService.saveSubtitles(
    episode.id,
    new Map([
      [
        "nl",
        {
          language: "nl",
          content: "test",
          fileHash: "hash",
          fileSize: 4,
          sourceProvider: "test",
        },
      ],
    ]),
  );

  await expect(
    vfs.getDirectoryEntryPaths("/anime/shows"),
  ).resolves.toStrictEqual([folder]);
  await expect(
    vfs.getDirectoryEntryPaths("/other/shows"),
  ).resolves.toStrictEqual([]);
  await expect(
    vfs.getDirectoryEntryPaths(`/anime/shows/${folder}`),
  ).resolves.toContain(season);
  await expect(vfs.getDirectoryEntryPaths(`/${dir}`)).resolves.toStrictEqual(
    expect.arrayContaining([
      media.split("/").at(-1),
      `Old name - ${number}.nl.srt`,
    ]),
  );
  await expect(vfs.getEntryStat(media)).resolves.toBeDefined();
  await expect(vfs.getVfsEntry(media)).resolves.toMatchObject({ id: entry.id });
  await expect(vfs.getVfsEntry(`/${old}.nl.srt`)).resolves.toMatchObject({
    language: "nl",
  });
  await expect(vfs.getVfsEntry(`/shows/${entry.path}`)).resolves.toMatchObject({
    id: entry.id,
  });
  await expect(
    vfs.getVfsEntry(media.replace("/anime/", "/other/")),
  ).rejects.toThrow("outside library profile");
});
