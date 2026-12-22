"use server";

import { run } from "@/server/action";
import { actorFor } from "@/server/auth/session";
import { disconnectSwiggy } from "@/server/integrations/swiggy";

/** Unlink the student's Swiggy account: deletes the stored tokens and ends the Swiggy session. */
export async function disconnectSwiggyAction() {
  return run(
    async () => {
      const actor = await actorFor(["student"]);
      await disconnectSwiggy(actor);
    },
    { message: "Swiggy disconnected" },
  );
}
