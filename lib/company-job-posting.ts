import { Resolver } from "node:dns/promises";
import { get } from "node:https";
import { isIPv4 } from "node:net";
import { listingText } from "./job-listing";

const blockedSourceNames = /(?:^|\.)(?:greenhouse\.io|lever\.co|linkedin\.com|indeed\.com|naukri\.com|internshala\.com|myworkdayjobs\.com)(?:\.|$)/u;

export function companyJobUrl(url: URL) {
  const parts = url.pathname.split("/").filter(Boolean);
  const section = parts.findIndex((part) => /^(?:careers?|jobs?|vacancies|openings|opportunities)$/iu.test(part));
  if (blockedSourceNames.test(url.hostname) || section < 0 || section === parts.length - 1 ||
    parts.some((part) => /^(?:search|search-results|all-jobs|job-listings)$/iu.test(part))) return null;
  const canonical = new URL(url);
  for (const key of [...canonical.searchParams.keys()]) {
    if (/^utm_/iu.test(key)) canonical.searchParams.delete(key);
  }
  return canonical.href;
}

export function publicPostingAddress(address: string) {
  if (!isIPv4(address)) return false;
  const [a, b, c] = address.split(".").map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 ||
    (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
}

// Connect to the checked address and authenticate the original host. Redirects are never followed.
async function readPublicPosting(url: URL): Promise<string> {
  const addresses = await new Resolver({ timeout: 2000, tries: 1 }).resolve4(url.hostname);
  if (addresses.length === 0 || !addresses.every(publicPostingAddress)) throw new Error("Posting host unavailable");
  const signal = AbortSignal.timeout(6500);
  const response = await new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
    get({
      hostname: addresses[0], servername: url.hostname, port: 443, agent: false, signal,
      path: `${url.pathname}${url.search}`, headers: { Host: url.hostname, Accept: "text/html", "Accept-Encoding": "identity" },
    }, resolve).once("error", reject);
  });
  if (response.statusCode !== 200 || !/^(?:text\/html|application\/xhtml\+xml)\b/iu.test(response.headers["content-type"] ?? "") ||
    (response.headers["content-encoding"] && response.headers["content-encoding"] !== "identity")) {
    response.destroy();
    throw new Error("Posting response unavailable");
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error("Posting is too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size).toString("utf8");
}

type Markup = Record<string, unknown>;

function node(value: unknown): Markup | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Markup : null;
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function parseCompanyJobMarkup(html: string, url: URL) {
  const jobs: Markup[] = [];
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/giu)) {
    if (!/\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json(?:\s|$))/iu.test(attributes)) continue;
    let parsed: unknown;
    try { parsed = JSON.parse(body); } catch { continue; }
    const root = Array.isArray(parsed) ? parsed : [parsed];
    for (const value of root) {
      const entry = node(value);
      if (!entry) continue;
      for (const item of [entry, ...(Array.isArray(entry["@graph"]) ? entry["@graph"] : [])]) {
        const candidate = node(item);
        const type = candidate?.["@type"];
        if (candidate && (type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting")))) jobs.push(candidate);
      }
    }
  }
  if (jobs.length !== 1) return null;
  const job = jobs[0];
  if (job.url) {
    const match = typeof job.url === "string" ? URL.parse(job.url, url) : null;
    if (!match || match.origin !== url.origin || match.pathname.replace(/\/$/u, "") !== url.pathname.replace(/\/$/u, "")) return null;
  }
  if (typeof job.validThrough === "string" && Date.parse(job.validThrough) <= Date.now()) return null;
  const title = text(job.title);
  const company = text(node(job.hiringOrganization)?.name);
  const description = listingText(text(job.description));
  if (!title || title.length > 160 || !company || description.length < 80 || description.length > 20000) return null;
  const locations = Array.isArray(job.jobLocation) ? job.jobLocation : [job.jobLocation];
  const place = locations.map((location) => {
    const address = node(node(location)?.address);
    return [address?.addressLocality, address?.addressRegion, address?.addressCountry].map(text).filter(Boolean).join(", ");
  }).filter(Boolean);
  const location = job.jobLocationType === "TELECOMMUTE" ? "Remote" : [...new Set(place)].join(" · ");
  return { title, company: company.slice(0, 240), description, location: location.slice(0, 240), url: url.href,
    sourceId: "company-site", listingId: url.href };
}

export async function importCompanyJob(url: URL) {
  return parseCompanyJobMarkup(await readPublicPosting(url), url);
}
