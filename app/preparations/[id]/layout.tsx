import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getPreparationView } from "../../../lib/preparation-view";
import { requireAccount } from "../../../lib/session";

export default async function PreparationLayout({ children, params }: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const [account, { id }] = await Promise.all([requireAccount(), params]);
  // Validate access before the route's loading boundary can stream a successful response.
  if (!await getPreparationView(account, id)) notFound();
  return children;
}
