import Link from "next/link";
import { notFound } from "next/navigation";
import { readCv } from "../../../../lib/cv";
import { readListingSnapshot, readTargetJob } from "../../../../lib/preparations";
import { requireAccount } from "../../../../lib/session";
import { getStage } from "../../../../lib/journey";
import { copy } from "../../../../lib/copy";
import { greenhouseJobUrl, parseJobUrl } from "../../../../lib/job-url";
import { JourneyBar, PreparationActions } from "../../../../components/JourneyBar";
import { CvForm } from "./cv-form";
import { EvidenceForm } from "./evidence-form";
import { ListingStatus } from "./listing-status";
import { JobCorrection } from "./job-correction";

export default async function PreparationSetup({ params }: { params: Promise<{ id: string }> }) {
  const accountId = await requireAccount();
  const { id } = await params;
  const job = await readTargetJob(accountId, id);
  if (!job) notFound();
  const cv = await readCv(accountId, id);
  const listing = await readListingSnapshot(accountId, id);
  const stage = await getStage(accountId, id);
  const sourceUrl = listing && parseJobUrl(listing.url);
  const canCheckListing = listing && listing.source_id !== "manual-url" &&
    (!listing.imported_by_url || (sourceUrl && greenhouseJobUrl(sourceUrl)));

  // Group evidence lines by section
  const groupedEvidence = cv
    ? cv.evidence.reduce<Record<string, typeof cv.evidence>>((acc, item) => {
        acc[item.section] = acc[item.section] || [];
        acc[item.section].push(item);
        return acc;
      }, {})
    : {};

  return (
    <main className="shell form-page preparation-page" id="main-content">
      <header className="preparation-title">
        <h1>{job.title}</h1>
        <p>Review the job details and choose the CV you want to compare.</p>
      </header>
      <JourneyBar currentStep={stage.step} activeStep={2} preparationId={id} />

      <div className="preparation-split">
        <section aria-labelledby="job-details-heading" className="card">
          <h2 className="card-title" id="job-details-heading">Job details</h2>
          {listing && (
            <p>
              {[listing.company, listing.location].filter(Boolean).map((value) => `${value} · `)}
              <a href={listing.url} target="_blank" rel="noopener noreferrer">
                {listing.source_id === "manual-url" ? "Submitted link" : "Original posting"}
              </a>
            </p>
          )}
          {listing && canCheckListing && <ListingStatus id={id} status={listing.status} />}
          <details className="preparation-details" open={!cv}>
            <summary>Job description</summary>
            <p className="saved-description list-row-meta">{job.description}</p>
          </details>
          {listing?.imported_by_url && <JobCorrection key={job.version} id={id} job={job} />}
        </section>

        <section aria-labelledby="cv-details-heading" className="card">
          <h2 className="card-title" id="cv-details-heading">Your CV</h2>
          <CvForm preparationId={id} />
          {cv && (
            <div className="stack">
              <p role="status">
                <strong>{copy.savedCvNote(cv.filename)}</strong>
              </p>
              <p>
                <a href={`/preparations/${id}/cv-download?version=${cv.version}`}>Download original CV</a>
              </p>

              <details className="preparation-details">
                <summary>Review extracted CV evidence</summary>
                <div className="stack">
                  {Object.entries(groupedEvidence).map(([sectionName, lines]) => (
                    <div key={sectionName} className="card">
                      <h4 className="card-title">{sectionName}</h4>
                      <ul className="stack">
                        {lines.map(({ excerpt, line, section }) => (
                          <li key={line}>
                            <span>
                              Line {line}: {excerpt}
                            </span>
                            <EvidenceForm preparationId={id} version={cv.version} line={line} section={section} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </details>
            </div>
          )}
        </section>
      </div>

      <PreparationActions previous={{ href: "/dashboard", label: "Back to dashboard" }}
        next={cv ? { href: `/preparations/${id}/analysis`, label: "Compare CV with this job" } : undefined} />

      <details className="danger-zone preparation-details">
        <summary>Manage preparation</summary>
        <p className="list-row-meta">
          Need to remove this role? You can permanently delete this preparation, its CV versions, comparisons, and practice results.
        </p>
        <Link href={`/preparations/${id}/delete`}>
          Delete preparation…
        </Link>
      </details>
    </main>
  );
}
