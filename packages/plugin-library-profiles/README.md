# Library Profiles

This Riven TS workspace plugin selects a virtual library folder from a movie or show's original metadata. It adds no network requests, database tables or media copies.

## Enable

Use a build that includes the library profile SDK capability and the matching VFS changes. Add `library-profiles` to the existing `RIVEN_SETTING__enabledPlugins` array and restart Riven while playback is idle. No API credentials are required for this plugin.

The default folders are `anime/movies`, `anime/shows`, `non_anime/movies` and `non_anime/shows` inside the existing mount. The original `movies` and `shows` roots still contain everything. Profiles organize files and do not restrict access.

## How it works

The SDK validates the provider's folder names, and core passes it a top-level title's type, original language and genres. The same selection applies to directory listings, file lookups, subtitles and Plex refreshes. The plugin never receives a filesystem path or a database connection. Only one enabled provider can own the virtual roots.

Use the authenticated GraphQL query `{ libraryProfileNames }` to see the registered folders. See [settings](docs/plugins/library-profiles/settings.mdx) for examples. Changes to classification require a restart and library scan.

## Development

From the repository root, run `pnpm turbo test --filter=@repo/plugin-library-profiles` for the classification tests. The Riven tests cover registration, file lookup, opening files and download events. The Plex plugin tests cover library refreshes.

Fresh installations need no historical data. If Plex already indexes an older Python Riven library, [import its names](docs/plugins/library-profiles/settings.mdx#keep-existing-plex-names) to keep those profile paths. This optional step only changes the names Plex sees. The media must already exist in Riven TS. Release ranking, track selection and provider behavior stay unchanged.
