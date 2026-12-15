import assert from "node:assert/strict";
import test from "node:test";

import { choices, fallback } from "./tracks.mjs";
const audio = (languageCode) => ({ languageCode, streamType: 2 });
const sub = (codec) => ({ codec, languageCode: "nld", streamType: 3 });
test("fallback avoids partial and forced tracks and favors matching HD film sources", () => {
  const offers = [
    "Film CD1",
    "Film DUBBED.1080p.BluRay",
    "Film 720p BluRay",
    "Film.BD.1080p",
  ].map((title) => ({ ...sub("srt"), title, key: "test" }));
  assert.equal(fallback(offers, { videoResolution: "1080" }), offers[3]);
  assert.equal(
    fallback([offers[0], { ...offers[2], forced: true }], {}),
    undefined,
  );
});
test("regular titles prefer English and anime prefers Japanese", () => {
  const tracks = [
    audio("rus"),
    { ...audio("eng"), title: "Commentary" },
    audio("jpn"),
    audio("eng"),
  ];
  assert.equal(choices(tracks, false).audioStreamID, tracks[3]);
  assert.equal(choices(tracks, true).audioStreamID, tracks[2]);
  assert.equal(choices([tracks[3]], true).audioStreamID, tracks[3]);
});
test("prefer complete Dutch SRT, allow embedded Dutch, never force foreign subtitles", () => {
  const tracks = [sub("pgs"), { ...sub("srt"), forced: true }, sub("srt")];
  assert.equal(choices(tracks, false).subtitleStreamID, tracks[2]);
  assert.equal(choices(tracks.slice(0, 2), true).subtitleStreamID, tracks[0]);
  assert.equal(
    choices([{ ...sub("srt"), languageCode: "eng" }], false).subtitleStreamID,
    undefined,
  );
});
