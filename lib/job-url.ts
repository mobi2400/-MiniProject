import { isIP } from "node:net";

export function parseJobUrl(input: string): URL | null {
  const value = input.trim();
  if (value.length > 2048 || !/^https:\/\//iu.test(value) || /[\\\s\p{Cc}]/u.test(value)) return null;
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port ||
    isIP(url.hostname.replace(/^\[|\]$/gu, "")) ||
    !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/u.test(url.hostname) ||
    /\.(?:localhost|local|internal|test|invalid|example|onion|lan|home|arpa|alt)$/u.test(url.hostname)) return null;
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

export function leverJobUrl(url: URL) {
  const region = url.hostname === "jobs.lever.co" ? "global" : url.hostname === "jobs.eu.lever.co" ? "eu" : null;
  const match = /^\/([a-z0-9_-]{1,80})\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/?$/iu.exec(url.pathname);
  if (!region || !match) return null;
  const company = match[1].toLowerCase();
  const listingId = match[2].toLowerCase();
  const apiHost = region === "eu" ? "api.eu.lever.co" : "api.lever.co";
  return { company, listingId, apiHost, canonicalUrl: `https://${url.hostname}/${company}/${listingId}` };
}

export function portalJobUrl(url: URL) {
  const { hostname, pathname } = url;
  const indeedId = url.searchParams.get("jk");
  if (["indeed.com", "www.indeed.com", "in.indeed.com"].includes(hostname) && pathname === "/viewjob" &&
    indeedId && /^[a-f0-9]{16}$/iu.test(indeedId)) {
    return { provider: "indeed", canonicalUrl: `https://${hostname}/viewjob?jk=${indeedId}` };
  }
  const supported =
    (["linkedin.com", "www.linkedin.com"].includes(hostname) && /^\/jobs\/view\/(?:[^/]+-)?\d+\/?$/u.test(pathname) && "linkedin") ||
    (["naukri.com", "www.naukri.com"].includes(hostname) && /^\/job-listings-[^/]+-\d+\/?$/u.test(pathname) && "naukri") ||
    (["internshala.com", "www.internshala.com"].includes(hostname) && /^\/(?:internship|job)\/detail\/[^/]+\/?$/u.test(pathname) && "internshala") ||
    (/^[a-z0-9][a-z0-9-]*(?:\.wd\d+)?\.myworkdayjobs\.com$/u.test(hostname) && /\/job\/.+_R[0-9a-z_-]+\/?$/iu.test(pathname) && "workday");
  return supported ? { provider: supported, canonicalUrl: `https://${hostname}${pathname.replace(/\/$/u, "")}` } : null;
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
