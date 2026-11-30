import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { one } from "../../../lib/db";
import { requireAccount } from "../../../lib/session";
import { copy } from "../../../lib/copy";
import { JobForms } from "./job-form";

export default async function NewPreparation() {
  const accountId = await requireAccount();
  const profile = await one("SELECT 1 FROM profiles WHERE account_id = $1", [accountId]);
  if (!profile) redirect("/profile");
  return (
    <main className="shell form-page preparation-page" id="main-content">
      <header className="preparation-title">
        <h1>{copy.addJobTitle}</h1>
        <p>Start with a posting link or paste the full description.</p>
      </header>
      <JobForms id={randomUUID()} />
      <nav className="preparation-actions" aria-label="Preparation actions">
        <Link href="/dashboard" className="button-secondary">Back to dashboard</Link>
      </nav>
    </main>
  );
}
