import crypto from "node:crypto";

function getShareSigningSecret(): string {
  const configured =
    process.env.SHARE_SIGNING_SECRET?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim();
  if (configured) {
    return configured;
  }
  return "gufeng-ai-player-local-dev-share-secret";
}

/** Generate a deterministic URL-safe HMAC token authorizing single-track viewing & streaming. */
export function createTrackShareToken(trackId: string): string {
  return crypto
    .createHmac("sha256", getShareSigningSecret())
    .update(`share:v1:${trackId}`)
    .digest("base64url")
    .slice(0, 22);
}

/** Verify a shared-track signature in constant time. */
export function verifyTrackShareToken(
  trackId: string,
  token: string | null | undefined
): boolean {
  if (!token || typeof token !== "string") return false;
  const trimmed = token.trim();
  if (!trimmed) return false;
  const expected = createTrackShareToken(trackId);
  const actualBuf = Buffer.from(trimmed, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}
