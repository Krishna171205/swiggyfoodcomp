import type { Role } from "@/lib/constants";

/** The authenticated caller, resolved server-side from the session and the profiles table. */
export interface Actor {
  id: string;
  role: Role;
  email: string;
  fullName: string;
  campusId: string | null;
}
