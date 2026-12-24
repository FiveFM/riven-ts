import { UnrecoverableError } from "bullmq";
import chalk from "chalk";

import { enqueueIncompleteItems } from "../../enqueue-incomplete-items.ts";
import { enqueueScrapeItem } from "./enqueue-scrape-item.ts";
import { waitForNextSearch } from "./wait-for-next-search.ts";

import type { Services } from "#database/database.ts";
import type { ProcessMediaItemJob } from "#message-queue/flows/process-media-item/process-media-item.processor.ts";
import type { EnqueueScrapeItemInput } from "./enqueue-scrape-item.ts";

interface SearchWhenDueInput extends Omit<EnqueueScrapeItemInput, "item"> {
  job: ProcessMediaItemJob;
  token: string;
  scraperService: Services["scraperService"];
}

/**
 * Searches for an item if its schedule allows it, or waits until it does.
 *
 * @returns The scrape job, or `null` if there is nothing left for this job to do.
 */
export async function searchWhenDue({
  job,
  token,
  scraperService,
  subscribers,
  parent,
}: SearchWhenDueInput) {
  const { id, type } = job.data.mediaItem;
  const search = await scraperService.claimSearch(id, type);

  switch (search.status) {
    case "due": {
      return enqueueScrapeItem({ item: search.item, subscribers, parent });
    }
    case "waiting": {
      return waitForNextSearch(job, token, search.nextSearchAt);
    }
    case "delegated": {
      await enqueueIncompleteItems(id);

      return null;
    }
    case "exhausted": {
      throw new UnrecoverableError(
        `${chalk.bold(search.item.fullTitle)} was not found within 30 days and will not be searched for again`,
      );
    }
    case "finished": {
      return null;
    }
  }
}
