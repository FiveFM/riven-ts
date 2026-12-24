# Riven TS with library profiles

This fork tracks selected changes from [Riven TS](https://github.com/rivenmedia/riven-ts). The default branch contains the application and its Docker build. Keep credentials, deployment files, track state and library inventories outside the repository.

- The [Library Profiles plugin](packages/plugin-library-profiles/README.md) exposes separate virtual movie and show folders. It supports fresh installations and optional historical Plex names.
- VFS reads preserve chunk order across cache misses and eviction. Three-digit episodes keep their complete episode number.
- SubDL maps Dutch subtitles to the language code `nl`.
- Set `RIVEN_PREFER_AUDIO=true` to prefer English releases, Japanese then English for anime, and 4K HDR within each language tier. Unlabelled releases remain eligible as a fallback. Explicitly tagged releases with only other languages are skipped. These are filename hints.
- The image includes optional Plex track and sign-in helpers at `/opt/tracks.mjs` and `/opt/plex-login.mjs`. They run as separate services only when configured. The track helper stores its progress in `/state` and prefers Dutch subtitles. The sign-in helper requires an HTTPS origin and shares the application's network namespace.
- Missing items are searched for hourly on the first day, every 6 hours for a week and daily up to 30 days, then marked as failed. Restarts never add searches. This replaces upstream's maximum failed attempts and scrape cooldown settings.

## Upstream pull requests

Reviewed on 2026-12-24, before upstream merged any of them. Expect conflicts here if it does.

- [#441](https://github.com/rivenmedia/riven-ts/pull/441) and [#442](https://github.com/rivenmedia/riven-ts/pull/442) are included, with extra fixes for episode 0, simultaneous blacklisting and dead season packs.
- [#443](https://github.com/rivenmedia/riven-ts/pull/443) is solved differently, as the attempt limit it moves no longer exists here.
- [#444](https://github.com/rivenmedia/riven-ts/pull/444) is included without `clearCompletedItemJobs`, which can remove jobs that are still needed.
- [#439](https://github.com/rivenmedia/riven-ts/pull/439) is left out. Its numbering source rarely differs from TVDB, and can match specials to the wrong file when it does.

## Updating

Merge a selected upstream revision into this fork's main branch. Resolve any conflicts, review migrations and build a new image from the fork. Keep the prior image and a database backup until validation is complete. A merge alone does not replace a running container.

Before replacing Riven, pause services that consume the mount, unmount FUSE from inside the running Riven container and verify the host mount is clear. Start the new image, check its library paths and then resume the consumers. Recreate services sharing the application network namespace after changing the application container.
