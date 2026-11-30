import Link from "next/link";
import { notFound } from "next/navigation";
import { readCv } from "../../../../lib/cv";
import type { Requirement } from "../../../../lib/cv-fit";
import { readTargetJob } from "../../../../lib/preparations";
import { requireAccount } from "../../../../lib/session";
import { hasReadiness, practiceComparisonRevision, practiceProgress, readDiagnostic, readPracticeComparison, readReassessments } from "../../../../lib/training";
import { hasCoverage, qualifyingAttempts, readinessThreshold } from "../../../../lib/training-bank";
import { startDiagnostic } from "../diagnostic/actions";
import { resolveJourneyStage } from "../../../../lib/journey";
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
  const [job, cv, query] = await Promise.all([readTargetJob(account, id), readCv(account, id), searchParams]);
  if (!job) notFound();
  const [comparison, diagnostic, attempts] = await Promise.all([
    cv && readPracticeComparison(account, id, cv.version, job.version),
    readDiagnostic(account, id, job.version),
    readReassessments(account, id, job.version),
  ]);
  const required = comparison ? (JSON.parse(comparison.items_json) as Requirement[]).filter((item) => item.required) : [];
  const practiced = comparison?.practiced_requirement_ids ?? [];
  const revision = comparison ? practiceComparisonRevision(comparison.items_json) : "";
  const { hasChecks, remaining, ready } = practiceProgress(required, practiced, attempts);
  const hasSelfGuided = required.some(({ title }) => !hasCoverage(title));
  const checksPassed = hasReadiness(attempts);
  const stage = resolveJourneyStage(id, { hasJob: true, hasCv: Boolean(cv), required: comparison ? required : null,
    diagnosticSubmitted: Boolean(diagnostic?.submittedAt), attempts, practiced });
  const base = `/preparations/${id}`;
  const browseResources = { href: `${base}/analysis#preparation-plan-heading`, label: "Review preparation resources" };
  const next = ready ? { href: `${base}/revised-cv`, label: "Review revised CV" }
    : hasChecks && diagnostic?.submittedAt && !checksPassed ? { href: `${base}/reassessment`, label: "Continue skill checks" }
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
              <p>Review or practice the requirements that have no built-in check, then mark each one as practiced. Your revised CV uses evidence from your résumé.</p>
              <p className="list-row-meta" role="status">{remaining === 0 ? "Self-guided practice complete." : `${remaining} self-guided ${remaining === 1 ? "requirement" : "requirements"} left.`}</p>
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
                    ) : cv && (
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
                {diagnostic ? (
                  <Link className="button" href={`/preparations/${id}/diagnostic`}>
                    {diagnostic.submittedAt ? "View skill check feedback" : copy.resumeDiagnostic}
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
