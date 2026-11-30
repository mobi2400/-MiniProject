import { createHash, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify, type JWTVerifyGetKey } from "jose";

export const googleAuthEndpoint = "https://accounts.google.com/o/oauth2/v2/auth";
export const googleTokenEndpoint = "https://oauth2.googleapis.com/token";
export const googleJwksUrl = "https://www.googleapis.com/oauth2/v3/certs";
export const googleIssuers = ["https://accounts.google.com", "accounts.google.com"];

export const oauthCookieName = "careerpilot_oauth";
const stateIssuer = "careerpilot-oauth";
export const stateLifetimeSeconds = 600;

export type GoogleProfile = { sub: string; email: string; name: string | null };

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function codeChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function buildAuthorizationUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  challenge: string;
}): string {
  const url = new URL(googleAuthEndpoint);
  url.search = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: input.state,
    nonce: input.nonce,
    code_challenge: input.challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

// The state, nonce, and PKCE verifier travel in a short-lived signed cookie, not in the URL.
export async function sealOauthState(
  payload: { state: string; nonce: string; verifier: string },
  key: Uint8Array,
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(stateIssuer)
    .setIssuedAt()
    .setExpirationTime(`${stateLifetimeSeconds}s`)
    .sign(key);
}

export async function openOauthState(
  token: string,
  key: Uint8Array,
): Promise<{ state: string; nonce: string; verifier: string } | null> {
  try {
    const { payload } = await jwtVerify(token, key, { issuer: stateIssuer, algorithms: ["HS256"] });
    if (typeof payload.state === "string" && typeof payload.nonce === "string" && typeof payload.verifier === "string") {
      return { state: payload.state, nonce: payload.nonce, verifier: payload.verifier };
    }
  } catch {
    // Expired, tampered, or missing: the caller treats this as a failed sign-in.
  }
  return null;
}

export async function exchangeCode(
  input: { code: string; verifier: string; clientId: string; clientSecret: string; redirectUri: string },
  request: typeof fetch = fetch,
): Promise<string | null> {
  const response = await request(googleTokenEndpoint, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: input.code,
      code_verifier: input.verifier,
      client_id: input.clientId,
      client_secret: input.clientSecret,
      redirect_uri: input.redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { id_token?: unknown };
  return typeof body.id_token === "string" ? body.id_token : null;
}

// Checks the signature (against Google's keys), issuer, audience, expiry, nonce, and that the email is verified.
export async function verifyGoogleIdToken(
  idToken: string,
  options: { clientId: string; nonce: string; keys: JWTVerifyGetKey },
): Promise<GoogleProfile | null> {
  try {
    const { payload } = await jwtVerify(idToken, options.keys, {
      issuer: googleIssuers,
      audience: options.clientId,
      algorithms: ["RS256"],
    });
    if (payload.nonce !== options.nonce) return null;
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") return null;
    const verified = payload.email_verified === true || payload.email_verified === "true";
    if (!verified) return null;
    return {
      sub: payload.sub,
      email: payload.email.trim().toLowerCase(),
      name: typeof payload.name === "string" ? payload.name.slice(0, 120) : null,
    };
  } catch {
    return null;
  }
}
