const TMDB_IMAGE_BASE_URL = "https://image.tmdb.org/t/p/";
const TMDB_SIZE_SEGMENT_PATTERN = /^(?:w\d+|original)$/u;

export const TMDB_IMAGE_SIZES = {
  poster: "w342",
  posterLarge: "w500",
  profile: "w185",
  backdrop: "w1280",
  backdropBlur: "w300",
  logo: "w500",
  still: "w300",
} as const;

export type ImagePreset = keyof typeof TMDB_IMAGE_SIZES;

function shouldOptimizeExternally(): boolean {
  return (
    process.env.NODE_ENV === "production" && process.env.ENABLE_MOCKS !== "true"
  );
}

function parseTmdbAssetPath(url: string): string | null {
  if (!url.startsWith(TMDB_IMAGE_BASE_URL)) {
    return null;
  }

  const remainder = url.slice(TMDB_IMAGE_BASE_URL.length);
  const slashIndex = remainder.indexOf("/");

  if (slashIndex <= 0 || slashIndex === remainder.length - 1) {
    return null;
  }

  const sizeSegment = remainder.slice(0, slashIndex);

  if (!TMDB_SIZE_SEGMENT_PATTERN.test(sizeSegment)) {
    return null;
  }

  return remainder.slice(slashIndex);
}

/**
 * Rewrites TMDB image URLs to an appropriately sized CDN variant in production
 * so the browser loads pre-resized assets directly from TMDB's edge CDN instead
 * of proxying multi-megabyte originals through Next.js image optimization.
 *
 * Non-production and mock environments keep the original URL so local fixture
 * handlers continue matching exact asset paths.
 */
export function optimizeTmdbImageUrl(
  url: string,
  preset: ImagePreset,
  forceOptimize?: boolean,
): string {
  if (!(forceOptimize ?? shouldOptimizeExternally())) {
    return url;
  }

  const assetPath = parseTmdbAssetPath(url);

  if (!assetPath) {
    return url;
  }

  return `${TMDB_IMAGE_BASE_URL}${TMDB_IMAGE_SIZES[preset]}${assetPath}`;
}

/**
 * Returns `next/image` `src` and `unoptimized` props for a media image.
 *
 * TMDB URLs in production are served directly from TMDB's pre-resized CDN
 * (`unoptimized: true`), eliminating server-side Sharp resizing, proxy latency
 * and verbose multi-width `srcset` HTML. Other remote hosts (e.g. TVDB) remain
 * optimized through `/_next/image`.
 */
export function getOptimizedImageProps(
  url: string,
  preset: ImagePreset,
  forceOptimize?: boolean,
): { src: string; unoptimized: boolean } {
  const canOptimize = forceOptimize ?? shouldOptimizeExternally();
  const assetPath = canOptimize ? parseTmdbAssetPath(url) : null;

  if (!assetPath) {
    return {
      src: url,
      unoptimized: false,
    };
  }

  return {
    src: `${TMDB_IMAGE_BASE_URL}${TMDB_IMAGE_SIZES[preset]}${assetPath}`,
    unoptimized: true,
  };
}
