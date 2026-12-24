import { expect } from "vitest";

import { it as baseIt } from "#__tests__/test-context.ts";
import { walkFlowTree } from "#__tests__/utilities/walk-flow-tree.ts";

import { enqueueScrapeItem } from "./enqueue-scrape-item.ts";

const it = baseIt.extend("parent", () => ({
  id: "parent-id",
  queue: "bull:process-media-item",
}));

it("creates a scrape job that parses the results of a scrape job for each scraper plugin", async ({
  parent,
  mockFlowProcessorContext: { plugins },
  indexedMovieContext: { indexedMovie },
  getFirstAddedFlowJob,
}) => {
  await enqueueScrapeItem({
    item: indexedMovie,
    subscribers: plugins
      .values()
      .map(({ config }) => config)
      .toArray(),
    parent,
  });

  const node = getFirstAddedFlowJob();

  expect(node).toMatchObject({
    name: `Scraping ${indexedMovie.fullTitle}`,
    queueName: "scrape-item",
    data: { id: indexedMovie.id },
    opts: {
      parent,
      continueParentOnFailure: true,
    },
    children: [
      {
        queueName: "scrape-item.parse-scrape-results",
        data: { id: indexedMovie.id, title: indexedMovie.fullTitle },
        opts: { ignoreDependencyOnFailure: true },
        children: [
          {
            name: `@repo/plugin-test - Scrape ${indexedMovie.fullTitle}`,
            queueName:
              "riven.media-item.scrape.requested.plugin[@repo/plugin-test]",
            data: { item: indexedMovie.id },
            opts: { ignoreDependencyOnFailure: true },
          },
        ],
      },
    ],
  });
});

it("runs each search once, leaving the next one to the item's schedule", async ({
  parent,
  indexedMovieContext: { indexedMovie },
  getFirstAddedFlowJob,
}) => {
  await enqueueScrapeItem({ item: indexedMovie, subscribers: [], parent });

  expect(getFirstAddedFlowJob().opts?.attempts ?? 1).toBe(1);
});

it("tags every job with the media item", async ({
  parent,
  mockFlowProcessorContext: { plugins },
  indexedMovieContext: { indexedMovie },
  getFirstAddedFlowJob,
}) => {
  await enqueueScrapeItem({
    item: indexedMovie,
    subscribers: plugins
      .values()
      .map(({ config }) => config)
      .toArray(),
    parent,
  });

  const contexts = walkFlowTree(getFirstAddedFlowJob())
    .map(({ opts }) => opts?.rivenContext)
    .toArray();

  expect(contexts).toHaveLength(3);
  expect(contexts).toStrictEqual(
    Array.from(contexts, () => ({ mediaItemId: indexedMovie.id })),
  );
});
