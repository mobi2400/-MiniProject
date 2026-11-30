import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { one } from "../../../lib/db";
import { requireAccount } from "../../../lib/session";

export default async function PreparationLayout({ children, params }: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const [account, { id }] = await Promise.all([requireAccount(), params]);
  // Validate access before the route's loading boundary can stream a successful response.
  if (!await one("SELECT 1 FROM preparations WHERE id = $1 AND account_id = $2", [id, account])) notFound();
  return children;
}
