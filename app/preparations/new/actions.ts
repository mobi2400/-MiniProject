"use server";

import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { one } from "../../../lib/db";
import { readCv } from "../../../lib/cv";
import { reserveJobIntelligenceRequest } from "../../../lib/job-intelligence-usage";
import { identifyJobSource, importJobPosting } from "../../../lib/job-url-import";
import { parseJobUrl } from "../../../lib/job-url";
import { createPreparation, readTargetJob } from "../../../lib/preparations";
import { requireAccount } from "../../../lib/session";

function jobUrlPreparationId(account: string, url: string) {
  return createHash("sha256").update(JSON.stringify([account, "job-url", url])).digest("hex");
}

export async function submitJobUrl(_: { error: string; url: string }, data: FormData) {
  const accountId = await requireAccount();
  const profile = await one("SELECT 1 FROM profiles WHERE account_id = $1", [accountId]);
  if (!profile) redirect("/profile");
  const input = data.get("url");
  const url = typeof input === "string" ? parseJobUrl(input) : null;
  if (!url) return { error: "Enter a valid public HTTPS job posting link.", url: "" };
  const source = identifyJobSource(url);
  if (!source) return { error: "Use a supported individual job link, or paste the description below.", url: url.href };

  const id = jobUrlPreparationId(accountId, source.canonicalUrl);
  let hasCv = false;
  try {
    if (!(await readTargetJob(accountId, id))) {
      if (!(await reserveJobIntelligenceRequest(accountId, "import"))) {
        return { error: "You’ve reached today’s job import limit. You can still paste the description below.", url: url.href };
      }
      const posting = await importJobPosting(url);
      if (!posting) return { error: "The full posting could not be read. Paste its description below.", url: url.href };
      await createPreparation(accountId, id, posting.title, posting.description, { ...posting, importedByUrl: true });
    }
    hasCv = Boolean(await readCv(accountId, id));
  } catch {
    return { error: "The posting could not be imported. Try again or paste the description below.", url: url.href };
  }
  redirect(`/preparations/${id}/${hasCv ? "analysis" : "setup"}`);
}

export async function submitTargetJob(id: string, _: string, data: FormData) {
  const accountId = await requireAccount();
  const profile = await one("SELECT 1 FROM profiles WHERE account_id = $1", [accountId]);
  if (!profile) redirect("/profile");
  const rawTitle = data.get("title");
  const rawDescription = data.get("description");
  const title = typeof rawTitle === "string" ? rawTitle.trim() : "";
  const description = typeof rawDescription === "string" ? rawDescription.trim() : "";
  if (!title || title.length > 160 || !description || description.length > 20000) {
    return "Enter a role title and job description within the listed limits.";
  }
  const suppliedUrl = data.get("sourceUrl");
  const url = typeof suppliedUrl === "string" ? parseJobUrl(suppliedUrl) : null;
  const canonical = url && (identifyJobSource(url)?.canonicalUrl ?? url.href);
  const preparationId = canonical ? jobUrlPreparationId(accountId, canonical) : id;
  const listing = canonical ? {
    sourceId: "manual-url", listingId: canonical, url: canonical, company: "", location: "", importedByUrl: true,
  } : undefined;
  let hasCv = false;
  try {
    await createPreparation(accountId, preparationId, title, description, listing);
    hasCv = Boolean(listing && await readCv(accountId, preparationId));
  } catch {
    return "The job could not be saved. Try again.";
  }
  redirect(`/preparations/${preparationId}/${hasCv ? "analysis" : "setup"}`);
}
