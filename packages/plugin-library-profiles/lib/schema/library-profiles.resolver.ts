import { PluginContext } from "@repo/util-plugin-sdk";

import { Authorized, Query, Resolver } from "type-graphql";

import { pluginConfig } from "../library-profiles-plugin.config.ts";

import type { LibraryProfiles } from "@repo/util-plugin-sdk";

@Authorized()
@Resolver()
export class LibraryProfilesResolver {
  @Query(() => [String])
  public libraryProfileNames(
    @PluginContext(pluginConfig.name) context: {
      libraryProfiles: LibraryProfiles;
    },
  ) {
    return context.libraryProfiles.names;
  }
}
