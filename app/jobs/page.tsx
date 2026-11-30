import type { CvEvidence } from "../../lib/cv-text";
import { one } from "../../lib/db";
import { suggestJobTitles } from "../../lib/job-search-titles";
import { configuredBoards } from "../../lib/job-sources";
import { requireAccount } from "../../lib/session";
import { TitleForm } from "./title-form";
import { SearchResults } from "./search-results";

export default async function Jobs() {
  const account = await requireAccount();
  const [stored, cv] = await Promise.all([one<{ titles_json: string }>(
    "SELECT titles_json FROM job_search_preferences WHERE account_id = $1",
    [account],
  ), one<{ evidence_json: string }>(
    `
    SELECT c.evidence_json FROM preparations p
    JOIN LATERAL (
      SELECT evidence_json FROM cv_versions WHERE preparation_id = p.id ORDER BY version DESC LIMIT 1
    ) c ON true
    WHERE p.account_id = $1 AND json_array_length(c.evidence_json::json) > 0
    ORDER BY p.created_at DESC, p.id LIMIT 1
    `,
    [account],
  )]);
  const titles = stored ? JSON.parse(stored.titles_json) as string[] : [];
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
            initialTitles={titles}
            suggestions={suggestJobTitles(cv ? JSON.parse(cv.evidence_json) as CvEvidence[] : [])}
          />
        </section>
        <section className="card" aria-labelledby="search-results-heading">
          <h2 id="search-results-heading" className="card-title">Job opportunities</h2>
          <SearchResults
            key={stored?.titles_json ?? ""}
            hasSavedTitles={titles.length > 0}
            hasConfiguredBoards={configuredBoards().length > 0}
          />
        </section>
      </div>
    </main>
  );
}
