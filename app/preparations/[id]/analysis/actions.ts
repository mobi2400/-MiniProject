"use server";

import { notFound } from "next/navigation";
import { ComparisonRateLimitError, ComparisonRequestSizeError, comparisonConfig, requestComparison, requestImportedComparison } from "../../../../lib/ai-comparison";
import { readCv } from "../../../../lib/cv";
import { calculateCvFit, validateRequirements } from "../../../../lib/cv-fit";
import { one, run } from "../../../../lib/db";
import type { JobAnalysis } from "../../../../lib/job-analysis";
import { readListingSnapshot, readTargetJob } from "../../../../lib/preparations";
import { requireAccount } from "../../../../lib/session";

function comparisonErrorMessage(error: unknown) {
  if (error instanceof ComparisonRateLimitError) {
    const seconds = error.retryAfterSeconds;
    if (!seconds) return "Groq’s rate limit has been reached. Try again later or compare the CV manually.";
    const wait = seconds < 60 ? `${seconds} sec` : `${Math.ceil(seconds / 60)} min`;
    return `Groq’s rate limit has been reached. Try again in about ${wait} or compare the CV manually.`;
  }
  if (error instanceof ComparisonRequestSizeError) {
    return "Groq rejected this comparison as too large. Try a shorter CV or compare it manually.";
  }
  return "AI comparison could not be generated. Try again or compare the CV manually.";
}

export async function suggestComparison(id: string, cvVersion: number, jobVersion: number) {
  const account = await requireAccount();
  const job = await readTargetJob(account, id);
  if (!job) notFound();
  const cv = await readCv(account, id);
  const stale = { error: "The CV or job changed. Reload the page to compare the latest versions." };
  if (cv?.version !== cvVersion || job.version !== jobVersion) return stale;
  const config = comparisonConfig();
  if (!config) return { error: "AI comparison is unavailable. You can still compare the CV manually." };
  try {
    const items = await requestComparison(config, job.description, cv.evidence);
    const latestCv = await readCv(account, id);
    const latestJob = await readTargetJob(account, id);
    if (latestCv?.version !== cvVersion || latestJob?.version !== jobVersion) return stale;
    return { items };
  } catch (error) {
    return { error: comparisonErrorMessage(error) };
  }
}

export async function saveComparison(
  id: string,
  cvVersion: number,
  jobVersion: number,
  input: unknown,
) {
  return persistComparison(id, cvVersion, jobVersion, input, true);
}

export async function analyzeImportedJob(id: string, cvVersion: number, jobVersion: number): Promise<{ error?: string }> {
  const account = await requireAccount();
  if (!(await readListingSnapshot(account, id))?.imported_by_url) notFound();
  const [cv, job] = await Promise.all([readCv(account, id), readTargetJob(account, id)]);
  if (cv?.version !== cvVersion || job?.version !== jobVersion) {
    return { error: "The CV or job changed. Reload to compare the latest versions." };
  }
  const existing = await one(`
    SELECT 1 FROM cv_comparisons c JOIN preparations p ON p.id = c.preparation_id
    WHERE p.id = $1 AND p.account_id = $2 AND c.cv_version = $3 AND c.job_version = $4
  `, [id, account, cvVersion, jobVersion]);
  if (existing) return {};
  const config = comparisonConfig();
  if (!config) return { error: "AI comparison is unavailable. You can still compare the CV manually." };
  try {
    const { items, analysis } = await requestImportedComparison(config, job.description, cv.evidence);
    const result = await persistComparison(id, cvVersion, jobVersion, items, false, analysis);
    return "error" in result ? { error: result.error } : {};
  } catch (error) {
    return { error: comparisonErrorMessage(error) };
  }
}

async function persistComparison(
  id: string,
  cvVersion: number,
  jobVersion: number,
  input: unknown,
  overwrite: boolean,
  analysis?: JobAnalysis,
) {
  const account = await requireAccount();
  const job = await readTargetJob(account, id);
  if (!job) notFound();
  const cv = await readCv(account, id);
  const stale = { error: "The CV or job changed. Reload the page to compare the latest versions." };
  if (cv?.version !== cvVersion || job.version !== jobVersion) return stale;
  const items = validateRequirements(input, cv.evidence.map(({ line }) => line));
  if (!items) return { error: "Review the requirement text and selected evidence." };
  const score = calculateCvFit(items.map(({ required, evidence, partial }) => ({
    required,
    match: evidence ? partial ? "partial" : "demonstrated" : "missing",
  })));
  const update = "DO UPDATE SET items_json = excluded.items_json, score = excluded.score, analysis_json = excluded.analysis_json";
  const write = (conflict: string) => run(
    `
    INSERT INTO cv_comparisons (preparation_id, cv_version, job_version, items_json, score, analysis_json)
    SELECT p.id, $1, $2, $3, $4, $7 FROM preparations p
    WHERE p.id = $5 AND p.account_id = $6
      AND $1 = (SELECT MAX(version) FROM cv_versions WHERE preparation_id = p.id)
      AND $2 = (SELECT MAX(version) FROM target_job_versions WHERE preparation_id = p.id)
    ON CONFLICT (preparation_id, cv_version, job_version)
    ${conflict}
    `,
    [cvVersion, jobVersion, JSON.stringify(items), score, id, account, analysis ? JSON.stringify(analysis) : null],
  );
  let saved;
  if (overwrite) {
    try {
      saved = await write(`${update},
        practiced_requirement_ids = CASE WHEN cv_comparisons.items_json::jsonb = excluded.items_json::jsonb
          THEN cv_comparisons.practiced_requirement_ids ELSE '{}' END`);
    } catch (error) {
      // The older schema has no practice marks to invalidate.
      if (!(error instanceof Error) || !("code" in error) || error.code !== "42703" ||
        !error.message.includes("practiced_requirement_ids")) throw error;
      saved = await write(update);
    }
  } else {
    saved = await write("DO NOTHING");
  }
  if (!saved) {
    if (!overwrite && (await readCv(account, id))?.version === cvVersion &&
      (await readTargetJob(account, id))?.version === jobVersion) return {};
    return stale;
  }
  return { report: { items, score } };
}
