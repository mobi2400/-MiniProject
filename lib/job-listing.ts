import { convert } from "html-to-text";
import type { Board } from "./job-sources";
import { greenhouseJobUrl, readBoundedJson } from "./job-url";

async function fetchListing(board: Board, listingId: string, request: typeof fetch) {
  if (!/^[1-9]\d{0,15}$/u.test(listingId)) throw new Error("Invalid listing identifier");
  return request(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.id)}/jobs/${listingId}`, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
}

export async function checkListingStatus(board: Board, listingId: string, request = fetch): Promise<"open" | "closed"> {
  const response = await fetchListing(board, listingId, request);
  if (response.status === 404 || response.status === 410) return "closed";
  if (!response.ok) throw new Error("Job board unavailable");
  const listing = await response.json();
  if (String(listing?.id) !== listingId) throw new Error("Unexpected listing response");
  return Date.parse(listing.application_deadline) <= Date.now() ? "closed" : "open";
}

export async function readListing(board: Board, listingId: string, request = fetch) {
  const response = await fetchListing(board, listingId, request);
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok) throw new Error("Job board unavailable");
  const job = await response.json();
  if (String(job?.id) !== listingId || typeof job.title !== "string" ||
    typeof job.content !== "string" || typeof job.absolute_url !== "string") return null;
  if (Date.parse(job.application_deadline) <= Date.now()) return null;
  const url = URL.parse(job.absolute_url);
  if (!url || url.protocol !== "https:" || url.username || url.password) return null;
  const description = listingText(job.content.slice(0, 200000)).slice(0, 20000);
  const title = job.title.trim().slice(0, 160);
  if (!description || !title) return null;
  return {
    title, description, listingId, sourceId: board.id, url: url.href, company: board.name,
    location: typeof job.location?.name === "string" ? job.location.name.slice(0, 240) : "Not specified",
  };
}

export function listingText(html: string) {
  const options = { wordwrap: false as const, selectors: [{ selector: "a", options: { ignoreHref: true } }] };
  const decoded = convert(html, options);
  return (/^\s*&lt;/iu.test(html) ? convert(decoded, options) : decoded).trim();
}

export async function importGreenhouseJob(url: URL, request = fetch) {
  const source = greenhouseJobUrl(url);
  if (!source) return null;
  const response = await fetchListing({ id: source.board, name: source.board }, source.listingId, request);
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok) throw new Error("Job board unavailable");
  const job = await readBoundedJson(response) as {
    id?: number; title?: string; content?: string; company_name?: string;
    location?: { name?: string }; application_deadline?: string;
  } | null;
  if (String(job?.id) !== source.listingId || typeof job?.title !== "string" || typeof job.content !== "string" ||
    (typeof job.application_deadline === "string" && Date.parse(job.application_deadline) <= Date.now())) return null;
  const title = job.title.trim();
  const description = listingText(job.content);
  if (!title || title.length > 160 || description.length < 80 || description.length > 20000) return null;
  return {
    title, description, url: source.canonicalUrl, listingId: source.listingId, sourceId: source.board,
    company: typeof job.company_name === "string" ? job.company_name.trim().slice(0, 240) : "",
    location: typeof job.location?.name === "string" ? job.location.name.trim().slice(0, 240) : "",
  };
}
