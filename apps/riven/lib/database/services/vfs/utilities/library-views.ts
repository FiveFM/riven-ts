import { Movie, Show } from "@repo/util-plugin-sdk/dto/entities";

import Fuse from "@zkochan/fuse-native";

import { FuseError } from "#vfs/errors/fuse-error.ts";

import { PersistentDirectory } from "../schemas/persistent-directory.schema.ts";

import type { EntityManager } from "@mikro-orm/core";
import type { LibraryProfiles } from "@repo/util-plugin-sdk";

function missing(): never {
  throw new FuseError(Fuse.ENOENT, "Title outside library profile");
}

async function loadTitles(
  em: EntityManager,
  kind: PersistentDirectory,
  ids: string[],
) {
  if (kind === "movies") {
    const rows = await em.find(
      Movie,
      { tmdbId: { $in: ids } },
      { fields: ["tmdbId", "genres", "language", "title", "year"] },
    );

    return rows.map((row) => ({
      id: row.tmdbId,
      folder: row.getPrettyName(),
      title: {
        type: "movie" as const,
        genres: row.genres,
        language: row.language,
      },
    }));
  }

  const rows = await em.find(
    Show,
    { tvdbId: { $in: ids } },
    { fields: ["tvdbId", "genres", "language", "title", "year"] },
  );

  return rows.map((row) => ({
    id: row.tvdbId,
    folder: row.getPrettyName(),
    title: {
      type: "show" as const,
      genres: row.genres,
      language: row.language,
    },
  }));
}

export class LibraryViews {
  private readonly profiles: LibraryProfiles;

  public constructor(profiles: LibraryProfiles) {
    this.profiles = profiles;
  }

  public get names() {
    return this.profiles.names;
  }

  public parse(path: string) {
    const [, name, kind, title] = path.split("/");

    if (!name || !this.names.includes(name)) {
      return;
    }

    if (path === `/${name}`) {
      return { name, source: "/", kind: undefined, title: undefined };
    }

    const directory = PersistentDirectory.safeParse(kind);

    if (
      !directory.success ||
      path
        .split("/")
        .slice(1)
        .some((part) => !part || part === "." || part === "..")
    ) {
      return missing();
    }

    return {
      name,
      source: path.slice(name.length + 1),
      kind: directory.data,
      title,
    };
  }

  public async resolve(em: EntityManager, path: string) {
    const view = this.parse(path);

    if (!view) {
      return path;
    }

    if (!view.kind || !view.title) {
      return view.source;
    }

    const [native] = await this.match(em, view.name, view.kind, [view.title]);

    if (!native) {
      return missing();
    }

    const alias = this.profiles.aliases?.get(native);

    if (alias) {
      if (alias.folder !== view.title) {
        return missing();
      }

      const parts = view.source.split("/");

      parts[2] = native;

      const index = view.kind === "movies" ? 3 : 4;
      const file = parts[index];

      if (file) {
        parts[index] = alias.resolve(file, native);
      }

      return parts.join("/");
    }

    return view.source;
  }

  public async list(em: EntityManager, path: string, entries: string[]) {
    const view = this.parse(path);

    if (!view?.kind) {
      return entries;
    }

    if (!view.title) {
      const folders = await this.match(em, view.name, view.kind, entries);

      return folders.map(
        (folder) => this.profiles.aliases?.get(folder)?.folder ?? folder,
      );
    }

    const alias = this.profiles.aliases?.get(view.title);

    return alias ? entries.map((file) => alias.display(file)) : entries;
  }

  private async match(
    em: EntityManager,
    name: string,
    kind: PersistentDirectory,
    titles: string[],
  ) {
    const movies = kind === "movies";
    const pattern = movies ? /\{tmdb-(?<id>\d+)\}$/u : /\{tvdb-(?<id>\d+)\}$/u;
    const ids = titles.map((title) => pattern.exec(title)?.groups?.["id"]);
    const uniqueIds = [...new Set(ids.filter((id) => id !== undefined))];
    const matches = new Map<string, string>();

    // Bound the query size and avoid fetching metadata once per directory entry.
    const batchSize = 1000;

    for (let offset = 0; offset < uniqueIds.length; offset += batchSize) {
      const batch = uniqueIds.slice(offset, offset + batchSize);

      const rows = await loadTitles(em, kind, batch);

      for (const { id, title, folder } of rows) {
        const alias = this.profiles.aliases?.get(folder);

        if ((alias?.profile ?? this.profiles.select(title)) === name) {
          matches.set(id, folder);
        }
      }
    }

    return titles.flatMap((original, index) => {
      const folder = matches.get(ids[index] ?? "");

      if (!folder) {
        return [];
      }

      return this.profiles.aliases?.get(folder) ? [folder] : [original];
    });
  }
}
