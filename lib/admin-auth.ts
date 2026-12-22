import { cookies } from "next/headers";

/**
 * Shared constants for the demo-grade admin gate.
 *
 * Imported by both `proxy.ts` (cookie check) and `lib/admin-actions.ts`
 * (login/logout server actions) so the password and cookie name live in
 * exactly one place.
 *
 * DEMO ONLY: the password is a hardcoded literal and the cookie value is
 * the password itself. Not suitable for real auth — replace with a random
 * opaque token compared against a server-side allowlist (or a signed
 * value) before shipping anything user-facing.
 */
export const ADMIN_PASSWORD = "letmeinadminagent";

export const ADMIN_USER_ID = "admin";

export const ADMIN_COOKIES = [
  { name: "admin_auth", path: "/admin" },
  { name: "admin_api_auth", path: "/api/admin" },
] as const;

interface CookieReader {
  get(name: string): { value: string } | undefined;
}

export function hasAdminCookie(jar: CookieReader): boolean {
  return ADMIN_COOKIES.some(({ name }) => {
    return jar.get(name)?.value === ADMIN_PASSWORD;
  });
}

export async function isAdminRequest(): Promise<boolean> {
  const store = await cookies();

  return hasAdminCookie(store);
}

export async function getAdminUserId(): Promise<string | null> {
  return (await isAdminRequest()) ? ADMIN_USER_ID : null;
}

export function notSignedIn() {
  return Response.json({ error: "Not signed in." }, { status: 401 });
}
