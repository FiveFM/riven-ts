import { describe, expect, it } from "vitest";

import {
  getOptimizedImageProps,
  optimizeTmdbImageUrl,
} from "./optimize-image.ts";

describe(optimizeTmdbImageUrl, () => {
  it("rewrites TMDB original poster URLs to w342 when enabled", () => {
    expect(
      optimizeTmdbImageUrl(
        "https://image.tmdb.org/t/p/original/abc123.jpg",
        "poster",
        true,
      ),
    ).toBe("https://image.tmdb.org/t/p/w342/abc123.jpg");
  });

  it("rewrites TMDB backdrop URLs to w1280 and w300 blur variants", () => {
    expect(
      optimizeTmdbImageUrl(
        "https://image.tmdb.org/t/p/original/hero.jpg",
        "backdrop",
        true,
      ),
    ).toBe("https://image.tmdb.org/t/p/w1280/hero.jpg");

    expect(
      optimizeTmdbImageUrl(
        "https://image.tmdb.org/t/p/w1920/hero.jpg",
        "backdropBlur",
        true,
      ),
    ).toBe("https://image.tmdb.org/t/p/w300/hero.jpg");
  });

  it("keeps original URLs intact when optimization is disabled (e.g. mocks/tests)", () => {
    const url = "https://image.tmdb.org/t/p/original/abc123.jpg";

    expect(optimizeTmdbImageUrl(url, "poster", false)).toBe(url);
    expect(getOptimizedImageProps(url, "poster", false)).toStrictEqual({
      src: url,
      unoptimized: false,
    });
  });

  it("leaves non-TMDB URLs untouched and keeps Next.js optimization enabled", () => {
    const tvdbUrl =
      "https://artworks.thetvdb.com/banners/v4/series/462446/posters/123.jpg";

    expect(getOptimizedImageProps(tvdbUrl, "poster", true)).toStrictEqual({
      src: tvdbUrl,
      unoptimized: false,
    });
  });

  it("marks direct TMDB URLs as unoptimized when enabled", () => {
    expect(
      getOptimizedImageProps(
        "https://image.tmdb.org/t/p/original/logo.png",
        "logo",
        true,
      ),
    ).toStrictEqual({
      src: "https://image.tmdb.org/t/p/w500/logo.png",
      unoptimized: true,
    });
  });
});
