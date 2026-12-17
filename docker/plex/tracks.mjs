import { readFile, writeFile, rename, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

export function choices(streams, anime) {
  const full = streams.filter(
    (s) =>
      !s.forced &&
      !s.visualImpaired &&
      !/commentary|description|descriptive/i.test(s.title ?? ""),
  );
  const find = (type, codes, codecs) =>
    full.find(
      (s) =>
        Number(s.streamType) === type &&
        codes.includes(s.languageCode) &&
        (!codecs || codecs.includes(s.codec)),
    );
  const dutch = ["nld", "dut"];
  return {
    audioStreamID: (anime && find(2, ["jpn"])) || find(2, ["eng"]),
    subtitleStreamID:
      find(3, dutch, ["srt", "subrip"]) ||
      find(3, dutch, ["webvtt", "ass", "ssa"]) ||
      find(3, dutch),
  };
}

const stateFile = "/state/tracks.json";
const root =
  process.env.PLEX_LIBRARY_ROOT === "/mount" ? "/mount/" : "/vfs/mount/";
const {
  PLEX_BASE,
  PLEX_MACHINE,
  RIVEN_PLUGIN_SETTING__REPO_PLUGIN_PLEX__plexToken: token,
} = process.env;

function normalizeTitle(value) {
  return String(value)
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function matchesEpisode(title, episode) {
  const series = normalizeTitle(episode.grandparentTitle ?? "");

  if (!series || typeof title !== "string") {
    return false;
  }

  const match =
    /\bs(?<season>\d{1,3})[ ._-]*e(?<episode>\d{1,4})\b/iu.exec(title) ??
    /\b(?<season>\d{1,3})x(?<episode>\d{1,4})\b/iu.exec(title);

  if (
    !match ||
    /^(?:[ ._-]*e\d|[-+]\d)/iu.test(title.slice(match.index + match[0].length))
  ) {
    return false;
  }

  const prefix = normalizeTitle(title.slice(0, match.index));

  return (
    (prefix === series || prefix.replace(/ (?:19|20)\d{2}$/u, "") === series) &&
    Number(match.groups.season) === episode.parentIndex &&
    Number(match.groups.episode) === episode.index
  );
}

// Use the server's own subtitle search when neither SubDL nor the file has Dutch.
export function fallback(offers, media, episode) {
  const score = (offer) =>
    Number(offer.title?.includes(media.videoResolution + "p")) +
    2 * Number(/\b(?:blu[ .-]?ray|bd|bdrip)\b/i.test(offer.title)) -
    4 * Number(/\bdubbed\b/i.test(offer.title));
  return offers
    .filter(
      (s) =>
        (!episode || matchesEpisode(s.title, episode)) &&
        s.key &&
        s.codec === "srt" &&
        ["nld", "dut"].includes(s.languageCode) &&
        !s.forced &&
        !/\b(?:cd|disc|part)[ ._-]*\d+\b/i.test(s.title),
    )
    .sort((a, b) => score(b) - score(a))[0];
}

async function api(route, method = "GET") {
  const res = await fetch(PLEX_BASE + route, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(35000),
    headers: {
      Accept: "application/json",
      "X-Plex-Token": token,
      "X-Plex-Client-Identifier": "riven-stage-tracks",
    },
  });

  if (!res.ok) {
    throw Object.assign(
      new Error(
        `Plex HTTP ${String(res.status)} on ${String(route).split("?")[0]}`,
      ),
      { status: res.status },
    );
  }

  if (method === "PUT" || route.split("?")[0].endsWith("/refresh"))
    return res.body?.cancel();
  return (await res.json()).MediaContainer;
}

/** @param {Record<string, {id: number, key?: string, selected?: boolean} | undefined>} tracks */
export async function applyTracks(partId, tracks, done, send) {
  let applied = 0;

  for (const [field, stream] of Object.entries(tracks)) {
    if (!stream || done[field]) {
      continue;
    }

    // Plex has already saved a selected external subtitle. Selecting it
    // again can invalidate the external stream ID after a library scan.
    if (field === "subtitleStreamID" && stream.key && stream.selected) {
      done[field] = stream.id;
      continue;
    }

    try {
      await send(
        `/library/parts/${String(partId)}?${field}=${String(stream.id)}`,
        "PUT",
      );
    } catch (error) {
      if (error.status !== 400) {
        throw error;
      }

      return { applied, retry: true };
    }

    applied += 1;
    done[field] = stream.id;
  }

  return { applied, retry: false };
}

async function inventory(dir, files = new Map()) {
  // Riven exposes virtual directories. Directory entries may have an unknown type.
  for (const name of await readdir(dir)) {
    const file = path.join(dir, name);
    const details = await stat(file);
    if (details.isDirectory()) await inventory(file, files);
    else files.set(file, details.size);
  }
  return files;
}

async function reconcile(state) {
  const server = await api("/");
  if (
    server.machineIdentifier !== PLEX_MACHINE ||
    (root === "/vfs/mount/" && server.friendlyName !== "Riven TS Staging")
  )
    throw Error("Unexpected Plex identity");
  if ((await api("/status/sessions")).size) return;
  const sections = (await api("/library/sections")).Directory;
  let applied = 0,
    pending = 0,
    parts = 0,
    searches = 0,
    inspections = 0;
  let scanning = sections.some((section) => Number(section.refreshing) === 1);
  for (const section of sections) {
    const dir = section.Location?.[0]?.path;
    if (
      !dir?.startsWith(root) ||
      !/^(anime|non_anime)\/(movies|shows)$/.test(dir.slice(root.length))
    )
      continue;
    const anime = dir.startsWith(root + "anime/");
    const files = await inventory(dir);
    const listing = await api(
      "/library/sections/" +
        section.key +
        "/all?type=" +
        (section.type === "show" ? 4 : 1),
    );
    const indexed = new Set();
    for (const item of listing.Metadata ?? []) {
      for (const media of item.Media ?? [])
        for (const part of media.Part ?? []) {
          if (
            !files.has(part.file) ||
            files.get(part.file) !== Number(part.size)
          )
            continue;
          indexed.add(part.file);
          parts++;
          const key = [part.id, part.size, part.file].join(":");
          const done = (state[key] ??= {});
          const sidecar = files.has(
            part.file.slice(0, -path.extname(part.file).length) + ".nl.srt",
          );
          if (
            done.audioStreamID &&
            done.subtitleStreamID &&
            (!sidecar || done.sidecar)
          )
            continue;
          if (
            !sidecar &&
            done.audioStreamID &&
            !done.subtitleStreamID &&
            done.search &&
            Date.now() - done.search > 180000 &&
            Date.now() - done.search < 86400000
          ) {
            pending++;
            continue;
          }
          if (
            inspections >= 30 ||
            (done.nextCheck > Date.now() &&
              (!sidecar || done.sidecar || done.refresh))
          ) {
            pending++;
            continue;
          }
          inspections++;
          // Back off this item if a Plex request fails mid-pass.
          done.nextCheck = Date.now() + 600000;
          const video = (await api("/library/metadata/" + item.ratingKey))
            .Metadata[0];
          const current = video.Media.flatMap((m) => m.Part).find(
            (p) => p.id === part.id,
          );
          if (!current?.Stream?.length) {
            pending++;
            continue;
          }
          const tracks = choices(current.Stream, anime);
          let nextCheck =
            tracks.audioStreamID || done.audioStreamID
              ? 0
              : Date.now() + 3600000;
          if (!sidecar && !tracks.subtitleStreamID && !done.subtitleStreamID) {
            done.firstSeen ??= Date.now();
            if (
              searches < 4 &&
              Date.now() - done.firstSeen > 45000 &&
              Date.now() - (done.search ?? 0) > 86400000
            ) {
              searches++;
              done.search = Date.now();
              const route =
                "/library/metadata/" + item.ratingKey + "/subtitles";
              try {
                const results = await api(
                  route + "?language=nl&forced=0&hearingImpaired=0",
                );
                const offer = fallback(
                  results.Stream ?? [],
                  media,
                  section.type === "show" ? video : undefined,
                );
                if (offer)
                  await api(
                    route + "?key=" + encodeURIComponent(offer.key),
                    "PUT",
                  );
              } catch {
                console.warn(
                  "Plex subtitle search unavailable. Retrying tomorrow.",
                );
              }
            } else if (searches >= 4) nextCheck = Date.now() + 120000;
            pending++;
          }
          if (
            sidecar &&
            !current.Stream.some(
              (s) =>
                s.key &&
                s.codec === "srt" &&
                ["dut", "nld"].includes(s.languageCode),
            )
          ) {
            if (Date.now() - (done.refresh ?? 0) > 600000) {
              await api(
                "/library/metadata/" + item.ratingKey + "/refresh",
                "PUT",
              );
              done.refresh = Date.now();
            }
            done.nextCheck = Date.now() + 60000;
            pending++;
            continue;
          }
          const selection = await applyTracks(part.id, tracks, done, api);

          applied += selection.applied;

          if (selection.retry) {
            // Keep the per-item backoff and refresh stream IDs on the next pass.
            pending += 1;
            continue;
          }
          if (sidecar) done.sidecar = true;
          if (nextCheck) done.nextCheck = nextCheck;
          else delete done.nextCheck;
        }
    }
    const missing = [...files.keys()].filter(
      (f) => /\.(mkv|mp4|avi|m4v|ts|mov|webm)$/i.test(f) && !indexed.has(f),
    );
    if (missing.length) {
      // During a library import, ask Plex to index one directory at a time.
      // Prefer untried folders and back off if a file remains unmatched.
      const dirs = [...new Set(missing.map((f) => path.dirname(f)))];
      const age = (folder) => state["folder:" + folder] ?? 0;
      const folder = dirs.sort((a, b) => age(a) - age(b))[0];
      const key = "folder:" + folder;
      if (!scanning && Date.now() - age(folder) > 180000) {
        const query = "?path=" + encodeURIComponent(folder);
        await api("/library/sections/" + section.key + "/refresh" + query);
        state[key] = Date.now();
        scanning = true;
      }
      pending += missing.length;
    }
  }
  console.log(
    "Checked %d files, applied %d selections, %d pending",
    parts,
    applied,
    pending,
  );
}

if (process.argv[1] === import.meta.filename) {
  const expectedHost =
    root === "/mount/" ? "host.docker.internal" : "127.0.0.1";
  if (!token || !PLEX_MACHINE || new URL(PLEX_BASE).hostname !== expectedHost)
    throw Error("Missing local Plex settings");
  let state;
  try {
    state = JSON.parse(await readFile(stateFile, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    state = {};
  }
  for (;;) {
    try {
      try {
        await reconcile(state);
      } finally {
        // Keep completed selections across a timeout or container restart.
        await writeFile(stateFile + ".tmp", JSON.stringify(state), {
          mode: 0o600,
        });
        await rename(stateFile + ".tmp", stateFile);
      }
      await writeFile("/tmp/last-ok", String(Date.now()));
    } catch (e) {
      console.error(
        "Will retry",
        e.message.startsWith("Plex HTTP") ? e.message : e.name,
      );
    }
    await delay(60000);
  }
}
