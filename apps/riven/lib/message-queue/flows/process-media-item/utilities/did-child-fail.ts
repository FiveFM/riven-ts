import { childJobKey } from "#message-queue/utilities/child-job-key.ts";
import { filterChildrenFailure } from "#message-queue/utilities/filter-children-failure.ts";

import type { ProcessMediaItemJob } from "../process-media-item.processor.ts";

export async function didChildFail(
  job: ProcessMediaItemJob,
  queue: "scrape-item" | "download-item",
) {
  // BullMQ retains failures across all attempts on the same parent job.
  const failures = await job.getIgnoredChildrenFailures();
  const { childJobId } = job.data;

  if (childJobId !== undefined) {
    return (
      filterChildrenFailure(failures, queue, undefined, childJobId) !==
      undefined
    );
  }

  // Jobs already waiting during an upgrade did not record the child ID.
  const prefix = childJobKey(queue);

  return Object.keys(failures).some((key) => key.startsWith(prefix));
}
