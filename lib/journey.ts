import { readTargetJob } from "./preparations";
import { readCv } from "./cv";
import type { Requirement } from "./cv-fit";
import { one } from "./db";
import { hasReadiness, readDiagnostic, readReassessments } from "./training";
import { hasCoverage } from "./training-bank";

export type JourneyStage = {
  step: number; // 1 to 5
  name: string;
  nextAction: {
    label: string;
    href: string;
  };
  backAction?: {
    label: string;
    href: string;
  };
};

export const STAGES = [
  { step: 1, name: "Job description" },
  { step: 2, name: "Your CV" },
  { step: 3, name: "CV match" },
  { step: 4, name: "Skill practice" },
  { step: 5, name: "Revised CV" },
] as const;

// A comparison with zero required items still completes step 3.
export function resolveJourneyStage(preparationId: string, progress: {
  hasJob: boolean;
  hasCv: boolean;
  required: Pick<Requirement, "title">[] | null;
  diagnosticSubmitted: boolean;
  attempts: { score: number | null }[];
}): JourneyStage {
  const base = `/preparations/${preparationId}`;
  const { hasJob, hasCv, required, diagnosticSubmitted, attempts } = progress;

  if (!hasJob) {
    return {
      step: 1,
      name: "Job description",
      nextAction: { label: "Save job description", href: "/preparations/new" },
    };
  }

  if (!hasCv) {
    return {
      step: 2,
      name: "Your CV",
      nextAction: { label: "Next: Upload your CV", href: `${base}/setup` },
      backAction: { label: "Back to preparations", href: "/dashboard" },
    };
  }

  if (!required) {
    return {
      step: 3,
      name: "CV match",
      nextAction: { label: "Next: Compare your CV", href: `${base}/analysis` },
      backAction: { label: "Back to your CV", href: `${base}/setup` },
    };
  }

  const covered = required.length > 0 && required.every(({ title }) => hasCoverage(title));
  const ready = covered && hasReadiness(attempts);

  if (ready) {
    return {
      step: 5,
      name: "Revised CV",
      nextAction: { label: "Download revised CV", href: `${base}/revised-cv` },
      backAction: { label: "Back to skill check", href: `${base}/reassessment` },
    };
  }

  if (diagnosticSubmitted) {
    return {
      step: 4,
      name: "Skill practice",
      nextAction: {
        label: attempts.length ? "Continue skill checks" : "Next: Go to skill check",
        href: `${base}/reassessment`,
      },
      backAction: { label: "Back to CV match", href: `${base}/analysis` },
    };
  }

  return {
    step: 4,
    name: "Skill practice",
    nextAction: { label: "Next: View practice available", href: `${base}/offer` },
    backAction: { label: "Back to CV match", href: `${base}/analysis` },
  };
}

export async function getStage(accountId: string, preparationId: string): Promise<JourneyStage> {
  const [job, cv] = await Promise.all([readTargetJob(accountId, preparationId), readCv(accountId, preparationId)]);
  const progress = { hasJob: Boolean(job), hasCv: Boolean(cv), required: null, diagnosticSubmitted: false, attempts: [] };
  if (!job || !cv) return resolveJourneyStage(preparationId, progress);

  const comparison = await one<{ items_json: string }>(
    `SELECT items_json FROM cv_comparisons WHERE preparation_id = $1 AND cv_version = $2 AND job_version = $3`,
    [preparationId, cv.version, job.version],
  );
  if (!comparison) return resolveJourneyStage(preparationId, progress);

  const [diagnostic, attempts] = await Promise.all([
    readDiagnostic(accountId, preparationId, job.version),
    readReassessments(accountId, preparationId, job.version),
  ]);
  return resolveJourneyStage(preparationId, {
    ...progress,
    required: (JSON.parse(comparison.items_json) as Requirement[]).filter(({ required }) => required),
    diagnosticSubmitted: Boolean(diagnostic?.submittedAt),
    attempts,
  });
}
