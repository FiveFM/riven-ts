import { EnsureRequestContext } from "@mikro-orm/decorators/legacy";

import { BaseService } from "#database/services/core/base-service.ts";

import { PathInfo } from "./schemas/path-info.schema.ts";
import { getVfsDirectoryEntryPaths } from "./utilities/get-vfs-directory-entry-paths.ts";
import { getVfsEntryStat } from "./utilities/get-vfs-entry-stat.ts";
import { getVfsMediaEntry } from "./utilities/get-vfs-media-entry.ts";
import { getVfsSubtitleEntry } from "./utilities/get-vfs-subtitle-entry.ts";
import { LibraryViews } from "./utilities/library-views.ts";

import type { FindOneOptions } from "@mikro-orm/core";
import type { LibraryProfiles } from "@repo/util-plugin-sdk";
import type { MediaEntry } from "@repo/util-plugin-sdk/dto/entities";

export class VfsService extends BaseService {
  private views?: LibraryViews | undefined;

  public setLibraryProfiles(profiles: LibraryProfiles | undefined) {
    this.views = profiles && new LibraryViews(profiles);
  }

  @EnsureRequestContext()
  public async parsePath(path: string) {
    const source = this.views ? await this.views.resolve(this.em, path) : path;

    return PathInfo.parse(source);
  }

  @EnsureRequestContext()
  public async getMediaEntry<
    Hint extends string = never,
    Fields extends string = never,
    Excludes extends string = never,
  >(
    pathInfo: PathInfo,
    options?: FindOneOptions<MediaEntry, Hint, Fields, Excludes>,
  ) {
    return getVfsMediaEntry(this.em, pathInfo, options);
  }

  @EnsureRequestContext()
  public async getSubtitleEntry(pathInfo: PathInfo) {
    return getVfsSubtitleEntry(this.em, pathInfo);
  }

  @EnsureRequestContext()
  public async getVfsEntry(path: string) {
    const pathInfo = await this.parsePath(path);

    if (pathInfo.pathType === "subtitle-file") {
      return this.getSubtitleEntry(pathInfo);
    }

    return this.getMediaEntry(pathInfo);
  }

  @EnsureRequestContext()
  public async getEntryStat(path: string) {
    const { views } = this;

    if (!views) {
      return getVfsEntryStat(this.em, path);
    }

    const source = await views.resolve(this.em, path);
    const stat = await getVfsEntryStat(this.em, source);

    if (path === "/") {
      return { ...stat, nlink: stat.nlink + views.names.length };
    }

    return stat;
  }

  @EnsureRequestContext()
  public async getDirectoryEntryPaths(path: string) {
    const { views } = this;

    if (!views) {
      return getVfsDirectoryEntryPaths(this.em, path);
    }

    if (path === "/") {
      return [
        ...(await getVfsDirectoryEntryPaths(this.em, path)),
        ...views.names,
      ];
    }

    const entries = await getVfsDirectoryEntryPaths(
      this.em,
      await views.resolve(this.em, path),
    );

    return views.list(this.em, path, entries);
  }
}
