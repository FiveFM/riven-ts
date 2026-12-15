import { parse } from "@repo/util-rank-torrent-name";

import type { RankedResult } from "@repo/util-rank-torrent-name";

interface Title {
  type: string;
  language?: string | null;
  genres?: readonly string[] | null;
}

function isAnime({ type, language, genres }: Title) {
  const tags = new Set(genres?.map((genre) => genre.trim().toLowerCase()));
  const english = /^(?:en|eng)(?:[-_]|$)/iu.test(language ?? "");

  return (
    (type === "show" && tags.has("anime")) ||
    (!english && (tags.has("animation") || tags.has("anime")))
  );
}

// A subtitle label can otherwise be mistaken for an available audio track.
function audioTier(
  { rawTitle, languages }: RankedResult["data"],
  anime: boolean,
) {
  const cleaned = rawTitle.replaceAll(
    /\b(?:english|eng|en|japanese|jpn|ja)[\s._-]+(?:sub(?:s|bed|titles?)?|srt)\b/giu,
    " ",
  );
  const tags = cleaned === rawTitle ? languages : parse(cleaned).languages;
  const codes = tags.map((tag) => tag.toLowerCase().split(/[-_]/u)[0] ?? "");

  if (anime && codes.some((code) => code === "ja" || code === "jpn")) {
    return 0;
  }

  if (codes.some((code) => code === "en" || code === "eng")) {
    return anime ? 1 : 0;
  }

  if (
    codes.every((code) =>
      ["dual audio", "multi audio", "unknown"].includes(code),
    )
  ) {
    return 2;
  }

  return undefined;
}

export function preferAudio<T extends Pick<RankedResult, "data">>(
  title: Title,
  streams: readonly T[],
) {
  const anime = isAnime(title);
  const choices: { stream: T; priority: number }[] = [];

  for (const stream of streams) {
    const tier = audioTier(stream.data, anime);

    if (tier === undefined) {
      continue;
    }

    const { resolution, hdr } = stream.data;
    const uhd =
      ["4k", "2160p"].includes(resolution) &&
      hdr?.some((tag) => /^(?:DV|HDR)/iu.test(tag));

    choices.push({ stream, priority: tier * 2 + (uhd ? 0 : 1) });
  }

  return choices
    .toSorted((a, b) => a.priority - b.priority)
    .map(({ stream }) => stream);
}
