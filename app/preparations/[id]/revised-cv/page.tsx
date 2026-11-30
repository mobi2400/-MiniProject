import Link from "next/link";
import { notFound } from "next/navigation";
import { buildCvRevision } from "../../../../lib/cv-revision";
import { getPreparationView } from "../../../../lib/preparation-view";
import { requireAccount } from "../../../../lib/session";
import { JourneyBar, PreparationActions } from "../../../../components/JourneyBar";
import { copy } from "../../../../lib/copy";

export default async function RevisedCv({ params }: { params: Promise<{ id: string }> }) {
  const account = await requireAccount();
  const { id } = await params;
  const view = await getPreparationView(account, id);
  if (!view) notFound();
  const { job, stage } = view;
  const revision = buildCvRevision(view);

  return (
    <main className="shell form-page preparation-page" id="main-content">

      <header className="preparation-title"><h1>{copy.revisedCvHeading}</h1>
      <p>{job.title}</p></header>
      <JourneyBar currentStep={stage.step} activeStep={5} preparationId={id} />
      
      {revision ? (
        <section className="card comparison-editor" aria-labelledby="revised-highlights-heading">
          <h2 className="card-title" id="revised-highlights-heading">{revision.edits.length ? "Choose CV highlights" : "Add evidence to create highlights"}</h2>
          {revision.edits.length > 0 && <p>{copy.revisedCvIntro}</p>}
          <p><a href={`/preparations/${id}/cv-download?version=${revision.cv.version}`}>Download original CV</a></p>
          <form className="fields" action={`/preparations/${id}/cv-download`} method="get">
            <input type="hidden" name="version" value={revision.cv.version} />
            <input type="hidden" name="mode" value="revised" />
            {revision.edits.map((edit) => (
              <label key={edit.line} className="check-label" style={{ border: "1px solid var(--line)", padding: "0.75rem", borderRadius: "0.5rem" }}>
                <input type="checkbox" name="line" value={edit.line} defaultChecked />
                <span>Highlight {edit.section}, line {edit.line}. <strong>{edit.excerpt}</strong> Supports {edit.requirements.join(", ")}.</span>
              </label>
            ))}
            {revision.edits.length ? <button className="button" style={{ marginTop: "1rem" }}>Download revised CV</button> :
              <p>Link supporting lines from your CV to the requirements you meet. <Link href={`/preparations/${id}/analysis#edit-comparison`}>Edit comparison</Link></p>}
          </form>
        </section>
      ) : (
        <section className="card comparison-editor" aria-labelledby="revised-locked-heading">
          <h2 className="card-title" id="revised-locked-heading">Your revised CV is locked</h2>
          <p>Complete the practice steps for this role to unlock your revised CV.</p>
          <Link className="button" href={`/preparations/${id}/offer`}>Go to skill practice</Link>
        </section>
      )}

      <PreparationActions previous={{ href: `/preparations/${id}/offer`, label: "Back to skill practice" }}
        next={{ href: `/dashboard?role=${encodeURIComponent(id)}`, label: "Return to dashboard" }} />
    </main>
  );
}
