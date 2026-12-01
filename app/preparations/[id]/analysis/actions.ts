"use server";

import { notFound } from "next/navigation";
import { ComparisonRateLimitError, ComparisonRequestSizeError, comparisonConfig, requestComparison, requestImportedComparison } from "../../../../lib/ai-comparison";
import { readCv } from "../../../../lib/cv";
import { calculateCvFit, validateRequirements } from "../../../../lib/cv-fit";
import { one, run } from "../../../../lib/db";
import type { JobAnalysis } from "../../../../lib/job-analysis";
import { compareCvLocally } from "../../../../lib/local-comparison";
import { readListingSnapshot, readTargetJob } from "../../../../lib/preparations";
import { requireAccount } from "../../../../lib/session";

function comparisonFailure(error: unknown) {
  if (error instanceof ComparisonRequestSizeError) {
    return { error: "Groq rejected this comparison as too large. Try a shorter CV or compare it manually." };
  }
  return { error: "AI comparison could not be generated. Try again or compare the CV manually." };
}

export async function suggestComparison(id: string, cvVersion: number, jobVersion: number, useLocal = false) {
  const account = await requireAccount();
  const job = await readTargetJob(account, id);
  if (!job) notFound();
  const cv = await readCv(account, id);
  const stale = { error: "The CV or job changed. Reload the page to compare the latest versions." };
  if (cv?.version !== cvVersion || job.version !== jobVersion) return stale;
  const config = comparisonConfig();
  let items;
  let retryAfterSeconds: number | undefined;
  try {
    if (config && useLocal !== true) items = await requestComparison(config, job.description, cv.evidence);
  } catch (error) {
    if (!(error instanceof ComparisonRateLimitError)) return comparisonFailure(error);
    retryAfterSeconds = error.retryAfterSeconds ?? 30;
  }
  const localDraft = !items;
  items ??= compareCvLocally(job.description, cv.evidence)?.items;
  if (!items) return { error: "We couldn’t identify explicit requirements. Add the job requirements manually.", retryAfterSeconds };
  const [latestCv, latestJob] = await Promise.all([readCv(account, id), readTargetJob(account, id)]);
  if (latestCv?.version !== cvVersion || latestJob?.version !== jobVersion) return stale;
  return { items, retryAfterSeconds, localDraft };
}

export async function saveComparison(
  id: string,
  cvVersion: number,
  jobVersion: number,
  input: unknown,
) {
  return persistComparison(id, cvVersion, jobVersion, input, true);
}

export async function analyzeImportedJob(id: string, cvVersion: number, jobVersion: number, useLocal = false): Promise<{ error?: string; retryAfterSeconds?: number }> {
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
  let report;
  let retryAfterSeconds: number | undefined;
  try {
    if (config && useLocal !== true) report = await requestImportedComparison(config, job.description, cv.evidence);
  } catch (error) {
    if (!(error instanceof ComparisonRateLimitError)) return comparisonFailure(error);
    retryAfterSeconds = error.retryAfterSeconds ?? 30;
  }
  report ??= compareCvLocally(job.description, cv.evidence);
  if (!report) return { error: "We couldn’t identify explicit requirements to score. Choose the job requirements in the manual comparison.", retryAfterSeconds };
  const result = await persistComparison(id, cvVersion, jobVersion, report.items, false, report.analysis);
  return { retryAfterSeconds, ...("error" in result ? { error: result.error } : {}) };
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
