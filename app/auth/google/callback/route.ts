import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { accountForGoogle } from "../../../../lib/google-account";
import {
  exchangeCode,
  googleJwksUrl,
  oauthCookieName,
  openOauthState,
  verifyGoogleIdToken,
} from "../../../../lib/google-oauth";
import { sessionKey, startSession } from "../../../../lib/session";
import { createRemoteJWKSet } from "jose";

const keys = createRemoteJWKSet(new URL(googleJwksUrl));

function fail(base: string | undefined, code: string) {
  return NextResponse.redirect(new URL(`/account?error=${code}`, base ?? "http://localhost:3000"));
}

export async function GET(request: NextRequest) {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  const key = sessionKey();
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!key || !base || !clientId || !clientSecret) return fail(base, "google_not_configured");

  const jar = await cookies();
  const stored = jar.get(oauthCookieName)?.value ?? "";
  jar.delete(oauthCookieName);

  const params = request.nextUrl.searchParams;
  if (params.get("error")) return fail(base, "google_cancelled");

  const state = await openOauthState(stored, key);
  const code = params.get("code");
  if (!state || !code || params.get("state") !== state.state) return fail(base, "google_failed");

  const idToken = await exchangeCode({
    code,
    verifier: state.verifier,
    clientId,
    clientSecret,
    redirectUri: `${base}/auth/google/callback`,
  });
  if (!idToken) return fail(base, "google_failed");

  const profile = await verifyGoogleIdToken(idToken, { clientId, nonce: state.nonce, keys });
  if (!profile) return fail(base, "google_failed");

  const result = await accountForGoogle(profile);
  if ("error" in result) return fail(base, result.error);

  await startSession(result.accountId, key);
  return NextResponse.redirect(new URL("/profile", base));
}
