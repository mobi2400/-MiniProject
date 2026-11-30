import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { sessionKey } from "../../../lib/session";
import {
  buildAuthorizationUrl,
  codeChallenge,
  oauthCookieName,
  randomToken,
  sealOauthState,
  stateLifetimeSeconds,
} from "../../../lib/google-oauth";

export async function GET() {
  const key = sessionKey();
  const base = process.env.APP_URL?.replace(/\/$/, "");
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!key || !base || !clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/account?error=google_not_configured", base ?? "http://localhost:3000"));
  }

  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken();
  const sealed = await sealOauthState({ state, nonce, verifier }, key);
  (await cookies()).set(oauthCookieName, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: stateLifetimeSeconds,
  });

  return NextResponse.redirect(
    buildAuthorizationUrl({
      clientId,
      redirectUri: `${base}/auth/google/callback`,
      state,
      nonce,
      challenge: codeChallenge(verifier),
    }),
  );
}
