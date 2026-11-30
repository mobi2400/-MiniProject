import Link from "next/link";
import { PreparationActions } from "../../../../components/JourneyBar";
import { notFound } from "next/navigation";
import { requireAccount } from "../../../../lib/session";
import { getPreparationView } from "../../../../lib/preparation-view";
import { buildTailoringContext, readTailoredDraft } from "../../../../lib/tailored-cv";
import { generateTailoredDraft } from "./actions";
import { DraftButton } from "./draft-button";

export default async function TailoredCv({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ changed?: string }>;
}) {
  const account = await requireAccount();
  const { id } = await params;
  const base = `/preparations/${id}`;
  const [view, draft, query] = await Promise.all([
    getPreparationView(account, id),
    readTailoredDraft(account, id), searchParams,
  ]);
  const context = buildTailoringContext(view);
  if (!context) notFound();
  const { job, listing, cv, edits, hasComparison } = context;
  const current = draft && draft.cvVersion === cv?.version && draft.jobVersion === job.version &&
    JSON.stringify(draft.edits) === JSON.stringify(edits);
  const failed = query.changed === "1";
  return (
    <main className="shell form-page preparation-page" id="main-content">
      <header className="preparation-title">
        <h1>Tailored CV draft</h1>
        <p>{[job.title, listing.company].filter(Boolean).join(" · ")}</p>
      </header>
      {listing.status === "closed" && <p>Posting closed. Your saved preparation is still available.</p>}
      {failed && <p role="alert">The preparation changed during generation. Try again.</p>}
      {cv ? (
        <div className="tailored-grid">
          <aside className="card preparation-draft-controls" aria-label="Draft actions">
            {edits.length > 0 && <form action={generateTailoredDraft.bind(null, id)}>
              <DraftButton regenerate={Boolean(draft?.edits.length)} />
            </form>}
            <a href={`${base}/cv-download?version=${cv.version}`}>Download original CV</a>
          </aside>
          {edits.length === 0 ? (
            <section className="card preparation-draft-result" aria-labelledby="draft-edits">
              <h2 className="card-title" id="draft-edits">No relevant CV evidence yet</h2>
              <p>Review the CV comparison and cite relevant experience from your résumé. CareerPilot can use those lines to build your draft.</p>
              <Link href={`${base}/analysis#match-summary`}>Review CV evidence</Link>
            </section>
          ) : current && draft ? (
            <section className="card preparation-draft-result" aria-labelledby="draft-edits">
              <h2 className="card-title" id="draft-edits">Suggested changes</h2>
              <ol className="preparation-draft-list">{draft.edits.map((edit) => (
                <li key={edit.source.type === "cv" ? `line-${edit.source.line}` : `term-${edit.source.term}`}>
                  {edit.terms.length > 0 && <p><strong>Listing keywords</strong> {edit.terms.join(", ")}</p>}
                  {edit.requirements?.length && <div><strong>Related job requirements</strong><ul>{edit.requirements.map((requirement) => (
                    <li key={requirement}>{requirement}</li>
                  ))}</ul></div>}
                  <p><strong>Before</strong> {edit.source.type === "cv" ? "This evidence appears in the original CV." : "No matching skill evidence appears in the original CV."}</p>
                  <p className="saved-description"><strong>Proposed addition to Relevant highlights</strong><br />{edit.source.type === "confirmation" ? `${edit.source.term} · ` : ""}{edit.text}</p>
                  <p><strong>Source</strong> {edit.source.type === "cv" ? `${edit.section} · CV line ${edit.source.line}` : `Your confirmation for ${edit.source.term}`}</p>
                </li>
              ))}</ol>
            </section>
          ) : <section className="card preparation-draft-result" aria-labelledby="draft-edits">
            <h2 className="card-title" id="draft-edits">Your draft preview</h2>
            <p role="status">{draft?.edits.length ? "Refresh the draft to review the latest CV evidence." : "Generate a draft to review highlights drawn from your CV and confirmed skills."}</p>
          </section>}
        </div>
      ) : <p><Link href={`${base}/setup`}>Upload your CV</Link> to generate a draft.</p>}
      <PreparationActions previous={{ href: `${base}/analysis#match-summary`, label: "Back to CV comparison" }}
        next={hasComparison ? { href: `${base}/offer`, label: "Continue to skill practice" } : undefined} />
    </main>
  );
}
