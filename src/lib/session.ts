import "server-only";
import { cookies } from "next/headers";
import { COOKIE_NAME, isValidToken } from "./password";

/**
 * The site is open to anyone with the link. The shared-password gate is kept
 * and comes back with the env var SITE_GATE=on (Vercel → Environment Variables).
 */
export const GATE_ENABLED = process.env.SITE_GATE === "on";

export async function isUnlocked(): Promise<boolean> {
  if (!GATE_ENABLED) return true;
  const jar = await cookies();
  return isValidToken(jar.get(COOKIE_NAME)?.value);
}
