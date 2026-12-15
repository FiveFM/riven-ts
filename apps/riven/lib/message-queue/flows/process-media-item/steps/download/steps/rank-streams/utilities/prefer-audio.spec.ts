import { parse } from "@repo/util-rank-torrent-name";

import { expect, it } from "vitest";

import { preferAudio } from "./prefer-audio.ts";

function release(label: string) {
  return { data: parse(`Example Movie (2026) ${label}`) };
}

it("prefers Japanese for anime and distinguishes subtitle language from audio", () => {
  const japanese = release(
    "2160p HDR BluRay REMUX Japanese Audio English Subs",
  );
  const english = release("2160p HDR BluRay REMUX English Dub");
  const dual = release("2160p HDR BluRay REMUX JPN ENG Dual Audio");
  const spanish = release("2160p HDR BluRay REMUX Español Latino");
  const streams = [spanish, english, japanese, dual];

  expect(preferAudio({ type: "movie" }, streams)).toStrictEqual([
    english,
    dual,
  ]);
  expect(
    preferAudio({ type: "show", genres: ["Anime"] }, streams),
  ).toStrictEqual([japanese, dual, english]);
  expect(
    preferAudio(
      { type: "movie", genres: ["Animation"], language: "ja" },
      streams,
    ),
  ).toStrictEqual([japanese, dual, english]);
});

it("keeps unlabelled releases as a fallback and preserves rank within tiers", () => {
  const unknown = release("2160p HDR BluRay");
  const first = release("1080p English");
  const second = release("720p English");
  const hdr = release("2160p HDR English");

  expect(
    preferAudio({ type: "movie" }, [unknown, first, second, hdr]),
  ).toStrictEqual([hdr, first, second, unknown]);
});
