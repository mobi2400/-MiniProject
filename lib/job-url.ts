import { isIP } from "node:net";

export function parseJobUrl(input: string): URL | null {
  const value = input.trim();
  if (value.length > 2048 || !/^https:\/\//iu.test(value) || /[\\\s\p{Cc}]/u.test(value)) return null;
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port ||
    isIP(url.hostname.replace(/^\[|\]$/gu, "")) ||
    !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/u.test(url.hostname) ||
    /\.(?:localhost|local|internal|test|invalid|example|onion|lan|home)$/u.test(url.hostname)) return null;
  url.hash = "";
  return url;
}

export function greenhouseJobUrl(url: URL) {
  if (url.hostname !== "boards.greenhouse.io" && url.hostname !== "job-boards.greenhouse.io") return null;
  const match = /^\/([a-z0-9_-]{1,80})\/jobs\/([1-9]\d{0,15})\/?$/iu.exec(url.pathname);
  if (!match) return null;
  const board = match[1].toLowerCase();
  const listingId = match[2];
  return { board, listingId, canonicalUrl: `https://job-boards.greenhouse.io/${board}/jobs/${listingId}` };
}

export async function readBoundedJson(response: Response, maxBytes = 512 * 1024): Promise<unknown> {
  if (!response.body) throw new Error("Empty posting response");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error("Posting response too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks, size).toString("utf8"));
}
