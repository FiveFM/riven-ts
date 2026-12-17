import assert from "node:assert/strict";
import test from "node:test";

import { applyTracks, choices, fallback } from "./tracks.mjs";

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
test("episode subtitle search requires the right series, season and episode", () => {
  const episode = {
    grandparentTitle: "The Apothecary Diaries",
    parentIndex: 2,
    index: 17,
  };
  const wrong = [
    "The.Vampire.Diaries.S02E17.1080p.BluRay",
    "The.Flash.2014.S02E17.NL",
    "The.Apothecary.Diaries.S02.1080p",
    "The.Apothecary.Diaries.S02E17-E18",
    "The.Apothecary.Diaries.S01E17",
    "The.Apothecary.Diaries.S02E18",
    "The.Apothecary.Diaries.S02E170",
    undefined,
  ].map((title) => Object.assign(sub("srt"), { title, key: "offer" }));

  assert.equal(fallback(wrong, {}, episode), undefined);

  for (const title of [
    "The Apothecary Diaries (2023) S02E17",
    "The.Apothecary.Diaries.2x17.NL",
  ]) {
    const right = { ...sub("srt"), title, key: "correct" };

    assert.equal(
      fallback([...wrong, right], { videoResolution: "1080" }, episode),
      right,
    );
  }
});
test("a stale Plex track is retried without losing progress on earlier tracks", async () => {
  const done = {};
  const tracks = { audioStreamID: { id: 5 }, subtitleStreamID: { id: 6 } };
  const failure = Object.assign(new Error("Bad request"), { status: 400 });
  const result = await applyTracks(42, tracks, done, async (path) => {
    if (path.includes("subtitleStreamID")) {
      throw failure;
    }
  });

  assert.deepEqual(result, { applied: 1, retry: true });
  assert.deepEqual(done, { audioStreamID: 5 });

  await assert.rejects(
    applyTracks(42, tracks, done, async () => {
      throw new Error("offline");
    }),
    /offline/u,
  );

  const retry = await applyTracks(42, tracks, done, async (path) =>
    assert.equal(path, "/library/parts/42?subtitleStreamID=6"),
  );

  assert.deepEqual(retry, { applied: 1, retry: false });
});
test("a selected external subtitle is recorded without another Plex write", async () => {
  const done = {};

  await applyTracks(
    42,
    { subtitleStreamID: { id: 6, key: "external", selected: true } },
    done,
    async () => assert.fail("unexpected write"),
  );

  assert.deepEqual(done, { subtitleStreamID: 6 });
});
