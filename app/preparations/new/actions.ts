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

export async function submitJobUrl(_: { error: string; url: string }, data: FormData) {
  const accountId = await requireAccount();
  const profile = await one("SELECT 1 FROM profiles WHERE account_id = $1", [accountId]);
  if (!profile) redirect("/profile");
  const input = data.get("url");
  const url = typeof input === "string" ? parseJobUrl(input) : null;
  if (!url) return { error: "Enter a valid public HTTPS job posting link.", url: typeof input === "string" ? input.slice(0, 2048) : "" };
  const source = identifyJobSource(url);
  if (!source) return { error: "Use a supported individual job link, or paste the description below.", url: url.href };

  const id = createHash("sha256").update(JSON.stringify([accountId, "job-url", source.canonicalUrl])).digest("hex");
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
  try {
    await createPreparation(accountId, id, title, description);
  } catch {
    return "The job could not be saved. Try again.";
  }
  redirect(`/preparations/${id}/setup`);
}
