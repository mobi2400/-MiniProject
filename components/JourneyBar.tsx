import Link from "next/link";
import { STAGES } from "../lib/journey";

export function JourneyBar({
  currentStep,
  activeStep,
  preparationId,
}: {
  currentStep: number;
  activeStep: number;
  preparationId: string;
}) {
  const stageLinks: Record<number, string> = {
    1: `/preparations/${preparationId}/setup#job-details-heading`,
    2: `/preparations/${preparationId}/setup#cv-details-heading`,
    3: `/preparations/${preparationId}/analysis`,
    4: `/preparations/${preparationId}/offer`,
    5: `/preparations/${preparationId}/revised-cv`,
  };

  const currentStage = STAGES.find((s) => s.step === activeStep) ?? STAGES[0];

  return (
    <nav className="journey-bar" aria-label="Preparation journey">
      <div className="journey-summary">
        <span className="step-count">Step {activeStep} of {STAGES.length}</span>{" · "}
        <strong className="step-name">{currentStage.name}</strong>
      </div>
      <ol className="journey-steps">
        {STAGES.map((s) => {
          const isDone = s.step < currentStep;
          const isCurrent = s.step === activeStep;
          const isLocked = s.step > currentStep;
          const content = (
            <>
              <span className="step-badge" aria-hidden="true">{isDone ? "✓" : s.step}</span>
              <span className="step-label">{s.name}</span>
              {isLocked && <span className="journey-sr-only"> (locked)</span>}
            </>
          );

          return (
            <li
              key={s.step}
              className={`journey-step ${isDone ? "is-done" : ""} ${isCurrent ? "is-current" : ""} ${isLocked ? "is-locked" : ""}`}
              aria-current={isCurrent ? "step" : undefined}
            >
              {!isLocked && !isCurrent ? (
                <Link href={stageLinks[s.step]}>{content}</Link>
              ) : (
                <span className="journey-static">{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

type RouteAction = { href: string; label: string };

export function PreparationActions({ previous, next }: { previous: RouteAction; next?: RouteAction }) {
  return (
    <nav className="preparation-actions" aria-label="Preparation actions">
      <Link className="button-secondary" href={previous.href}><span aria-hidden="true">←</span> {previous.label}</Link>
      {next && <Link className="button" href={next.href}>{next.label} <span aria-hidden="true">→</span></Link>}
    </nav>
  );
}
