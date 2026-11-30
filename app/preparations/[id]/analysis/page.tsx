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
  const practiceHref = `/preparations/${id}/offer`;
  const location = [listing?.company, listing?.location || report?.analysis?.location].filter(Boolean).join(" · ");
  const jobDescription = (
    <details className="card">
      <summary>{listing?.imported_by_url ? "View imported job description" : "View job description"}</summary>
      <p className="saved-description list-row-meta">{job.description}</p>
      <Link href={`/preparations/${id}/setup`}>Review or correct the job details</Link>
    </details>
  );

  return (
    <main className="shell form-page preparation-page" id="main-content">
      <header className="preparation-title">
        <h1>CV match</h1>
        <h2 className="preparation-subtitle">{job.title}</h2>
        {(location || cv) && <p className="comparison-context">{[location, cv && `CV: ${cv.filename}`].filter(Boolean).join(" · ")}</p>}
      </header>
      <JourneyBar currentStep={stage.step} activeStep={3} preparationId={id} />
      
      {cv ? (
        <>
          {listing?.imported_by_url && !report && (
            <AutomaticComparison key={`automatic:${id}:${job.version}:${cv.version}`}
              analyze={analyzeImportedJob.bind(null, id, cv.version, job.version)}
              startAutomatically={!stale} stale={stale} />
          )}
          <CompareForm key={`comparison:${id}:${job.version}:${cv.version}:${Boolean(report)}`} evidence={cv.evidence}
            report={report} save={saveComparison.bind(null, id, cv.version, job.version)}
            automatic={Boolean(listing?.imported_by_url)} practiceHref={practiceHref}
            tailorHref={listing ? `/preparations/${id}/tailored-cv` : undefined}
            posting={<>
              {jobDescription}
              {listing && <KeywordCoverage id={id} jobVersion={job.version} cvVersion={cv.version}
                description={job.description} evidence={cv.evidence} confirmationList={view.confirmations} />}
            </>}
            suggest={comparisonConfig() ? suggestComparison.bind(null, id, cv.version, job.version) : undefined}
            suggestions={suggestRequirements(job.description)} />
        </>
      ) : <section className="card comparison-editor" aria-labelledby="match-no-cv">
        <h2 className="card-title" id="match-no-cv">Add your CV to see your match</h2>
        <p>Upload a CV to see which job requirements it supports and where you could strengthen the evidence.</p>
        <Link className="button" href={`/preparations/${id}/setup#cv-details-heading`}>Upload your CV</Link>
      </section>}

      <PreparationActions previous={{ href: `/preparations/${id}/setup`, label: "Back to job and CV" }}
        next={report ? { href: practiceHref, label: "View practice plan" } : undefined} />
    </main>
  );
}
