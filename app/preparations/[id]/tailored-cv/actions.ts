"use server";

import { notFound, redirect } from "next/navigation";
import { readPreparationView } from "../../../../lib/preparation-view";
import { requireAccount } from "../../../../lib/session";
import { buildTailoringContext, saveTailoredDraft } from "../../../../lib/tailored-cv";

export async function generateTailoredDraft(id: string) {
  const account = await requireAccount();
  const context = buildTailoringContext(await readPreparationView(account, id));
  if (!context) notFound();
  const { job, cv, edits } = context;
  if (!cv) redirect(`/preparations/${id}/setup`);
  if (!edits.length) redirect(`/preparations/${id}/tailored-cv`);
  const saved = await saveTailoredDraft(account, id, job.version, cv.version, edits);
  if (!saved) {
    redirect(`/preparations/${id}/tailored-cv?changed=1`);
  }
  redirect(`/preparations/${id}/tailored-cv`);
}
