import { readCv } from "./cv";
import type { Requirement } from "./cv-fit";
import type { CvFormat } from "./cv-extract";
import { one } from "./db";
import { readTargetJob } from "./preparations";
import { practiceProgress, readPracticeComparison, readReassessments } from "./training";

export async function readCvRevision(account: string, id: string) {
  const [job, cv] = await Promise.all([readTargetJob(account, id), readCv(account, id)]);
  if (!job || !cv) return null;
  const [report, reassessments] = await Promise.all([
    readPracticeComparison(account, id, cv.version, job.version),
    readReassessments(account, id, job.version),
  ]);
  if (!report) return null;
  const requirements = JSON.parse(report.items_json) as Requirement[];
  const required = requirements.filter((item) => item.required);
  if (!practiceProgress(required, report.practiced_requirement_ids, reassessments).ready) return null;
  const edits = cv.evidence.flatMap((source) => {
    const matches = requirements.filter((item) => item.evidence === String(source.line));
    return matches.length ? [{ ...source, requirements: matches.map(({ title }) => title) }] : [];
  });
  return { job, cv, edits };
}

export async function readCvSource(account: string, id: string, version: number) {
  return await one<{ source: Uint8Array | Buffer; format: CvFormat; filename: string }>(
    `
    SELECT c.source, COALESCE(c.format, 'txt') as format, c.filename FROM cv_versions c JOIN preparations p ON p.id = c.preparation_id
    WHERE p.account_id = $1 AND p.id = $2 AND c.version = $3
    `,
    [account, id, version],
  );
}

export function renderCvRevision(original: string, excerpts: { section: string; excerpt: string }[]) {
  if (!excerpts.length) return original;
  const highlights = excerpts.map(({ section, excerpt }) => `- ${section}: ${excerpt}`).join("\n");
  return `Relevant highlights\n${highlights}\n\n${original}`;
}
