import Link from "next/link";
import { notFound } from "next/navigation";
import { comparisonConfig } from "../../../../lib/ai-comparison";
import { getPreparationView } from "../../../../lib/preparation-view";
import { requireAccount } from "../../../../lib/session";
import { JourneyBar, PreparationActions } from "../../../../components/JourneyBar";
import { CompareForm } from "./compare-form";
import { analyzeImportedJob, saveComparison, suggestComparison } from "./actions";
import { AutomaticComparison } from "./automatic-comparison";
import { KeywordCoverage } from "./keyword-coverage";
import { suggestRequirements } from "../../../../lib/requirement-suggestions";

export default async function Analysis({ params }: { params: Promise<{ id: string }> }) {
  const account = await requireAccount();
  const { id } = await params;
  const view = await getPreparationView(account, id);
  if (!view) notFound();
  const { job, cv, listing, stage, stale, comparison } = view;
  const report = comparison ? { items: comparison.items, score: comparison.score, analysis: comparison.analysis } : undefined;

  return (
    <main className="shell form-page preparation-page" id="main-content">
      <header className="preparation-title"><h1>CV match</h1><h2 className="preparation-subtitle">{job.title}</h2></header>
      <JourneyBar currentStep={stage.step} activeStep={3} preparationId={id} />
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
          

          {listing && <KeywordCoverage id={id} jobVersion={job.version} cvVersion={cv.version}
            description={job.description} evidence={cv.evidence} confirmationList={view.confirmations} />}
          {listing && <p><Link href={`/preparations/${id}/tailored-cv`}>Tailor CV for this listing</Link></p>}

          <CompareForm key={`comparison:${id}:${job.version}:${cv.version}:${Boolean(report)}`} evidence={cv.evidence}
            report={report} save={saveComparison.bind(null, id, cv.version, job.version)}
            compact={Boolean(listing?.imported_by_url || report)}
            suggest={comparisonConfig() ? suggestComparison.bind(null, id, cv.version, job.version) : undefined}
            suggestions={suggestRequirements(job.description)} />
        </>
      ) : <p>Upload a CV in preparation setup to compare it with this job.</p>}

      <PreparationActions previous={{ href: `/preparations/${id}/setup`, label: "Back to job and CV" }}
        next={report ? { href: `/preparations/${id}/offer`, label: "View practice plan" } : undefined} />
    </main>
  );
}
