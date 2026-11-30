import type { CvFormat } from "./cv-extract";
import { one } from "./db";
import { readPreparationView } from "./preparation-view";

export async function readCvRevision(account: string, id: string) {
  const view = await readPreparationView(account, id);
  return view ? buildCvRevision(view) : null;
}

export function buildCvRevision(view: NonNullable<Awaited<ReturnType<typeof readPreparationView>>>) {
  const { job, cv, comparison, stage } = view;
  if (!cv || !comparison || stage.step !== 5) return null;
  const requirements = comparison.items;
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
