import { UUID } from "@repo/util-plugin-sdk/schemas/utilities/uuid.schema";

import { faker } from "@faker-js/faker";
import { HttpResponse } from "msw/http";
import { expect, waitFor, within } from "storybook/test";
import { INITIAL_VIEWPORTS } from "storybook/viewport";

import preview from "#.storybook/preview.tsx";
import { GET_FILTERED_TMDB_TRENDING_MOVIES } from "#app/(protected)/lists/trending/movies/_queries/get-tmdb-trending-movies.query.ts";
import TrendingMoviesPage from "#app/(protected)/lists/trending/movies/page.tsx";
import { api } from "#mocks/graphql.ts";

const meta = preview.meta({
  title: "Pages / Trending / Movies",
  component: TrendingMoviesPage,
  beforeEach({ msw }) {
    msw.use(
      api.query(
        GET_FILTERED_TMDB_TRENDING_MOVIES,
        ({ variables: { filters, page } }) =>
          HttpResponse.json({
            data: {
              tmdbTrendingMovies: Array.from({
                length: filters ? Number(page === 1) : 50,
              }).map(() => ({
                __typename: "TmdbIndexerData",
                id: UUID.parse(faker.string.uuid()),
                posterUrl: faker.image.urlPicsumPhotos({
                  width: 200,
                  height: 300,
                }),
                title:
                  filters?.genres?.includes(28) &&
                  filters.sortBy === "popularity.desc"
                    ? "Filtered Action"
                    : faker.lorem.words(3),
                type: "movie",
                year: faker.date.past({ years: 10 }).getFullYear(),
                overview: faker.lorem.paragraph(),
                releaseDate: faker.date.past({ years: 10 }).toISOString(),
              })),
            },
          }),
      ),
    );
  },
  parameters: {
    snapshot: {
      fullPage: false,
    },
  },
});

export const Default = meta.story();

export const Mobile = Default.extend({
  parameters: { viewport: { options: INITIAL_VIEWPORTS } },
  globals: { viewport: { value: "iphone5", isRotated: false } },
});

Mobile.test(
  "Applies a movie genre to discovery and returns to Trending on Clear",
  async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);

    await userEvent.click(
      await canvas.findByRole("button", { name: /filters/iu }),
    );

    const dialog = within(
      await body.findByRole("dialog", { name: /filters/iu }),
    );

    await userEvent.click(dialog.getByRole("checkbox", { name: /action/iu }));
    await userEvent.click(dialog.getByRole("button", { name: /apply/iu }));
    await expect(
      await canvas.findByRole("heading", { name: "Discover Movies" }),
    ).toBeVisible();
    await expect(
      await canvas.findByText("Filtered Action"),
    ).toBeInTheDocument();
    // Let the popover finish restoring focus before using the page controls.
    await waitFor(async () => {
      await expect(
        body.queryByRole("dialog", { hidden: true }),
      ).not.toBeInTheDocument();
    });
    await userEvent.click(canvas.getByRole("button", { name: /^clear$/iu }));
    await expect(
      await canvas.findByRole("heading", { name: "Trending Movies" }),
    ).toBeVisible();
    await expect(canvas.queryByText("Filtered Action")).not.toBeInTheDocument();
  },
);
