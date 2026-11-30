import Link from "next/link";
import { notFound } from "next/navigation";
import { getPreparationView } from "../../../../lib/preparation-view";
import { requireAccount } from "../../../../lib/session";
import { hasReadiness, practiceComparisonRevision, practiceProgress } from "../../../../lib/training";
import { hasCoverage, qualifyingAttempts, readinessThreshold } from "../../../../lib/training-bank";
import { startDiagnostic } from "../diagnostic/actions";
import { JourneyBar, PreparationActions } from "../../../../components/JourneyBar";
import { copy } from "../../../../lib/copy";
import { skillLabel } from "../../../../lib/skill-label";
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
        <h1>{copy.roleCoverage}</h1>
        <p className="list-row-meta">{job.title}</p>
      </header>
      <JourneyBar currentStep={stage.step} activeStep={4} preparationId={id} />
      {query.practice === "changed" && <p role="alert">Your comparison changed. Review the current requirements before marking practice.</p>}

      {required.length ? (
        <>
          <section className="card" aria-labelledby="skills-heading">
            <h2 id="skills-heading" className="card-title">Skills this job asks for</h2>
            {hasSelfGuided && <>
              {practiceAvailable ? <>
                <p>Review or practice the requirements that have no built-in check, then mark each one as practiced. Your revised CV uses evidence from your résumé.</p>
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
                      <strong>{skillLabel(item.title)}</strong>
                      <div className="list-row-meta">{item.title}</div>
                    </div>
                    {covered ? (
                      <span className="badge badge-ok">Practice available</span>
                    ) : cv && practiceAvailable && (
                      <form className="cluster practice-row-actions" action={recordPractice.bind(null, id, cv.version, job.version, revision, item.id, !marked)}>
                        {marked && <span className="badge badge-ok">Self-reported practice</span>}
                        <PracticeButton practiced={marked} title={item.title} />
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
            {hasSelfGuided && next !== browseResources && <Link href={browseResources.href}>{browseResources.label}</Link>}
          </section>

          {hasChecks && !checksPassed && (
            <section className="card" aria-labelledby="terms-heading">
              <h2 id="terms-heading" className="card-title">{copy.practiceHowItWorks}</h2>
              <p>The pilot plan includes a starting skill check, guided practice, and skill checks for the skills above.</p>
              <p>
                Score at least {readinessThreshold}% on {qualifyingAttempts} consecutive checks to complete the built-in practice.
              </p>
              <p><strong>{copy.practiceFreeDuringPilot}</strong></p>
              <div className="cluster">
                {diagnosticExists ? (
                  <Link className="button" href={`/preparations/${id}/diagnostic`}>
                    {diagnosticSubmitted ? "View skill check feedback" : copy.resumeDiagnostic}
                  </Link>
                ) : (
                  <form className="fields" action={startDiagnostic.bind(null, id)}>
                    <button className="button">{copy.startDiagnostic}</button>
                  </form>
                )}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="empty-state">
          <p>{stage.step >= 4 ? "This comparison has no required skills to check. You can still review your CV gaps and preparation resources." : copy.compareFirstPrompt}</p>
          {stage.step < 4 && <Link className="button" href={`${base}/analysis`}>Compare my CV</Link>}
        </div>
      )}

      <PreparationActions previous={{ href: `${base}/analysis`, label: "Back to CV match" }} next={next} />
    </main>
  );
}
