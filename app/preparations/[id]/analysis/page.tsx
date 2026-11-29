import Link from "next/link";
import { notFound } from "next/navigation";
import { readCv } from "../../../../lib/cv";
import { comparisonConfig } from "../../../../lib/ai-comparison";
import type { Requirement } from "../../../../lib/cv-fit";
import type { JobAnalysis } from "../../../../lib/job-analysis";
import { one } from "../../../../lib/db";
import { readListingSnapshot, readTargetJob } from "../../../../lib/preparations";
import { requireAccount } from "../../../../lib/session";
import { getStage } from "../../../../lib/journey";
import { JourneyBar } from "../../../../components/JourneyBar";
import { CompareForm } from "./compare-form";
import { analyzeImportedJob, saveComparison, suggestComparison } from "./actions";
import { AutomaticComparison } from "./automatic-comparison";
import { KeywordCoverage } from "./keyword-coverage";
import { suggestRequirements } from "../../../../lib/requirement-suggestions";

export default async function Analysis({ params }: { params: Promise<{ id: string }> }) {
  const account = await requireAccount();
  const { id } = await params;
  const job = await readTargetJob(account, id);
  if (!job) notFound();
  const cv = await readCv(account, id);
  const listing = await readListingSnapshot(account, id);
  const stage = await getStage(account, id);

  const stored =
    cv &&
    (await one<{ items_json: string; score: number; analysis_json: string | null }>(
      `
    SELECT c.items_json, c.score, c.analysis_json FROM cv_comparisons c
    JOIN preparations p ON p.id = c.preparation_id
    WHERE p.account_id = $1 AND p.id = $2 AND c.cv_version = $3 AND c.job_version = $4
    `,
      [account, id, cv.version, job.version],
    ));
  const report = stored && { items: JSON.parse(stored.items_json) as Requirement[], score: stored.score,
    analysis: stored.analysis_json ? JSON.parse(stored.analysis_json) as JobAnalysis : undefined };
  const stale = Boolean(cv && listing?.imported_by_url && !report && await one(`
    SELECT 1 FROM cv_comparisons c JOIN preparations p ON p.id = c.preparation_id
    WHERE p.account_id = $1 AND p.id = $2 LIMIT 1
  `, [account, id]));

  return (
    <main className="shell form-page" id="main-content">
      <Link href={`/preparations/${id}/setup`}>Back to preparation</Link>

      <JourneyBar currentStep={stage.step} preparationId={id} />

      <h1>CV match</h1>
      <h2>{job.title}</h2>
      {listing?.imported_by_url && [listing.company, listing.location || report?.analysis?.location].filter(Boolean).length > 0 && (
        <p>{[listing.company, listing.location || report?.analysis?.location].filter(Boolean).join(" · ")}</p>
      )}
      {listing?.imported_by_url ? (
        <details className="card">
          <summary>View imported job description</summary>
          <p className="saved-description list-row-meta">{job.description}</p>
          <Link href={`/preparations/${id}/setup`}>Review or correct the job details</Link>
        </details>
      ) : <p className="saved-description" style={{ color: "var(--muted)", marginBlock: "0.5rem 1rem" }}>{job.description}</p>}
      
      {cv ? (
        <>
          <p style={{ fontSize: "0.95rem", color: "var(--muted)" }}>Comparing CV ({cv.filename}) with job requirements.</p>

          {listing?.imported_by_url && !report && (
            <AutomaticComparison key={`automatic:${id}:${job.version}:${cv.version}`}
              analyze={analyzeImportedJob.bind(null, id, cv.version, job.version)}
              startAutomatically={!stale} stale={stale} />
          )}
          
          {report && (
            <p><Link href={`/preparations/${id}/offer`} className="button button-secondary">View practice available</Link></p>
          )}

          {listing && <KeywordCoverage account={account} id={id} jobVersion={job.version} cvVersion={cv.version}
            description={job.description} evidence={cv.evidence} />}
          {listing && <p><Link href={`/preparations/${id}/tailored-cv`}>Tailor CV for this listing</Link></p>}

          <CompareForm key={`comparison:${id}:${job.version}:${cv.version}:${Boolean(report)}`} evidence={cv.evidence}
            report={report} save={saveComparison.bind(null, id, cv.version, job.version)}
            compact={listing?.imported_by_url}
            suggest={comparisonConfig() ? suggestComparison.bind(null, id, cv.version, job.version) : undefined}
            suggestions={suggestRequirements(job.description)} />
        </>
      ) : <p>Upload a CV in preparation setup to compare it with this job.</p>}

      <div className="page-navigation-actions">
        {stage.backAction ? (
          <Link href={stage.backAction.href} className="text-button">
            ← {stage.backAction.label}
          </Link>
        ) : <div />}
        {report && (
          <Link href={stage.nextAction.href} className="button">
            {stage.nextAction.label} →
          </Link>
        )}
      </div>
    </main>
  );
}
