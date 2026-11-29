"use server";

import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { one } from "../../../lib/db";
import { importGreenhouseJob } from "../../../lib/job-listing";
import { greenhouseJobUrl, parseJobUrl } from "../../../lib/job-url";
import { createPreparation, readTargetJob } from "../../../lib/preparations";
import { requireAccount } from "../../../lib/session";

export async function submitJobUrl(_: { error: string; url: string }, data: FormData) {
  const accountId = await requireAccount();
  const profile = await one("SELECT 1 FROM profiles WHERE account_id = $1", [accountId]);
  if (!profile) redirect("/profile");
  const input = data.get("url");
  const url = typeof input === "string" ? parseJobUrl(input) : null;
  if (!url) return { error: "Enter a valid public HTTPS job posting link.", url: typeof input === "string" ? input.slice(0, 2048) : "" };
  const source = greenhouseJobUrl(url);
  if (!source) return { error: "Use a link to an individual Greenhouse job, or paste the description below.", url: url.href };

  const id = createHash("sha256").update(JSON.stringify([accountId, "job-url", source.canonicalUrl])).digest("hex");
  try {
    if (!(await readTargetJob(accountId, id))) {
      const posting = await importGreenhouseJob(url);
      if (!posting) return { error: "The full posting could not be read. Paste its description below.", url: url.href };
      await createPreparation(accountId, id, posting.title, posting.description, posting);
    }
  } catch {
    return { error: "The posting could not be imported. Try again or paste the description below.", url: url.href };
  }
  redirect(`/preparations/${id}/setup`);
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
