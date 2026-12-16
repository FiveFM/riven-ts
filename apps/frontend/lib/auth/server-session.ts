import { cache } from "react";

import { authClient } from "./client.ts";

// Share work within one render only. A later request may follow a logout,
// a session revocation or a change to the user's role.
export const getServerSession = cache(async () => {
  const { data } = await authClient.getSession({
    query: { disableCookieCache: true },
  });

  return data ?? null;
});
