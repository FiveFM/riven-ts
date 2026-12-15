import { randomBytes } from "node:crypto";
import http from "node:http";

const origin = new URL(process.env.LOGIN_ORIGIN);
const client = process.env.PLEX_CLIENT_ID;
const backend = new URL(process.env.LOGIN_BACKEND);
if (origin.protocol !== "https:" || backend.hostname !== "127.0.0.1" || !client)
  throw Error("Invalid login settings");
const callback = new URL("/api/plex/callback", origin);
const pending = new Map();
const cookieName = "__Host-riven-plex";
const cookie = (value, age) =>
  cookieName +
  "=" +
  value +
  "; Path=/; Max-Age=" +
  age +
  "; Secure; HttpOnly; SameSite=Lax";
const random = () => randomBytes(32).toString("base64url");
const cleanup = () => {
  for (const [id, entry] of pending)
    if (entry.until < Date.now()) pending.delete(id);
};
setInterval(cleanup, 60000).unref();

async function handle(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const go = (dest, cookies = []) => {
    res.writeHead(303, { Location: dest, "Set-Cookie": cookies });
    res.end();
  };
  const fail = () => go("/login?error=plex_login_failed", [cookie("", 0)]);
  if (req.method !== "GET" || req.headers.host !== origin.host)
    return res.writeHead(404).end();
  const url = new URL(req.url, origin);
  if (url.origin !== origin.origin) return fail();
  const getCookie = (name) =>
    req.headers.cookie
      ?.split(/;\s*/)
      .find((s) => s.startsWith(name + "="))
      ?.slice(name.length + 1);
  const stateCookie = getCookie("riven.state");
  if (url.pathname === "/api/plex/authorize") {
    const state = url.searchParams.get("state");
    if (
      !state ||
      !/^[a-zA-Z0-9_-]{16,128}$/.test(state) ||
      !stateCookie?.startsWith(state + ".") ||
      url.searchParams.get("client_id") !== client ||
      url.searchParams.get("redirect_uri") !== callback.href ||
      url.searchParams.get("response_type") !== "code" ||
      pending.size >= 100
    )
      return fail();
    const result = await fetch("https://plex.tv/api/v2/pins", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        Accept: "application/json",
        "X-Plex-Product": "Riven Media",
        "X-Plex-Client-Identifier": client,
      },
      body: new URLSearchParams({ strong: "true" }),
    });
    if (!result.ok) throw Error("PIN request failed");
    const pin = await result.json();
    if (
      !Number.isSafeInteger(pin.id) ||
      !/^[a-zA-Z0-9_-]{12,128}$/.test(pin.code)
    )
      throw Error("Invalid PIN response");
    const key = random(),
      nonce = random();
    pending.set(key, {
      nonce,
      state,
      stateCookie,
      id: pin.id,
      code: pin.code,
      until: Date.now() + 240000,
    });
    const dest = new URL("https://app.plex.tv/auth");
    const forward = new URL(callback);
    forward.searchParams.set("flow", nonce);
    dest.hash =
      "?" +
      new URLSearchParams({
        clientID: client,
        code: pin.code,
        "context[device][product]": "Riven Media",
        forwardUrl: forward.href,
      });
    console.log("Redirecting to Plex");
    return go(dest.href, [cookie(key, 240)]);
  }
  if (url.pathname !== "/api/plex/callback") return res.writeHead(404).end();
  const key = getCookie(cookieName);
  const entry = pending.get(key);
  if (
    !entry ||
    entry.until < Date.now() ||
    url.searchParams.get("flow") !== entry.nonce ||
    stateCookie !== entry.stateCookie
  )
    return fail();
  pending.delete(key);

  // Riven handles provider verification, state signature, account linking and sessions.
  // This route only translates the Plex PIN response to the installed provider's format.
  const target = new URL("/api/auth/callback/plex", backend);
  target.search = new URLSearchParams({
    state: entry.state,
    code: entry.id + ":" + entry.code,
  });
  const response = await fetch(target, {
    redirect: "manual",
    signal: AbortSignal.timeout(20000),
    headers: {
      cookie: "riven.state=" + entry.stateCookie,
      "x-forwarded-host": origin.host,
      "x-forwarded-proto": "https",
    },
  });
  const location = response.headers.get("location");
  await response.body?.cancel();
  const next = location && new URL(location, origin);
  if (
    !next ||
    next.origin !== origin.origin ||
    next.searchParams.has("error") ||
    ![302, 303, 307].includes(response.status)
  ) {
    console.warn("Riven rejected callback", response.status);
    return fail();
  }
  const cookies = response.headers
    .getSetCookie()
    .map((s) => (/;\s*secure(?:;|$)/i.test(s) ? s : s + "; Secure"));
  console.log("Riven accepted callback");
  go(next.href, [cookie("", 0), ...cookies]);
}
http
  .createServer((req, res) =>
    handle(req, res).catch(() => {
      console.error("Plex login unavailable");
      if (!res.headersSent)
        res.writeHead(503, { "Content-Type": "text/plain" });
      res.end("Plex sign-in unavailable. Retry from the Riven login page.");
    }),
  )
  .listen(Number(process.env.PORT), "0.0.0.0");
