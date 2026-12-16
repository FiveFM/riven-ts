import { expect, it, vi } from "vitest";

import { getServerSession } from "./server-session.ts";

const getSession = vi.hoisted(() => vi.fn<() => Promise<{ data: unknown }>>());

vi.mock(import("./client.ts"), () => ({
  authClient: { getSession } as never,
}));

it("honors revocation on the next request even with an unchanged cookie", async () => {
  getSession.mockResolvedValueOnce({ data: { user: { role: "admin" } } });
  getSession.mockResolvedValueOnce({ data: null });

  const first = await getServerSession();

  expect(first?.user.role).toBe("admin");

  await expect(getServerSession()).resolves.toBeNull();

  expect(getSession).toHaveBeenLastCalledWith({
    query: { disableCookieCache: true },
  });
});
