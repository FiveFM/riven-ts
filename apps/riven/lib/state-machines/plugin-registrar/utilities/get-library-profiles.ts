import type { ValidPluginMap } from "#types/plugins.ts";

export function getLibraryProfiles(plugins: ValidPluginMap) {
  const providers = [...plugins.values()].filter(
    (plugin) => plugin.libraryProfiles,
  );

  if (providers.length > 1) {
    throw new Error("Only one plugin can provide library profiles");
  }

  return providers[0]?.libraryProfiles;
}
