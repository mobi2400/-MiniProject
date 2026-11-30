import Link from "next/link";
import { notFound } from "next/navigation";
import { readTargetJob } from "../../../../lib/preparations";
import { requireAccount } from "../../../../lib/session";
import { readDiagnostic, readTrainingRequirements } from "../../../../lib/training";
import { hasCoverage, qualifyingAttempts, readinessThreshold } from "../../../../lib/training-bank";
import { startDiagnostic } from "../diagnostic/actions";
import { getStage } from "../../../../lib/journey";
import { JourneyBar, PreparationActions } from "../../../../components/JourneyBar";
import { copy } from "../../../../lib/copy";
import { skillLabel } from "../../../../lib/skill-label";

export default async function Offer({ params }: { params: Promise<{ id: string }> }) {
  const account = await requireAccount();
  const { id } = await params;
  const job = await readTargetJob(account, id);
  if (!job) notFound();
  const [required, diagnostic, stage] = await Promise.all([
    readTrainingRequirements(account, id, job.version),
    readDiagnostic(account, id, job.version),
    getStage(account, id),
  ]);
  const unsupported = required.some(({ title }) => !hasCoverage(title));
  const base = `/preparations/${id}`;
  const browseResources = { href: `${base}/analysis#preparation-plan-heading`, label: "Review preparation resources" };
  const next = unsupported || (stage.step >= 4 && required.length === 0)
    ? browseResources
    : diagnostic?.submittedAt ? { href: `${base}/reassessment`, label: "Continue skill checks" } : undefined;

  return (
    <main className="shell form-page preparation-page" id="main-content">
      <header className="preparation-title">
        <h1>{copy.roleCoverage}</h1>
        <p className="list-row-meta">{job.title}</p>
      </header>
      <JourneyBar currentStep={stage.step} activeStep={4} preparationId={id} />

      {required.length ? (
        <>
          <section className="card" aria-labelledby="skills-heading">
            <h2 id="skills-heading" className="card-title">Skills this job asks for</h2>
            <ul className="list">
              {required.map((item) => {
                const covered = hasCoverage(item.title);
                return (
                  <li key={item.id} className="list-row">
                    <div className="list-row-main">
                      <strong>{skillLabel(item.title)}</strong>
                      <div className="list-row-meta">{item.title}</div>
                    </div>
                    {covered ? (
                      <span className="badge badge-ok">Practice available</span>
                    ) : (
                      <span className="badge badge-warn">No practice yet</span>
                    )}
                  </li>
                );
              })}
            </ul>
            {unsupported && <p className="list-row-meta">{copy.someSkillsNoPractice}</p>}
          </section>

          {!unsupported && (
            <section className="card" aria-labelledby="terms-heading">
              <h2 id="terms-heading" className="card-title">{copy.practiceHowItWorks}</h2>
              <p>The pilot plan includes a starting skill check, guided practice, and skill checks for the skills above.</p>
              <p>
                The revised CV becomes available after {qualifyingAttempts} consecutive skill checks achieve at least{" "}
                {readinessThreshold}% overall and in each required skill.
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
