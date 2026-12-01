import Link from "next/link";
import type { Requirement } from "../../../../lib/cv-fit";
import type { CvEvidence } from "../../../../lib/cv-text";
import type { JobAnalysis } from "../../../../lib/job-analysis";
import { copy } from "../../../../lib/copy";

export type Report = { items: Requirement[]; score: number | null; analysis?: JobAnalysis };

export function ComparisonResult({ result, evidence, practiceHref }: { result: Report; evidence: CvEvidence[]; practiceHref: string }) {
  const { items, score, analysis } = result;
  const byPriority = (a: Requirement, b: Requirement) => Number(b.required) - Number(a.required);
  const missing = items.filter((item) => !item.evidence).sort(byPriority);
  const partial = items.filter((item) => item.evidence && item.partial).sort(byPriority);
  const matched = items.filter((item) => item.evidence && !item.partial).sort(byPriority);
  const requiredGaps = [...missing, ...partial].filter(({ required }) => required).length;
  const detailById = new Map(items.map(({ id }, index) => [id, analysis?.details[index]]));
  const sourceByLine = new Map(evidence.map((entry) => [String(entry.line), entry]));
  const groups = [
    { status: "missing", title: copy.notInCv, items: missing, empty: "No missing evidence in this review." },
    { status: "partial", title: copy.partlySupportsRequirement, items: partial, empty: "No partial matches in this review." },
    { status: "matched", title: copy.supportsRequirement, items: matched, empty: "No full matches in this review." },
  ];

  return (
    <section className="comparison-output" aria-label="Comparison result">
      <div className="comparison-score">
        <h2>
          <span>CV match score:</span> <strong>{score === null ? "Unavailable" : `${score}%`}</strong>
        </h2>
        <div className="comparison-verdict">
          {analysis?.method === "local" && <p>Text-based estimate. Review the cited CV lines and adjust matches that use different wording.</p>}
          <p role="status">{requiredGaps > 0
            ? `${requiredGaps} required ${requiredGaps === 1 ? "qualification needs" : "qualifications need"} stronger CV evidence.`
            : items.some(({ required }) => required)
              ? "Your CV shows evidence for every required qualification reviewed."
              : "This review found only preferred qualifications."}</p>
          <details>
            <summary>How the score is calculated</summary>
            <p>{copy.fitScoreExplanation}</p>
          </details>
          {missing.length + partial.length > 0
            ? <a href="#preparation-plan-heading">See what to work on <span aria-hidden="true">→</span></a>
            : <Link href={practiceHref}>Continue to skill practice <span aria-hidden="true">→</span></Link>}
        </div>
      </div>

      <div className="comparison-requirements">
        {groups.map(({ status, title, items, empty }) => {
          const rows = items.map((item) => {
            const source = sourceByLine.get(item.evidence);
            const detail = detailById.get(item.id);
            return (
              <li key={item.id}>
                <details>
                  <summary>
                    <span>{item.title}</span>
                    <small>{item.required ? "Required" : "Preferred"}</small>
                  </summary>
                  {detail && <p><strong>{detail.category}</strong><br />{detail.explanation}</p>}
                  {source ? <p><strong>{source.section} · Line {source.line}</strong><br />{source.excerpt}</p>
                    : !detail && <p>No supporting experience selected from your CV.</p>}
                </details>
              </li>
            );
          });
          return (
            <section className={`comparison-group comparison-group--${status}`} key={status} aria-labelledby={`comparison-${status}`}>
              <h3 id={`comparison-${status}`}>{title} <span>({items.length})</span></h3>
              {rows.length ? <ul>{rows.slice(0, 3)}</ul> : <p>{empty}</p>}
              {rows.length > 3 && <details className="comparison-more">
                <summary>Show {rows.length - 3} more</summary>
                <ul>{rows.slice(3)}</ul>
              </details>}
            </section>
          );
        })}
      </div>
    </section>
  );
}

export function PostingInsights({ analysis }: { analysis?: JobAnalysis }) {
  if (!analysis || !(analysis.industry || analysis.responsibilities.length || analysis.inferred.length)) return null;
  return <details className="card">
    <summary>Employer responsibilities and suggested topics</summary>
    {analysis.industry && <p><strong>Industry</strong> {analysis.industry}</p>}
    {analysis.responsibilities.length > 0 && <>
      <h3>Responsibilities from the posting</h3>
      <ul>{analysis.responsibilities.map((item) => <li key={item}>{item}</li>)}</ul>
    </>}
    {analysis.inferred.length > 0 && <>
      <h3>Optional preparation topics</h3>
      <p>These suggestions are outside the CV score.</p>
      <ul>{analysis.inferred.map(({ topic, source }) => <li key={topic}><strong>{topic}</strong><p>Suggested by this passage in the posting: “{source}”</p></li>)}</ul>
    </>}
  </details>;
}
