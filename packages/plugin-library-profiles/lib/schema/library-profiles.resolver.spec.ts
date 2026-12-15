import { it as baseIt } from "@repo/util-plugin-testing/plugin-test-context";

import assert from "node:assert";
import { expect } from "vitest";

import { plugin } from "../index.ts";

const it = baseIt.override("plugin", plugin);

it("returns the active provider's folder names", async ({
  gqlContext,
  gqlServer,
  settings,
  dataSourceMap,
}) => {
  const active = {
    dataSources: dataSourceMap,
    libraryProfiles: await plugin.libraryProfiles?.(settings),
  };

  gqlContext.plugins.set(plugin.name, active);

  const { body } = await gqlServer.executeOperation(
    { query: "{ libraryProfileNames }" },
    { contextValue: gqlContext },
  );

  assert.ok(body.kind === "single");

  expect(body.singleResult.errors).toBeUndefined();
  expect(body.singleResult.data?.["libraryProfileNames"]).toStrictEqual([
    "anime",
    "non_anime",
  ]);
});
