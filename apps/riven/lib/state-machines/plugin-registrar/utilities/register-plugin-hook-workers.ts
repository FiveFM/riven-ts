import { Movie, ShowLikeMediaItem } from "@repo/util-plugin-sdk/dto/entities";

import chalk from "chalk";

import { createPluginWorker } from "#message-queue/utilities/create-plugin-worker.ts";
import { logger } from "#utilities/logger/logger.ts";
import { eventSerialiserSchemaMap } from "#utilities/serialisers/event-serialiser-schemas.ts";

import { getLibraryProfiles } from "./get-library-profiles.ts";

import type {
  PluginQueueMap,
  PluginWorkerMap,
  PublishableEventSet,
  ValidPluginMap,
} from "#types/plugins.ts";
import type { LibraryProfiles } from "@repo/util-plugin-sdk";
import type { RivenEvent } from "@repo/util-plugin-sdk/events";
import type { PluginSettings } from "@repo/util-plugin-sdk/utilities/plugin-settings";
import type { Worker, Queue } from "bullmq";

export interface RegisterPluginHookWorkersOutput {
  pluginQueues: PluginQueueMap;
  pluginWorkers: PluginWorkerMap;
  publishableEvents: PublishableEventSet;
}

async function getDownloadProfile(profiles: LibraryProfiles, item: unknown) {
  if (!(item instanceof Movie || item instanceof ShowLikeMediaItem)) {
    return;
  }

  const title = item instanceof Movie ? item : await item.getShow();
  const alias = profiles.aliases?.get(title.getPrettyName());
  const name =
    alias?.profile ??
    profiles.select({
      type: item instanceof Movie ? "movie" : "show",
      genres: title.genres,
      language: title.language,
    });

  if (!profiles.names.includes(name)) {
    throw new Error("Undeclared library profile");
  }

  return { libraryProfile: name, libraryFolder: alias?.folder };
}

export const registerPluginHookWorkers = (
  plugins: ValidPluginMap,
  settings: PluginSettings,
) => {
  const profiles = getLibraryProfiles(plugins);
  const pluginQueueMap = new Map<
    symbol,
    Map<RivenEvent["type"], Queue>
  >() satisfies PluginQueueMap;

  const pluginWorkerMap = new Map<
    symbol,
    Map<RivenEvent["type"], Worker>
  >() satisfies PluginWorkerMap;

  const publishableEvents = new Set<
    RivenEvent["type"]
  >() satisfies PublishableEventSet;

  for (const [pluginSymbol, { config, dataSources }] of plugins.entries()) {
    const queueMap = new Map<RivenEvent["type"], Queue>();
    const workerMap = new Map<RivenEvent["type"], Worker>();

    for (const [eventName, hook] of Object.entries(config.hooks)) {
      if (hook) {
        const typedEventName = eventName as RivenEvent["type"];
        const pluginName = pluginSymbol.description ?? "unknown";

        const { queue, worker } = createPluginWorker(
          typedEventName,
          pluginName,
          async (job) => {
            const eventSchemaWithDeserialiser =
              eventSerialiserSchemaMap.get(typedEventName);

            if (!eventSchemaWithDeserialiser) {
              throw new Error(
                `No deserialiser schema found for event type "${typedEventName}"`,
              );
            }

            const event = await eventSchemaWithDeserialiser
              .omit({ type: true })
              .decodeAsync(job.data);

            if (
              profiles &&
              typedEventName === "riven.media-item.download.success"
            ) {
              Object.assign(
                event,
                await getDownloadProfile(profiles, event["item"]),
              );
            }

            return hook({
              event: event as never,
              dataSources,
              settings,
              logger,
            });
          },
        );

        logger.debug(
          `Registered worker for event ${chalk.blue(eventName)} for ${chalk.bold(
            String(pluginSymbol.description),
          )}`,
        );

        publishableEvents.add(eventName as RivenEvent["type"]);

        queueMap.set(eventName as RivenEvent["type"], queue);
        workerMap.set(eventName as RivenEvent["type"], worker);
      } else {
        logger.silly(
          `No hook defined for event "${eventName}" for plugin ${String(
            pluginSymbol.description,
          )}, skipping worker registration.`,
        );
      }
    }

    pluginQueueMap.set(pluginSymbol, queueMap);
    pluginWorkerMap.set(pluginSymbol, workerMap);
  }

  return {
    pluginQueues: pluginQueueMap,
    pluginWorkers: pluginWorkerMap,
    publishableEvents,
  } satisfies RegisterPluginHookWorkersOutput;
};
