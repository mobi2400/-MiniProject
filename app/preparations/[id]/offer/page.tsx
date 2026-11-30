import Link from "next/link";
import { notFound } from "next/navigation";
import { getPreparationView } from "../../../../lib/preparation-view";
import { requireAccount } from "../../../../lib/session";
import { hasReadiness, practiceComparisonRevision, practiceProgress } from "../../../../lib/training";
import { hasCoverage, qualifyingAttempts, readinessThreshold } from "../../../../lib/training-bank";
import { startDiagnostic } from "../diagnostic/actions";
import { JourneyBar, PreparationActions } from "../../../../components/JourneyBar";
import { copy } from "../../../../lib/copy";
import { recordPractice } from "./actions";
import { PracticeButton } from "./practice-button";

export default async function Offer({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ practice?: string }>;
}) {
  const account = await requireAccount();
  const { id } = await params;
  const [view, query] = await Promise.all([getPreparationView(account, id), searchParams]);
  if (!view) notFound();
  const { job, cv, comparison, stage, attempts, diagnosticExists, diagnosticSubmitted } = view;
  const required = view.required ?? [];
  const practiced = comparison?.practiced ?? [];
  const practiceAvailable = Boolean(comparison?.practiceAvailable);
  const revision = comparison ? practiceComparisonRevision(comparison.itemsJson) : "";
  const { hasChecks, remaining, ready } = practiceProgress(required, practiced, attempts);
  const hasSelfGuided = required.some(({ title }) => !hasCoverage(title));
  const checksPassed = hasReadiness(attempts);
  const base = `/preparations/${id}`;
  const browseResources = { href: `${base}/analysis#preparation-plan-heading`, label: "Review preparation resources" };
  const next = ready ? { href: `${base}/revised-cv`, label: "Review revised CV" }
    : hasChecks && diagnosticSubmitted && !checksPassed ? { href: `${base}/reassessment`, label: "Continue skill checks" }
      : hasSelfGuided || (comparison && required.length === 0) ? browseResources : undefined;

  return (
    <main className="shell form-page preparation-page" id="main-content">
      <header className="preparation-title">
        <h1>Skill practice</h1>
        <p className="list-row-meta">{job.title}</p>
      </header>
      <JourneyBar currentStep={stage.step} activeStep={4} preparationId={id} />
      {query.practice === "changed" && <p role="alert">Your comparison changed. Review the current requirements before marking practice.</p>}

      {required.length ? (
        <>
          {ready && <section className="card comparison-editor" aria-labelledby="practice-complete-heading">
            <h2 className="card-title" id="practice-complete-heading">Ready to review your revised CV</h2>
            <p>You’ve completed the required practice for this comparison. Choose which existing CV lines to highlight.</p>
            <Link className="button" href={`${base}/revised-cv`}>Open revised CV</Link>
          </section>}
          {hasChecks && !checksPassed && (
            <section className="card comparison-editor" aria-labelledby="terms-heading">
              <h2 id="terms-heading" className="card-title">Built-in skill checks</h2>
              <p>Start with a short check. Then practice and score at least {readinessThreshold}% on {qualifyingAttempts} consecutive checks.</p>
              <p className="list-row-meta">{copy.practiceFreeDuringPilot}</p>
              <div className="cluster">
                {diagnosticExists ? (
                  <Link className="button" href={`${base}/${diagnosticSubmitted ? "reassessment" : "diagnostic"}`}>
                    {diagnosticSubmitted ? "Practice and take another check" : copy.resumeDiagnostic}
                  </Link>
                ) : (
                  <form className="fields" action={startDiagnostic.bind(null, id)}>
                    <button className="button">{copy.startDiagnostic}</button>
                  </form>
                )}
                {diagnosticSubmitted && <Link href={`${base}/diagnostic`}>View skill check feedback</Link>}
              </div>
            </section>
          )}
          <section className="card" aria-labelledby="skills-heading">
            <h2 id="skills-heading" className="card-title">Required skills and qualifications</h2>
            {hasSelfGuided && <>
              {practiceAvailable ? <>
                <p>For a requirement without a built-in check, use the preparation resources and mark it as practiced when you finish.</p>
                <p className="list-row-meta" role="status">{remaining === 0 ? "Self-guided practice complete." : `${remaining} self-guided ${remaining === 1 ? "requirement" : "requirements"} left.`}</p>
              </> : <p role="status">Saving self-guided practice is temporarily unavailable. You can still review your preparation resources.</p>}
            </>}
            <ul className="list">
              {required.map((item) => {
                const covered = hasCoverage(item.title);
                const marked = practiced.includes(item.id);
                return (
                  <li key={item.id} className="list-row">
                    <div className="list-row-main">
                      <strong>{item.title}</strong>
                    </div>
                    {covered ? (
                      <span className="badge badge-ok">Built-in check</span>
                    ) : cv && practiceAvailable && (
                      <form className="cluster practice-row-actions" action={recordPractice.bind(null, id, cv.version, job.version, revision, item.id, !marked)}>
                        {marked && <span className="badge badge-ok">Self-reported practice</span>}
                        <PracticeButton practiced={marked} title={item.title} />
                      </form>
                    )}
                    {!covered && !practiceAvailable && <span className="badge">Self-guided</span>}
                  </li>
                );
              })}
            </ul>
            {hasSelfGuided && next !== browseResources && <Link href={browseResources.href}>{browseResources.label}</Link>}
          </section>

        </>
      ) : (
        <section className="card comparison-editor">
          <h2 className="card-title">{stage.step >= 4 ? "No required skills to check" : "Compare your CV to get a practice plan"}</h2>
          <p>{stage.step >= 4 ? "This comparison has no required skills to check. You can still review your CV gaps and preparation resources." : copy.compareFirstPrompt}</p>
          {stage.step < 4 && <Link className="button" href={`${base}/analysis`}>Compare my CV</Link>}
        </section>
      )}

      <PreparationActions previous={{ href: `${base}/analysis`, label: "Back to CV match" }} next={next} />
    </main>
  );
}
