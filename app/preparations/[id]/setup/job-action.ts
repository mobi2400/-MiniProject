"use server";

import { redirect } from "next/navigation";
import { readCv } from "../../../../lib/cv";
import { reviseImportedJob } from "../../../../lib/preparations";
import { requireAccount } from "../../../../lib/session";

export async function saveJobCorrection(id: string, version: number, _: string, data: FormData) {
  const account = await requireAccount();
  const rawTitle = data.get("title");
  const rawDescription = data.get("description");
  const title = typeof rawTitle === "string" ? rawTitle.trim() : "";
  const description = typeof rawDescription === "string" ? rawDescription.trim() : "";
  if (!title || title.length > 160 || !description || description.length > 20000) {
    return "Enter a role title and job description within the listed limits.";
  }
  try {
    if (!(await reviseImportedJob(account, id, version, title, description))) {
      return "This posting changed or is unavailable. Reload before editing it.";
    }
  } catch {
    return "The corrected job could not be saved. Try again.";
  }
  redirect(`/preparations/${id}/${(await readCv(account, id)) ? "analysis" : "setup"}`);
}
