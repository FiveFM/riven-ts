import { expect, waitFor } from "storybook/test";

import preview from "#.storybook/preview.tsx";

import { CastMemberCarousel } from "./cast-member-carousel.tsx";

const meta = preview.meta({
  title: "Pages / SingleMediaItem / Components / CastMemberCarousel",
  component: CastMemberCarousel,
});

const cast = Array.from({ length: 41 }, (_, index) => ({
  id: String(index),
  name: `Actor ${String(index + 1)}`,
  character: `Character ${String(index + 1)}`,
  profileUrl: null,
}));

export const ShortCast = meta.story({ args: { cast: cast.slice(0, 3) } });

export const LongCast = meta.story({ args: { cast } });

LongCast.test(
  "Reaches the full cast without rendering all cards initially",
  async ({ canvas, userEvent }) => {
    const carousel = canvas.getByRole("region", { name: "Cast" });

    await expect(canvas.getAllByRole("group")).toHaveLength(20);
    await expect(canvas.queryByText("Actor 21")).not.toBeInTheDocument();

    carousel.focus();

    for (const target of [21, 41]) {
      for (
        let i = 0;
        i < 20 && !canvas.queryByText(`Actor ${String(target)}`);
        i += 1
      ) {
        await userEvent.keyboard("{ArrowRight}");
        await new Promise((resolve) => {
          setTimeout(resolve, 70);
        });
      }

      await waitFor(async () => {
        await expect(
          canvas.getByText(`Actor ${String(target)}`),
        ).toBeInTheDocument();
      });
    }

    await expect(canvas.getAllByRole("group")).toHaveLength(cast.length);
    await expect(canvas.getByText("Actor 1")).toBeInTheDocument();
  },
);
