import {
  Home,
  LayoutDashboard,
  Library,
  Search,
  CalendarDays,
  User,
} from "lucide-react";
import { DateTime } from "luxon";
import { expect, screen, within } from "storybook/test";
import { INITIAL_VIEWPORTS } from "storybook/viewport";

import preview from "#.storybook/preview.tsx";
import { PageWrapper } from "#app/(protected)/_components/page-wrapper.tsx";
import { NotificationsProvider } from "#components/providers/notifications-provider.tsx";

const meta = preview.meta({
  title: "Components / PageWrapper",
  component: PageWrapper,
  args: {
    children: <p>Page content</p>,
    sidebarItems: [
      { href: "/", icon: <Home />, label: "Home" },
      { href: "/dashboard", icon: <LayoutDashboard />, label: "Dashboard" },
      { href: "/library", icon: <Library />, label: "Library" },
      { href: "/explore", icon: <Search />, label: "Explore" },
      { href: "/calendar", icon: <CalendarDays />, label: "Calendar" },
      { href: "/profile", icon: <User />, label: "Profile" },
    ],
    user: {
      banned: false,
      createdAt: DateTime.now().toJSDate(),
      email: "user@example.com",
      id: "user-id-123",
      emailVerified: true,
      name: "User Name",
      updatedAt: DateTime.now().toJSDate(),
    },
    userAgentHeader: "",
  },
  decorators: [
    (Story) => (
      <NotificationsProvider>
        <Story />
      </NotificationsProvider>
    ),
  ],
  parameters: {
    layout: "fullscreen",
  },
});

export const Default = meta.story();

export const Mobile = Default.extend({
  args: {
    sidebarItems: [
      { href: "/", icon: <Home />, label: "Home" },
      { href: "/library", icon: <Library />, label: "Library" },
      {
        href: "/dashboard",
        icon: <LayoutDashboard />,
        label: "Dashboard",
        hidden: true,
      },
    ],
  },
  parameters: { viewport: { options: INITIAL_VIEWPORTS } },
  globals: { viewport: { value: "iphone5", isRotated: false } },
});

Mobile.test(
  "Opens and dismisses the menu with only enabled destinations",
  async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "Open navigation" });

    await userEvent.click(trigger);

    const menu = within(
      await screen.findByRole("dialog", { name: "Navigation" }),
    );

    await expect(menu.getByRole("link", { name: "Library" })).toHaveAttribute(
      "href",
      "/library",
    );
    await expect(
      menu.queryByRole("link", { name: "Dashboard" }),
    ).not.toBeInTheDocument();
    await userEvent.click(menu.getByRole("button", { name: "Close" }));
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  },
);

Mobile.test(
  "Offers login instead of logout when the session is missing",
  { args: { user: undefined } },
  async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Open navigation" }),
    );

    const menu = within(
      await screen.findByRole("dialog", { name: "Navigation" }),
    );

    await expect(menu.getByRole("link", { name: "Login" })).toHaveAttribute(
      "href",
      "/login",
    );
    await expect(
      menu.queryByRole("button", { name: "Logout" }),
    ).not.toBeInTheDocument();
    await userEvent.click(menu.getByRole("button", { name: "Close" }));
  },
);
