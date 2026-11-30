import { randomUUID } from "node:crypto";
import { one, run } from "./db";
import type { GoogleProfile } from "./google-oauth";

export type GoogleSignInResult = { accountId: string } | { error: "email_in_use" | "failed" };

// Google accounts are matched by Google's stable subject id. An existing account with the same email
// is never linked automatically, because anyone can register an email without verifying it.
export async function accountForGoogle(profile: GoogleProfile): Promise<GoogleSignInResult> {
  const linked = await one<{ id: string }>("SELECT id FROM accounts WHERE google_sub = $1", [profile.sub]);
  if (linked) return { accountId: linked.id };

  const sameEmail = await one<{ id: string }>("SELECT id FROM accounts WHERE email = $1", [profile.email]);
  if (sameEmail) return { error: "email_in_use" };

  const id = randomUUID();
  const inserted = await run(
    "INSERT INTO accounts (id, email, password_hash, google_sub) VALUES ($1, $2, NULL, $3) ON CONFLICT (email) DO NOTHING",
    [id, profile.email, profile.sub],
  );
  return inserted === 1 ? { accountId: id } : { error: "email_in_use" };
}
