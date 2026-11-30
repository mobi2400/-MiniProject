import { cache } from "react";
import type { readCv } from "./cv";
import type { Requirement } from "./cv-fit";
import { one } from "./db";
import type { JobAnalysis } from "./job-analysis";
import { resolveJourneyStage } from "./journey";
import type { Confirmation } from "./keyword-confirmations";
import type { readListingSnapshot, readTargetJob } from "./preparations";

type PreparationRow = {
  job: NonNullable<Awaited<ReturnType<typeof readTargetJob>>>;
  cv: NonNullable<Awaited<ReturnType<typeof readCv>>> | null;
  listing: NonNullable<Awaited<ReturnType<typeof readListingSnapshot>>> | null;
  comparison: {
    items_json: string;
    analysis_json: string | null;
    practiced_requirement_ids: number[] | null;
    score: number;
  } | null;
  stale: boolean;
  diagnostic_exists: boolean;
  diagnostic_submitted: boolean;
  attempts: { score: number | null }[];
  confirmations: Confirmation[];
};

export async function readPreparationView(account: string, id: string) {
  // Read the optional practice column by key during migration rollouts.
  const row = await one<PreparationRow>(`
    SELECT row_to_json(job) AS job, row_to_json(cv) AS cv, row_to_json(listing) AS listing,
      row_to_json(comparison) AS comparison,
      d.preparation_id IS NOT NULL AS diagnostic_exists,
      COALESCE(d.submitted_at <> 0, false) AS diagnostic_submitted,
      COALESCE(a.attempts, '[]'::json) AS attempts,
      COALESCE(k.confirmations, '[]'::json) AS confirmations,
      CASE WHEN cv.version IS NOT NULL AND listing.imported_by_url AND comparison.items_json IS NULL
        THEN EXISTS (SELECT 1 FROM cv_comparisons WHERE preparation_id = p.id)
        ELSE false
      END AS stale
    FROM preparations p
    JOIN LATERAL (
      SELECT title, description, version FROM target_job_versions
      WHERE preparation_id = p.id ORDER BY version DESC LIMIT 1
    ) job ON true
    LEFT JOIN LATERAL (
      SELECT filename, version, evidence_json::json AS evidence, COALESCE(NULLIF(format, ''), 'txt') AS format
      FROM cv_versions WHERE preparation_id = p.id ORDER BY version DESC LIMIT 1
    ) cv ON true
    LEFT JOIN LATERAL (
      SELECT c.items_json, c.analysis_json, c.score, to_jsonb(c)->'practiced_requirement_ids' AS practiced_requirement_ids
      FROM cv_comparisons c
      WHERE c.preparation_id = p.id AND c.cv_version = cv.version AND c.job_version = job.version
    ) comparison ON true
    LEFT JOIN LATERAL (
      SELECT s.url, s.company, s.location, s.source_id, s.listing_id, s.imported_by_url, c.status
      FROM listing_snapshots s LEFT JOIN listing_checks c ON c.preparation_id = s.preparation_id
      WHERE s.preparation_id = p.id
    ) listing ON true
    LEFT JOIN diagnostic_attempts d ON d.preparation_id = p.id AND d.job_version = job.version
    LEFT JOIN LATERAL (
      SELECT json_agg(json_build_object('score', score) ORDER BY sequence) AS attempts
      FROM reassessments WHERE preparation_id = p.id AND job_version = job.version
    ) a ON true
    LEFT JOIN LATERAL (
      SELECT json_agg(json_build_object('term', term, 'status', status, 'detail', detail)) AS confirmations
      FROM keyword_confirmations
      WHERE listing.url IS NOT NULL AND cv.version IS NOT NULL AND preparation_id = p.id AND job_version = job.version
    ) k ON true
    WHERE p.id = $1 AND p.account_id = $2
  `, [id, account]);
  if (!row) return undefined;

  const comparison = row.comparison && {
    itemsJson: row.comparison.items_json,
    items: JSON.parse(row.comparison.items_json) as Requirement[],
    score: row.comparison.score,
    analysis: row.comparison.analysis_json ? JSON.parse(row.comparison.analysis_json) as JobAnalysis : undefined,
    practiced: row.comparison.practiced_requirement_ids ?? [],
    practiceAvailable: row.comparison.practiced_requirement_ids !== null,
  };
  const required = comparison?.items.filter((item) => item.required) ?? null;
  const stage = resolveJourneyStage(id, {
    hasJob: true,
    hasCv: Boolean(row.cv),
    required,
    practiced: comparison?.practiced ?? [],
    diagnosticSubmitted: row.diagnostic_submitted,
    attempts: row.attempts,
  });
  return {
    job: row.job, cv: row.cv, listing: row.listing, comparison, required, stage, stale: row.stale,
    diagnosticExists: row.diagnostic_exists, diagnosticSubmitted: row.diagnostic_submitted, attempts: row.attempts,
    confirmations: row.confirmations,
  };
}

// The layout and page share one owner-scoped snapshot per server render.
export const getPreparationView = cache(readPreparationView);
