import { test } from "node:test";
import assert from "node:assert/strict";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import {
  buildAuthorizationUrl,
  codeChallenge,
  openOauthState,
  sealOauthState,
  verifyGoogleIdToken,
} from "../lib/google-oauth";

const clientId = "test-client.apps.googleusercontent.com";
const nonce = "nonce-123";

async function signingSetup() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  return { privateKey, keys: createLocalJWKSet({ keys: [jwk] }) };
}

async function idToken(privateKey: CryptoKey, claims: Record<string, unknown>) {
  const base = {
    iss: "https://accounts.google.com",
    aud: clientId,
    sub: "google-subject-1",
    email: "Student@Example.com",
    email_verified: true,
    name: "Asha Student",
    nonce,
  };
  const { exp, ...rest } = claims;
  return new SignJWT({ ...base, ...rest })
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuedAt()
    .setExpirationTime(typeof exp === "number" ? exp : "5m")
    .sign(privateKey);
}

test("PKCE challenge matches the RFC 7636 example", () => {
  assert.equal(
    codeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  );
});

test("authorization URL asks for the right scopes and uses PKCE with state and nonce", () => {
  const url = new URL(buildAuthorizationUrl({
    clientId,
    redirectUri: "https://app.example/auth/google/callback",
    state: "s1",
    nonce: "n1",
    challenge: "c1",
  }));
  assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(url.searchParams.get("scope"), "openid email profile");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("state"), "s1");
  assert.equal(url.searchParams.get("nonce"), "n1");
});

test("sealed OAuth state opens with the right key and is rejected otherwise", async () => {
  const key = new TextEncoder().encode("a".repeat(40));
  const other = new TextEncoder().encode("b".repeat(40));
  const sealed = await sealOauthState({ state: "s", nonce: "n", verifier: "v" }, key);
  assert.deepEqual(await openOauthState(sealed, key), { state: "s", nonce: "n", verifier: "v" });
  assert.equal(await openOauthState(sealed, other), null);
  assert.equal(await openOauthState("not-a-token", key), null);
});

test("a valid Google ID token yields a lowercased, verified profile", async () => {
  const { privateKey, keys } = await signingSetup();
  const profile = await verifyGoogleIdToken(await idToken(privateKey, {}), { clientId, nonce, keys });
  assert.deepEqual(profile, { sub: "google-subject-1", email: "student@example.com", name: "Asha Student" });
});

test("ID tokens are rejected for wrong nonce, audience, issuer, unverified email, and expiry", async () => {
  const { privateKey, keys } = await signingSetup();
  const check = async (claims: Record<string, unknown>) =>
    verifyGoogleIdToken(await idToken(privateKey, claims), { clientId, nonce, keys });

  assert.equal(await check({ nonce: "other" }), null, "nonce");
  assert.equal(await check({ aud: "someone-else" }), null, "audience");
  assert.equal(await check({ iss: "https://evil.example" }), null, "issuer");
  assert.equal(await check({ email_verified: false }), null, "unverified email");
  assert.equal(await check({ exp: Math.floor(Date.now() / 1000) - 60 }), null, "expired");
});

test("ID tokens signed by another key are rejected", async () => {
  const { keys } = await signingSetup();
  const attacker = await generateKeyPair("RS256");
  const forged = await idToken(attacker.privateKey, {});
  assert.equal(await verifyGoogleIdToken(forged, { clientId, nonce, keys }), null);
});
