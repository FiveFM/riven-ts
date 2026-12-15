import path from "node:path";
import z from "zod";

const inventory = z.union([
  z.array(z.string()).min(1),
  z
    .record(z.string(), z.string())
    .transform((pairs) => Object.values(pairs))
    .pipe(z.array(z.string()).min(1)),
]);

const titleId = /\{(?<id>(?:tvdb|tmdb)-\d+)\}$/u;
const episode = / - (?<number>s\d{2}e\d{2,})$/iu;

function splitName(file: string) {
  const suffix =
    /(?:\.[a-z]{2,3}(?:-[a-z]{2})?)?\.srt$/iu.exec(file)?.[0] ??
    path.posix.extname(file);

  return { stem: file.slice(0, file.length - suffix.length), suffix };
}

class TitleNames {
  public readonly folder: string;

  public readonly profile: string;

  private readonly names = new Map<string, string>();

  public constructor(folder: string, profile: string) {
    this.folder = folder;
    this.profile = profile;
  }

  public add(number: string, stem: string) {
    const existing = this.names.get(number);

    if (existing && existing !== stem) {
      throw new Error("Conflicting filenames for a library item");
    }

    this.names.set(number, stem);
  }

  public display(file: string) {
    const { stem, suffix } = splitName(file);
    const number = episode.exec(stem)?.groups?.["number"]?.toLowerCase() ?? "";
    const alias = this.names.get(number);

    return alias ? alias + suffix : file;
  }

  public resolve(file: string, nativeFolder: string) {
    const { stem, suffix } = splitName(file);
    const number = episode.exec(stem)?.groups?.["number"]?.toLowerCase() ?? "";

    if (this.names.get(number) !== stem) {
      return file;
    }

    return nativeFolder + (number ? " - " + number : "") + suffix;
  }
}

/** Index prior Plex names by provider ID, independently of changes to title spelling. */
export class LibraryAliases {
  private readonly titles = new Map<string, TitleNames>();

  public constructor(input: unknown, profiles: string[]) {
    for (const relative of inventory.parse(input)) {
      const parts = relative.split("/");
      const [profile, kind, folder, season] = parts;
      const stem = parts.at(-1);
      const id = folder && titleId.exec(folder)?.groups?.["id"];
      const number =
        stem && episode.exec(stem)?.groups?.["number"]?.toLowerCase();
      const movie =
        kind === "movies" && parts.length === 4 && id?.startsWith("tmdb-");
      const show =
        kind === "shows" &&
        parts.length === 5 &&
        id?.startsWith("tvdb-") &&
        number &&
        season === `Season ${number.slice(1, 3)}`;

      if (
        !profile ||
        !profiles.includes(profile) ||
        !id ||
        !folder ||
        !stem ||
        (!movie && !show) ||
        parts.some(
          (part) =>
            !part ||
            part === "." ||
            part === ".." ||
            part.includes("\\") ||
            part.includes("\0") ||
            Buffer.byteLength(part) > 255,
        )
      ) {
        throw new Error("Invalid library alias or unknown profile");
      }

      const title = this.titles.get(id) ?? new TitleNames(folder, profile);

      if (title.folder !== folder || title.profile !== profile) {
        throw new Error("Conflicting folders for a library title");
      }

      title.add(show && number ? number : "", stem);
      this.titles.set(id, title);
    }
  }

  public get(folder: string) {
    const id = titleId.exec(folder)?.groups?.["id"];

    return id ? this.titles.get(id) : undefined;
  }
}
