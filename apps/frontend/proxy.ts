import { NextResponse } from "next/server";

import { GET_INSTANCE_SETUP_REQUIRED } from "#app/_queries/get-instance-setup-required.query.ts";
import { privateEnvironment } from "#environment/private-environment.schema.ts";
import { getServerSession } from "#lib/auth/server-session.ts";
import { getClient } from "#lib/graphql/client.ts";

import type { AppRoutes, RedirectRoutes } from "./.next/types/routes";
import type { NextRequest, ProxyConfig } from "next/server";

const paths = {
  login: "/login",
  home: "/",
  instanceSetup: "/setup",
} as const satisfies Record<string, AppRoutes | RedirectRoutes>;

const SETUP_COMPLETE_CACHE_TTL_MS = 5 * 60 * 1000;
let setupNotRequiredUntil = 0;

async function isInstanceSetupRequired(pathname: string): Promise<boolean> {
  const canUseCache =
    process.env.NODE_ENV === "production" &&
    process.env.ENABLE_MOCKS !== "true" &&
    !pathname.startsWith(paths.instanceSetup);

  if (canUseCache && performance.now() < setupNotRequiredUntil) {
    return false;
  }

  const { data } = await getClient().query({
    query: GET_INSTANCE_SETUP_REQUIRED,
  });

  const setupRequired = Boolean(data?.instanceStatus.setupRequired);

  if (canUseCache && data?.instanceStatus.setupRequired === false) {
    setupNotRequiredUntil = performance.now() + SETUP_COMPLETE_CACHE_TTL_MS;
  } else if (setupRequired) {
    setupNotRequiredUntil = 0;
  }

  return setupRequired;
}

export async function proxy(request: NextRequest) {
  if (
    request.nextUrl.pathname === "/graphql" ||
    request.nextUrl.pathname.startsWith("/api/auth")
  ) {
    const rewriteUrl = new URL(
      request.nextUrl.pathname,
      privateEnvironment.BACKEND_URL,
    );

    rewriteUrl.search = request.nextUrl.search;

    return NextResponse.rewrite(rewriteUrl);
  }

  const session = await getServerSession();

  if (!session && request.nextUrl.pathname !== paths.login) {
    return NextResponse.redirect(new URL(paths.login, request.url));
  } else if (session && request.nextUrl.pathname === paths.login) {
    return NextResponse.redirect(new URL(paths.home, request.url));
  } else if (session?.user.role === "admin") {
    const setupRequired = await isInstanceSetupRequired(
      request.nextUrl.pathname,
    );

    if (
      !request.nextUrl.pathname.startsWith(paths.instanceSetup) &&
      setupRequired
    ) {
      return NextResponse.redirect(new URL(paths.instanceSetup, request.url));
    } else if (
      request.nextUrl.pathname.startsWith(paths.instanceSetup) &&
      !setupRequired
    ) {
      return NextResponse.redirect(new URL(paths.home, request.url));
    }
  }

  return NextResponse.next();
}

export const config: ProxyConfig = {
  matcher: [
    // Skip Next.js internals and static public assets (including `mockServiceWorker.js`)
    "/((?!_next/static|_next/image|rating-logos/|(?:file|globe|next|vercel|window)[.]svg$|favicon[.]ico$|sitemap[.]xml$|robots[.]txt$|mockServiceWorker[.]js$).*)",
  ],
};
