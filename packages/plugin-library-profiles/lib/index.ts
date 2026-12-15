import packageJson from "../package.json" with { type: "json" };
import { createLibraryProfiles } from "./create-library-profiles.ts";
import { pluginConfig } from "./library-profiles-plugin.config.ts";
import { LibraryProfilesSettings } from "./library-profiles-settings.schema.ts";
import { LibraryProfilesResolver } from "./schema/library-profiles.resolver.ts";

import type { RivenPlugin } from "@repo/util-plugin-sdk";

export const plugin: RivenPlugin = {
  name: pluginConfig.name,
  version: packageJson.version,
  resolvers: [LibraryProfilesResolver],
  hooks: {},
  settingsSchema: LibraryProfilesSettings,
  validator: ({ settings }) =>
    Promise.resolve(
      LibraryProfilesSettings.safeParse(settings.get(LibraryProfilesSettings))
        .success,
    ),
  libraryProfiles: (settings) =>
    createLibraryProfiles(settings.get(LibraryProfilesSettings)),
};
