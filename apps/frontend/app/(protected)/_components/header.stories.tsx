import { getRouter } from "@storybook/nextjs-vite/navigation.mock";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { preview } from "#.storybook/preview.tsx";
import { Header } from "#app/(protected)/_components/header.tsx";

const meta = preview.meta({
  title: "Components / Header",
  component: Header,
  args: {
    signedIn: true,
    sidebarItems: [],
    modifierKey: "⌃" as const,
  },
  parameters: {
    layout: "fullscreen",
  },
});

export const Default = meta.story({});

Default.test(
  "When not on the explore page, it navigates with .push()",
  async ({ canvasElement }) => {
    const router = getRouter();
    const canvas = within(canvasElement);
    const input = canvas.getByRole("textbox", { name: /search/iu });

    await userEvent.type(input, "test search query");

    await waitFor(async () => {
      await expect(router.push).toHaveBeenCalledWith(
        "/explore?query=test%20search%20query",
      );
    });
  },
);

Default.test(
  "Pre-fills the search from the URL without navigating",
  {
    parameters: {
      nextjs: {
        navigation: {
          pathname: "/explore",
          query: { query: "the matrix" },
        },
      },
    },
  },
  async ({ canvasElement }) => {
    const router = getRouter();
    const canvas = within(canvasElement);

    await expect(canvas.getByRole("textbox", { name: /search/iu })).toHaveValue(
      "the matrix",
    );

    // Outlast the 300ms search debounce
    await new Promise((resolve) => {
      setTimeout(resolve, 500);
    });

    await expect(router.push).not.toHaveBeenCalled();
    await expect(router.replace).not.toHaveBeenCalled();
  },
);

Default.test(
  "When already on the explore page, it navigates with .replace()",
  {
    parameters: {
      nextjs: {
        navigation: {
          pathname: "/explore",
        },
      },
    },
  },
  async ({ canvasElement }) => {
    const router = getRouter();
    const canvas = within(canvasElement);
    const input = canvas.getByRole("textbox", { name: /search/iu });

    await userEvent.type(input, "test search query");

    await waitFor(async () => {
      await expect(router.replace).toHaveBeenCalledWith(
        "/explore?query=test%20search%20query",
      );
    });
  },
);

Default.test(
  "Submitting a search cancels the pending debounced navigation",
  async ({ canvas }) => {
    const router = getRouter();

    await userEvent.type(
      canvas.getByRole("textbox", { name: "Search" }),
      "dune{Enter}",
    );
    await waitFor(async () => {
      await expect(router.push).toHaveBeenCalledWith("/explore?query=dune");
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 500);
    });
    await expect(router.push).toHaveBeenCalledTimes(1);
  },
);

Default.test(
  "Backspacing while a search is pending requests the original term again",
  {
    parameters: {
      nextjs: {
        navigation: { pathname: "/explore", query: { query: "dune" } },
      },
    },
  },
  async ({ canvas }) => {
    const router = getRouter();
    const search = canvas.getByRole("textbox", { name: "Search" });

    await userEvent.type(search, "s");
    await waitFor(async () => {
      await expect(router.replace).toHaveBeenCalledWith("/explore?query=dunes");
    });

    await userEvent.keyboard("{Backspace}");
    await waitFor(async () => {
      await expect(router.replace).toHaveBeenLastCalledWith(
        "/explore?query=dune",
      );
    });
  },
);

Default.test("An external search navigates only once", async ({ canvas }) => {
  const router = getRouter();

  globalThis.dispatchEvent(
    new CustomEvent("riven:search", { detail: { query: "dune" } }),
  );

  await waitFor(async () => {
    await expect(canvas.getByRole("textbox", { name: "Search" })).toHaveValue(
      "dune",
    );
  });
  await new Promise((resolve) => {
    setTimeout(resolve, 500);
  });
  await expect(router.push).toHaveBeenCalledTimes(1);
  await expect(router.push).toHaveBeenCalledWith("/explore?query=dune");
});
