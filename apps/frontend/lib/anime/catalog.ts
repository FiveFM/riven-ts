import { cacheLife } from "next/cache";
import { z } from "zod";

import { resolveMapping } from "./mapping.ts";

const title = z.string().nullable();
const media = z
  .object({
    id: z.int().positive(),
    title: z.object({ english: title, romaji: title, native: title }),
    coverImage: z.object({ large: title }),
    format: title,
    startDate: z.object({ year: z.int().nullable() }),
    isAdult: z.literal(false),
  })
  .transform((item) => {
    const { english, romaji, native } = item.title;
    const cover = item.coverImage.large;

    return {
      id: item.id,
      title: english ?? romaji ?? native ?? "Untitled",
      names: [english, romaji, native],
      year: item.startDate.year,
      format: item.format,
      image: cover?.startsWith(
        "https://s4.anilist.co/file/anilistcdn/media/anime/cover/",
      )
        ? cover
        : null,
    };
  });

export type AnimeCard = z.output<typeof media>;

const pageSchema = z.object({
  data: z.object({
    Page: z.object({
      pageInfo: z.object({ hasNextPage: z.boolean() }),
      media: z.array(media),
    }),
  }),
});
const detailSchema = z.object({
  data: z.object({
    Media: z.object({
      ...media.in.shape,
      synonyms: z.array(z.string().nullable()).nullable(),
      episodes: z.int().nullable(),
      relations: z.object({
        edges: z.array(
          z.object({ relationType: z.string().nullable(), node: z.unknown() }),
        ),
      }),
    }),
  }),
});

const fields =
  "id title { english romaji native } startDate { year } format coverImage { large } isAdult";
const browseQuery = `query AnimeBrowse($page:Int!, $term:String, $sort:[MediaSort]) {
  Page(page:$page,perPage:20) {
    pageInfo { hasNextPage }
    media(type:ANIME,isAdult:false,search:$term,sort:$sort) { ${fields} }
  }
}`;
const detailQuery = `query AnimeDetails($id:Int!) {
  Media(id:$id,type:ANIME,isAdult:false) {
    ${fields} synonyms episodes
    relations { edges { relationType node { type ${fields} } } }
  }
}`;

let retryAt = 0;

async function request(query: string, variables: Record<string, unknown>) {
  if (performance.now() < retryAt) {
    return null;
  }

  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(5000),
  });

  if (response.status === 429) {
    const seconds = Number(response.headers.get("retry-after")) || 60;

    retryAt = performance.now() + Math.min(3600, Math.max(1, seconds)) * 1000;
  }

  if (!response.ok) {
    return null;
  }

  return response.json() as Promise<unknown>;
}

export async function browseAnime(term: string, page: number) {
  "use cache";

  const result = pageSchema.safeParse(
    await request(browseQuery, {
      page,
      term: term || null,
      sort: term ? ["SEARCH_MATCH"] : ["TRENDING_DESC"],
    }).catch(() => null),
  );

  if (!result.success) {
    cacheLife("seconds");
  } else if (term) {
    cacheLife("minutes");
  } else {
    cacheLife("hours");
  }

  return result.success ? result.data.data.Page : null;
}

export function parseAnime(payload: unknown, id: number) {
  const parsed = detailSchema.safeParse(payload);

  if (!parsed.success || parsed.data.data.Media.id !== id) {
    return null;
  }

  const data = parsed.data.data.Media;
  const item = media.parse(data);
  const names = new Map<string, string>();

  for (const name of [...item.names, ...(data.synonyms ?? [])]) {
    const clean = name?.trim();

    if (clean && !names.has(clean.toLowerCase())) {
      names.set(clean.toLowerCase(), clean);
    }
  }

  names.delete(item.title.toLowerCase());

  const related = data.relations.edges.flatMap(({ relationType, node }) => {
    if (relationType !== "PREQUEL" && relationType !== "SEQUEL") {
      return [];
    }

    const result = media.in
      .extend({ type: z.literal("ANIME") })
      .safeParse(node);

    return result.success ? [media.parse(result.data)] : [];
  });

  return {
    ...item,
    aliases: [...names.values()],
    episodes: data.episodes,
    related,
  };
}

export async function fetchAnime(id: number) {
  "use cache";

  const result = parseAnime(
    await request(detailQuery, { id }).catch(() => null),
    id,
  );

  if (result) {
    cacheLife("hours");
  } else {
    cacheLife("seconds");
  }

  return result;
}

export async function fetchMapping(id: number, format: string | null) {
  "use cache";

  const payload: unknown = await fetch(
    `https://api.ani.zip/mappings?anilist_id=${id.toString()}`,
    {
      signal: AbortSignal.timeout(7000),
    },
  )
    .then(async (response) =>
      response.ok ? (response.json() as Promise<unknown>) : null,
    )
    .catch(() => null);
  const result = resolveMapping(id, format, payload);

  if (result) {
    cacheLife("hours");
  } else {
    cacheLife("seconds");
  }

  return result;
}
