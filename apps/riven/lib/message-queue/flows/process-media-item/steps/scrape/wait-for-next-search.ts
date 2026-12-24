import { DelayedError } from "bullmq";
import chalk from "chalk";

import { logger } from "#utilities/logger/logger.ts";

import type { ProcessMediaItemJob } from "#message-queue/flows/process-media-item/process-media-item.processor.ts";
import type { DateTime } from "luxon";

/**
 * Pauses the job until the item may be searched for again.
 *
 * @throws {DelayedError} Always, signalling to BullMQ that the job has been delayed.
 */
export async function waitForNextSearch(
  job: ProcessMediaItemJob,
  token: string,
  nextSearchAt: DateTime,
): Promise<never> {
  const message = `Next search for ${chalk.bold(job.data.mediaItem.fullTitle)} is ${nextSearchAt.toRelative()}`;

  logger.info(message);

  await job.log(message);
  await job.moveToDelayed(nextSearchAt.toMillis(), token);

  throw new DelayedError();
}
