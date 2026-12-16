import { getSessionCookie } from "better-auth/cookies";
import { cookies } from "next/headers";
import { cache } from "react";

import { authClient } from "./client.ts";

import type { Session } from "./client.ts";

const SESSION_CACHE_TTL_MS = 15_000;
const MAX_SESSION_CACHE_ENTRIES = 256;

interface CachedSession {
  session: Session | null;
  expiresAt: number;
}

const sessionCache = new Map<string, CachedSession>();

function shouldUseMemoryCache(): boolean {
  return (
    process.env.NODE_ENV === "production" && process.env.ENABLE_MOCKS !== "true"
  );
}

function pruneExpiredSessions(now: number) {
  if (sessionCache.size <= MAX_SESSION_CACHE_ENTRIES) {
    return;
  }

  for (const [key, entry] of sessionCache) {
    if (entry.expiresAt <= now) {
      sessionCache.delete(key);
    }
  }

  if (sessionCache.size > MAX_SESSION_CACHE_ENTRIES) {
    const oldestKey = sessionCache.keys().next().value;

    if (oldestKey !== undefined) {
      sessionCache.delete(oldestKey);
    }
  }
}

async function getCookiesString(): Promise<string> {
  const cookieStore = await cookies();

  return cookieStore.toString();
}

async function readSessionCookieToken(
  cookieHeader?: string | null,
): Promise<string | null> {
  const rawCookie = cookieHeader ?? (await getCookiesString());

  if (!rawCookie) {
    return null;
  }

  return getSessionCookie(new Headers({ cookie: rawCookie }), {
    cookiePrefix: "riven",
  });
}

/**
 * Fetches the current Better Auth session on the server with short-lived
 * in-memory caching keyed by the signed session token cookie in production.
 *
 * When a user logs out or switches accounts, the cookie changes or disappears,
 * immediately bypassing any cached entry. Non-production and mock runs always
 * query the backend directly so test assertions see immediate changes.
 */
export async function getCachedServerSession(
  cookieHeader?: string | null,
): Promise<Session | null> {
  if (!shouldUseMemoryCache()) {
    const { data } = await authClient.getSession();

    return data ?? null;
  }

  const token = await readSessionCookieToken(cookieHeader);

  if (!token) {
    return null;
  }

  const now = performance.now();
  const cached = sessionCache.get(token);

  if (cached && cached.expiresAt > now) {
    return cached.session;
  }

  const { data } = await authClient.getSession();
  const session = data ?? null;

  if (session) {
    pruneExpiredSessions(now);
    sessionCache.set(token, {
      session,
      expiresAt: now + SESSION_CACHE_TTL_MS,
    });
  } else {
    sessionCache.delete(token);
  }

  return session;
}

/**
 * Request-memoized wrapper around `getCachedServerSession` for React Server Components.
 */
export const getServerSession = cache(async () => getCachedServerSession());
