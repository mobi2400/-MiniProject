import { readCv } from "../../lib/cv";
import { one } from "../../lib/db";
import { suggestJobTitles } from "../../lib/job-search-titles";
import { configuredBoards } from "../../lib/job-sources";
import { requireAccount } from "../../lib/session";
import { TitleForm } from "./title-form";
import { SearchResults } from "./search-results";

export default async function Jobs() {
  const account = await requireAccount();
  const stored = await one<{ titles_json: string }>(
    "SELECT titles_json FROM job_search_preferences WHERE account_id = $1",
    [account],
  );
  const latest = await one<{ id: string }>(
    `
    SELECT p.id FROM preparations p
    WHERE p.account_id = $1 AND EXISTS (
      SELECT 1 FROM cv_versions c WHERE c.preparation_id = p.id
      AND c.version = (SELECT MAX(version) FROM cv_versions WHERE preparation_id = p.id)
      AND json_array_length(c.evidence_json::json) > 0
    )
    ORDER BY p.created_at DESC, p.id LIMIT 1
    `,
    [account],
  );
  const cv = latest && (await readCv(account, latest.id));
  return (
    <main className="shell form-page preparation-page" id="main-content">
      <header className="preparation-title">
        <h1>Find jobs</h1>
        <p>Save the titles you’re looking for, then choose a posting to prepare for.</p>
      </header>
      <div className="preparation-split workspace-search-grid">
        <section className="card" aria-labelledby="search-settings">
          <h2 id="search-settings" className="card-title">Search preferences</h2>
          <TitleForm
            initialTitles={stored ? (JSON.parse(stored.titles_json) as string[]) : []}
            suggestions={suggestJobTitles(cv?.evidence ?? [])}
          />
        </section>
        <section className="card" aria-labelledby="search-results-heading">
          <h2 id="search-results-heading" className="card-title">Job opportunities</h2>
          <SearchResults
            key={stored?.titles_json ?? ""}
            hasConfiguredBoards={configuredBoards().length > 0}
          />
        </section>
      </div>
    </main>
  );
}
