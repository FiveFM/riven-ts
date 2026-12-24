import { MediaItemScrapeError } from "@repo/util-plugin-sdk/schemas/events/media-item.scrape.error.event";
import { MediaItemScrapeErrorIncorrectState } from "@repo/util-plugin-sdk/schemas/events/media-item.scrape.error.incorrect-state.event";
import { MediaItemScrapeErrorNoStreamsFound } from "@repo/util-plugin-sdk/schemas/events/media-item.scrape.error.no-streams-found.event";

import { NotFoundError } from "@mikro-orm/core";
import { UnrecoverableError } from "bullmq";

import { filterChildrenValues } from "#message-queue/utilities/filter-children-values.ts";

import { scrapeItemProcessorSchema } from "./scrape-item.schema.ts";

import type { ParsedData } from "@repo/util-rank-torrent-name";

export const scrapeItemProcessor = scrapeItemProcessorSchema.implementAsync(
  async ({ job }, { sendEvent, services: { scraperService } }) => {
    const children = filterChildrenValues(
      await job.getChildrenValues(),
      "scrape-item.parse-scrape-results",
    );

    const parsedResults: Record<string, ParsedData> = {};

    for (const scrapeResult of Object.values(children)) {
      Object.assign(parsedResults, scrapeResult.results);
    }

    try {
      const { item, error } = await scraperService.scrapeItem(
        job.data.id,
        parsedResults,
      );

      if (error) {
        throw error;
      }

      sendEvent({
        type: "riven.media-item.scrape.success",
        item,
      });
    } catch (error) {
      if (
        error instanceof MediaItemScrapeError ||
        error instanceof MediaItemScrapeErrorIncorrectState
      ) {
        sendEvent(error.payload);

        throw new UnrecoverableError(
          `Failed to scrape ${error.payload.item.fullTitle}: ${error.message}`,
        );
      }

      if (error instanceof MediaItemScrapeErrorNoStreamsFound) {
        sendEvent(error.payload);

        // The next search is up to the item's schedule, not to retries of this job
        throw new UnrecoverableError(error.message);
      }

      if (error instanceof NotFoundError) {
        throw new UnrecoverableError(
          `MediaItem with id ${job.data.id} not found`,
        );
      }

      throw error;
    }
  },
);
