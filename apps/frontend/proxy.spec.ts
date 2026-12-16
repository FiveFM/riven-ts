import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

import { config, proxy } from "./proxy.ts";

import type * as GraphQLClient from "#lib/graphql/client.ts";

// Only the matcher is under test. Apollo's RSC client only loads under the `react-server` condition.
vi.mock(import("#lib/graphql/client.ts"), () => ({
  getClient: vi.fn<typeof GraphQLClient.getClient>(),
}));

it.for([
  "/login",
  "/queues",
  "/graphql",
  "/details/media/movie/1.svg",
  "/api/auth/callback/plex.png",
])("checks the session on %s", (url) => {
  expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
});

// A service worker's script can't be redirected, so a redirect to the login page would stop the mocks starting there
it("leaves the mock service worker's script alone", () => {
  expect(
    unstable_doesMiddlewareMatch({ config, url: "/mockServiceWorker.js" }),
  ).toBe(false);
});

it.for(["/rating-logos/imdb.svg", "/globe.svg", "/favicon.ico"])(
  "skips middleware on static asset %s",
  (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  },
);

it.for(["/api/auth/callback/plex", "/graphql"])(
  "preserves query parameters when forwarding %s",
  async (path) => {
    const request = new NextRequest(
      `https://riven.example.org${path}?state=a%2Bb&flag=1&flag=2`,
    );
    const response = await proxy(request);
    const target = response.headers.get("x-middleware-rewrite");

    expect.assert(target);
    expect(new URL(target).search).toBe(request.nextUrl.search);
  },
);
