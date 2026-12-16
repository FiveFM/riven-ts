import { expect, fn, mocked, userEvent, waitFor, within } from "storybook/test";
import { INITIAL_VIEWPORTS } from "storybook/viewport";

import { preview } from "#.storybook/preview.tsx";
import { TrendingListFilters } from "#app/(protected)/lists/trending/_components/trending-list-filters/trending-list-filters.tsx";

const meta = preview.meta({
  title: "Pages / Trending / Components / TrendingListFilters",
  component: TrendingListFilters,
  args: {
    onApply: fn(),
  },
});

export const Default = meta.story({
  name: "Movie Filters",
  args: {
    mediaType: "movie",
    hasActiveFilters: false,
    onApply: fn(),
    onClear: fn(),
    onSortChange: fn(),
  },
});

Default.test(
  "Updates the applied filter count when filters are applied",
  async ({ canvas, canvasElement }) => {
    let appliedFilterCount = 0;

    const body = within(canvasElement.ownerDocument.body);

    const popoverButton = canvas.getByRole("button", { name: /filters/iu });

    async function assertFilterCount(expectedCount: number) {
      await expect(popoverButton).toHaveAccessibleName(
        new RegExp(`filters ${expectedCount.toString()}`, "iu"),
      );
    }

    await userEvent.click(popoverButton);

    const dialog = within(
      await body.findByRole("dialog", { name: /filters/iu }),
    );

    const releaseDateFromInput = dialog.getByRole("textbox", {
      name: /release date from/iu,
    });

    const releaseDateToInput = dialog.getByRole("textbox", {
      name: /release date to/iu,
    });

    await userEvent.type(releaseDateFromInput, "2020-01-01");
    await userEvent.type(releaseDateToInput, "2020-12-31");

    appliedFilterCount += 1;

    await assertFilterCount(appliedFilterCount);

    const genreButton = dialog.getByRole("checkbox", { name: /action/iu });

    await userEvent.click(genreButton);

    appliedFilterCount += 1;

    await assertFilterCount(appliedFilterCount);

    const languageSelect = dialog.getByRole("combobox", {
      name: /language/iu,
    });

    await userEvent.type(languageSelect, "english{Enter}");

    appliedFilterCount += 1;

    await assertFilterCount(appliedFilterCount);

    const contentRatingButton = dialog.getByRole("checkbox", {
      name: /pg-13/iu,
    });

    await userEvent.click(contentRatingButton);

    appliedFilterCount += 1;

    await assertFilterCount(appliedFilterCount);

    const sliders = [/runtime/iu, /vote average/iu, /vote count/iu] as const;

    for (const slider of sliders) {
      const sliderElement = within(
        dialog.getByRole("generic", { name: slider }),
      );

      const minimumSliderHandle = sliderElement.getByRole("slider", {
        name: /minimum/iu,
      });

      await userEvent.type(
        minimumSliderHandle,
        "{ArrowRight}{ArrowRight}{ArrowRight}",
      );

      appliedFilterCount += 1;

      await assertFilterCount(appliedFilterCount);
    }
  },
);

Default.test(
  "Sends the form data to the onApply callback when the Apply button is clicked",
  async ({ canvas, canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);

    const popoverButton = canvas.getByRole("button", { name: /filters/iu });

    await userEvent.click(popoverButton);

    const dialog = within(
      await body.findByRole("dialog", { name: /filters/iu }),
    );

    const releaseDateFromInput = dialog.getByRole("textbox", {
      name: /release date from/iu,
    });

    const releaseDateToInput = dialog.getByRole("textbox", {
      name: /release date to/iu,
    });

    await userEvent.type(releaseDateFromInput, "2020-01-01");
    await userEvent.type(releaseDateToInput, "2020-12-31");

    const applyButton = dialog.getByRole("button", { name: /apply/iu });

    await userEvent.click(applyButton);

    await waitFor(async () => {
      await expect(args.onApply).toHaveBeenCalledWith(
        expect.objectContaining({
          releaseDateFrom: "2020-01-01",
          releaseDateTo: "2020-12-31",
        }),
      );
    });
  },
);

export const ShowFilters = Default.extend({
  args: {
    mediaType: "show",
  },
});

export const Mobile = Default.extend({
  parameters: { viewport: { options: INITIAL_VIEWPORTS } },
  globals: { viewport: { value: "iphone5", isRotated: false } },
});

Mobile.test(
  "Keeps Apply reachable and restores selected filters when reopened",
  async ({ args, canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const toggle = canvas.getByRole("button", { name: /filters/iu });

    await userEvent.click(toggle);

    const dialog = within(
      await body.findByRole("dialog", { name: /filters/iu }),
    );

    await userEvent.click(dialog.getByRole("checkbox", { name: /action/iu }));

    const apply = dialog.getByRole("button", { name: /apply/iu });

    await waitFor(async () => {
      const { left, right, top, bottom } = apply.getBoundingClientRect();

      await expect(left).toBeGreaterThanOrEqual(0);
      await expect(right).toBeLessThanOrEqual(window.innerWidth);
      await expect(top).toBeGreaterThanOrEqual(0);
      await expect(bottom).toBeLessThanOrEqual(window.innerHeight);
      await expect(
        canvasElement.ownerDocument.elementFromPoint(
          (left + right) / 2,
          (top + bottom) / 2,
        ),
      ).toBe(apply);
    });
    await userEvent.click(apply);
    await waitFor(async () => {
      await expect(args.onApply).toHaveBeenCalledOnce();
      await expect(mocked(args.onApply).mock.calls[0]?.[0]).toMatchObject({
        genres: { "28": true },
      });
    });
    await userEvent.click(toggle);

    const reopened = within(
      await body.findByRole("dialog", { name: /filters/iu }),
    );

    await expect(
      reopened.getByRole("checkbox", { name: /action/iu }),
    ).toBeChecked();
    await userEvent.click(reopened.getByRole("button", { name: /^clear$/iu }));
    await expect(args.onClear).toHaveBeenCalledOnce();
  },
);

Mobile.test(
  "Rejects dates outside the catalog range before applying",
  async ({ args, canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);

    await userEvent.click(canvas.getByRole("button", { name: /filters/iu }));

    const dialog = within(
      await body.findByRole("dialog", { name: /filters/iu }),
    );

    await userEvent.type(
      dialog.getByRole("textbox", { name: /release date to/iu }),
      "2100-01-01",
    );
    await userEvent.click(dialog.getByRole("button", { name: /apply/iu }));

    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "1800 to 2099",
    );
    await expect(args.onApply).not.toHaveBeenCalled();
  },
);
