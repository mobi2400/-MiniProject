import { importGreenhouseJob, listingText } from "./job-listing";
import { greenhouseJobUrl, leverJobUrl, parseJobUrl, portalJobUrl, readBoundedJson } from "./job-url";
import { companyJobUrl, importCompanyJob } from "./company-job-posting";

type Posting = { title: string; description: string; url: string; listingId: string; sourceId: string; company: string; location: string };

export function identifyJobSource(url: URL) {
  const greenhouse = greenhouseJobUrl(url);
  if (greenhouse) return { kind: "greenhouse" as const, ...greenhouse };
  const lever = leverJobUrl(url);
  if (lever) return { kind: "lever" as const, ...lever };
  const portal = portalJobUrl(url);
  if (portal) return { kind: "tavily" as const, ...portal };
  const company = companyJobUrl(url);
  return company ? { kind: "company" as const, canonicalUrl: company } : null;
}

function label(value: unknown, limit = 240) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

async function importLeverJob(source: NonNullable<ReturnType<typeof leverJobUrl>>, request: typeof fetch): Promise<Posting | null> {
  const response = await request(`https://${source.apiHost}/v0/postings/${source.company}/${source.listingId}`, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(7000),
  });
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok) throw new Error("Job board unavailable");
  const job = await readBoundedJson(response) as {
    id?: string; text?: string; description?: string; descriptionPlain?: string; additional?: string;
    lists?: { text?: string; content?: string }[]; categories?: { location?: string }; company?: string;
  } | null;
  if (job?.id !== source.listingId) return null;
  const title = label(job.text, 160);
  const sections = Array.isArray(job.lists) ? job.lists.flatMap((entry) =>
    entry && typeof entry.content === "string" ? [label(entry.text), listingText(entry.content)] : []) : [];
  const description = [label(job.descriptionPlain, 20001) || listingText(label(job.description, 200000)), ...sections,
    listingText(label(job.additional, 200000))].filter(Boolean).join("\n\n");
  if (!title || description.length < 80 || description.length > 20000) return null;
  return { title, description, url: source.canonicalUrl, listingId: source.listingId, sourceId: "lever",
    company: label(job.company), location: label(job.categories?.location) };
}

async function importPortalJob(source: NonNullable<ReturnType<typeof portalJobUrl>>, apiKey: string, request: typeof fetch): Promise<Posting | null> {
  const response = await request("https://api.tavily.com/extract", {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12000),
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ urls: [source.canonicalUrl], extract_depth: "advanced", format: "markdown", timeout: 10 }),
  });
  if (!response.ok) throw new Error("Job extraction unavailable");
  const payload = await readBoundedJson(response) as { results?: { url?: string; raw_content?: string }[] } | null;
  if (!Array.isArray(payload?.results) || payload.results.length !== 1) return null;
  const result = payload.results[0];
  const url = typeof result?.url === "string" ? parseJobUrl(result.url) : null;
  if (!url || portalJobUrl(url)?.canonicalUrl !== source.canonicalUrl || typeof result?.raw_content !== "string") return null;
  const document = result.raw_content.replace(/\r\n?/gu, "\n");
  if (/^#{1,3}\s+(?:job search results|sign in to see|verify you are human|access denied)\b/imu.test(document)) return null;
  const heading = /^#\s+(.+)$/gmu;
  const titles = [...document.matchAll(heading)];
  if (titles.length !== 1) return null;
  const title = label(titles[0][1], 160);
  const description = document.slice(titles[0].index + titles[0][0].length).split(
    /^#{1,6}\s+(?:similar jobs|related jobs|more jobs|recommended jobs|how to apply)\b/imu, 1,
  )[0].trim();
  const hasResponsibilities = /^\s*(?:#+\s*)?(?:responsibilities|what you(?:’|'| wi)ll do|role overview|about the (?:job|role))\b/imu.test(description);
  const hasRequirements = /^\s*(?:#+\s*)?(?:requirements|qualifications|(?:required|minimum) qualifications|what you(?:’|'| wi)ll need)\b/imu.test(description);
  if (!title || description.length < 160 || description.length > 20000 || !hasResponsibilities || !hasRequirements) return null;
  return { title, description, url: source.canonicalUrl, listingId: source.canonicalUrl, sourceId: source.provider,
    company: label(/^\s*company:\s*(.+)$/imu.exec(description)?.[1]), location: label(/^\s*location:\s*(.+)$/imu.exec(description)?.[1]) };
}

export async function importJobPosting(url: URL, request = fetch, apiKey = process.env.TAVILY_API_KEY?.trim()): Promise<Posting | null> {
  const source = identifyJobSource(url);
  if (!source) return null;
  if (source.kind === "greenhouse") return importGreenhouseJob(url, request);
  if (source.kind === "lever") return importLeverJob(source, request);
  if (source.kind === "company") return importCompanyJob(new URL(source.canonicalUrl));
  return apiKey ? importPortalJob(source, apiKey, request) : null;
}
