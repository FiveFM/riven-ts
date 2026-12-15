"use server";

import { getClient } from "#lib/graphql/client.ts";
import { permissionActionClient } from "#lib/server-actions/action-client.ts";

import { REQUEST_ITEM } from "../_mutations/request-item.mutation";
import { ExternalIds } from "../_schemas/external-ids.schema";
import {
  RequestShowFormSchema,
  selectedSeasonNumbers,
} from "../_schemas/request-show.form-schema";

const requestAction = permissionActionClient
  .metadata({ permissions: { item: ["request"] } })
  .bindArgsSchemas([ExternalIds]);

async function requestMedia(
  { tmdbId, tvdbId, imdbId }: ExternalIds,
  requestedBy: string,
  media: { type: "movie" } | { type: "show"; requestedSeasons: number[] },
) {
  const { data } = await getClient().mutate({
    mutation: REQUEST_ITEM,
    variables: {
      input: {
        ...(tmdbId && { tmdbId }),
        ...(tvdbId && { tvdbId }),
        ...(imdbId && { imdbId }),
        requestedBy,
        ...media,
      },
    },
  });

  return { success: data?.requestItem ?? false };
}

export const requestMovie = requestAction.action(
  async ({ bindArgsParsedInputs: [ids], ctx }) =>
    requestMedia(ids, ctx.auth.user.email, { type: "movie" }),
);

export const requestShow = requestAction
  .inputSchema(RequestShowFormSchema)
  .action(
    async ({
      parsedInput: { requestedSeasons },
      bindArgsParsedInputs: [ids],
      ctx,
    }) =>
      requestMedia(ids, ctx.auth.user.email, {
        type: "show",
        requestedSeasons: selectedSeasonNumbers(requestedSeasons),
      }),
  );
