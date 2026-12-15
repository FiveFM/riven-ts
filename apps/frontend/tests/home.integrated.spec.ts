import { journeyFixtures } from "@repo/util-e2e";

import { expect, test } from "#playwright/integrated-fixtures.ts";
import { waitForHydration } from "#playwright/wait-for-hydration.ts";

const {
  nowPlaying,
  trendingMoviesToday,
  trendingMoviesThisWeek,
  trendingShows,
} = journeyFixtures.home;

test.use({ signedInAs: "user" });

test("shows what's playing and trending", async ({ page }) => {
  await page.goto("/");

  const nowPlayingCarousel = page.getByRole("region", {
    name: "Now playing movies carousel",
  });

  await expect(
    nowPlayingCarousel.getByRole("img", { name: nowPlaying.title }).first(),
  ).toBeVisible();
  await expect(
    nowPlayingCarousel.getByRole("link", { name: "More Info" }),
  ).toHaveAttribute(
    "href",
    `/details/media/movie/${nowPlaying.tmdbId.toString()}`,
  );

  await expect(
    page.getByRole("heading", { name: trendingMoviesToday.title }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: trendingShows.today.title }),
  ).toBeVisible();
});

test("switches the trending movies to this week", async ({ page }) => {
  await page.goto("/");

  const thisWeek = page
    .getByRole("region", { name: "Trending Movies actions" })
    .getByRole("button", { name: "This Week" });

  await waitForHydration(thisWeek);
  await thisWeek.click();

  await expect(
    page.getByRole("heading", { name: trendingMoviesThisWeek.title }),
  ).toBeVisible();
});

test.describe("Mobile navigation", () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true });

  test("opens the library and closes the navigation sheet", async ({
    page,
  }) => {
    await page.goto("/");

    const trigger = page.getByRole("button", { name: "Open navigation" });
    const menu = page.getByRole("dialog", { name: "Navigation" });

    await waitForHydration(trigger);
    await trigger.tap();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("link", { name: "Settings" })).toHaveCount(0);
    await menu.getByRole("link", { name: "Library" }).tap();
    await expect(page).toHaveURL("/library");
    await expect(menu).toBeHidden();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});
