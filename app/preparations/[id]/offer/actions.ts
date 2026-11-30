"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Requirement } from "../../../../lib/cv-fit";
import { run } from "../../../../lib/db";
import { requireAccount } from "../../../../lib/session";
import { practiceComparisonRevision, readPracticeComparison } from "../../../../lib/training";
import { hasCoverage } from "../../../../lib/training-bank";

export async function recordPractice(id: string, cvVersion: number, jobVersion: number, revision: string, itemId: number, practiced: boolean) {
  const account = await requireAccount();
  const offer = `/preparations/${id}/offer`;
  const comparison = await readPracticeComparison(account, id, cvVersion, jobVersion);
  if (!comparison || practiceComparisonRevision(comparison.items_json) !== revision) redirect(`${offer}?practice=changed`);
  if (comparison.practiced_requirement_ids === null) redirect(offer);
  const item = (JSON.parse(comparison.items_json) as Requirement[]).find((entry) => entry.id === itemId);
  if (!item?.required || hasCoverage(item.title)) redirect(`${offer}?practice=changed`);

  const saved = await run(`
    UPDATE cv_comparisons c
    SET practiced_requirement_ids = CASE
      WHEN NOT $7 THEN array_remove(c.practiced_requirement_ids, $6)
      WHEN $6 = ANY(c.practiced_requirement_ids) THEN c.practiced_requirement_ids
      ELSE array_append(c.practiced_requirement_ids, $6)
    END
    FROM preparations p
    WHERE c.preparation_id = p.id AND p.id = $1 AND p.account_id = $2
      AND c.cv_version = $3 AND c.job_version = $4 AND c.items_json = $5
      AND c.cv_version = (SELECT MAX(version) FROM cv_versions WHERE preparation_id = p.id)
      AND c.job_version = (SELECT MAX(version) FROM target_job_versions WHERE preparation_id = p.id)
  `, [id, account, cvVersion, jobVersion, comparison.items_json, itemId, practiced]);
  if (!saved) redirect(`${offer}?practice=changed`);
  revalidatePath(offer);
  redirect(offer);
}
