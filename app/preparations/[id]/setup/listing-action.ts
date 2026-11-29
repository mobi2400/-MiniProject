"use server";

import { revalidatePath } from "next/cache";
import { checkListingStatus } from "../../../../lib/job-listing";
import { configuredBoards } from "../../../../lib/job-sources";
import { greenhouseJobUrl, parseJobUrl } from "../../../../lib/job-url";
import { readListingSnapshot, saveListingStatus } from "../../../../lib/preparations";
import { requireAccount } from "../../../../lib/session";

export async function refreshListing(id: string): Promise<string> {
  const account = await requireAccount();
  const snapshot = await readListingSnapshot(account, id);
  if (!snapshot) return "This posting’s source is unavailable for status checks.";
  const url = snapshot.imported_by_url ? parseJobUrl(snapshot.url) : null;
  const imported = url && greenhouseJobUrl(url);
  const board = imported ? { id: imported.board, name: snapshot.company } :
    configuredBoards().find(({ id }) => id === snapshot.source_id);
  if (!board) return "This posting’s source is unavailable for status checks.";
  const checkedAt = Date.now();
  try {
    const status = await checkListingStatus(board, snapshot.listing_id);
    await saveListingStatus(account, id, status, checkedAt);
  } catch {
    return "The source did not respond. Try checking again later.";
  }
  revalidatePath(`/preparations/${id}/setup`);
  return "";
}
