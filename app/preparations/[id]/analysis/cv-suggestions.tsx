"use client";

import { useState } from "react";
import Link from "next/link";
import type { Requirement } from "../../../../lib/cv-fit";
import type { CvEvidence } from "../../../../lib/cv-text";

export function CvSuggestions({ items, evidence, practiceHref, tailorHref }: {
  items: Requirement[]; evidence: CvEvidence[]; practiceHref: string; tailorHref?: string;
}) {
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [activeId, setActiveId] = useState<number>();
  const gaps = items.filter((item) => !item.evidence || item.partial).sort((a, b) => Number(b.required) - Number(a.required));
  const item = gaps.find(({ id }) => id === activeId) ?? gaps[0];
  const line = item ? selected[item.id] ?? Number(item.evidence) : 0;
  const source = evidence.find((entry) => entry.line === line);
  return (
    <section className="card comparison-editor" aria-labelledby="cv-improvements-heading">
      <header>
        <h2 id="cv-improvements-heading" className="card-title">Improve your CV</h2>
        {item && <p>Review one gap at a time. Choose a line from your CV to see where you could make relevant experience clearer.</p>}
      </header>
      {item ? (
        <div className="fields">
          {gaps.length > 1 && <label className="comparison-picker">Choose a CV gap ({gaps.length})
            <select value={item.id} onChange={(event) => setActiveId(Number(event.target.value))}>
              {gaps.map(({ id, title }, index) => <option value={id} key={id}>{index + 1}. {title}</option>)}
            </select>
          </label>}
          <fieldset className="fields comparison-edit-fields">
            <legend>{item.title}</legend>
            <p className="list-row-meta">{item.required ? "Required" : "Preferred"} · {item.partial ? "Partial CV evidence" : "No CV evidence found"}</p>
              <label>
                Related experience from your CV
                <select value={line || ""} onChange={(event) => {
                  const value = Number(event.target.value);
                  setSelected((previous) => ({ ...previous, [item.id]: value }));
                }}>
                  <option value="">No related evidence selected</option>
                  {evidence.map((entry) => (
                    <option key={entry.line} value={entry.line}>
                      {entry.section} · Line {entry.line} · {entry.excerpt.slice(0, 140)}
                    </option>
                  ))}
                </select>
              </label>
              {source ? (
                <>
                  <p className="saved-description"><strong>{source.section} · CV line {source.line}</strong><br />{source.excerpt}</p>
                  <p>Move this line earlier in {source.section} if it supports the requirement. Keep it under the same role or project.</p>
                </>
              ) : <p>If you have done this work, add a specific example and its outcome to your CV. If you are still learning it, <a href="#preparation-plan-heading">find a practice task</a>.</p>}
          </fieldset>
          <p className="list-row-meta">This preview is for planning edits. Upload an updated CV to compare it again.</p>
        </div>
      ) : <p>Your CV has supporting evidence for every reviewed requirement. You can move on to skill practice.</p>}
      {tailorHref && <Link className="button-secondary" href={tailorHref}>Tailor CV for this listing</Link>}
      {!item && <Link className="button" href={practiceHref}>Go to skill practice</Link>}
    </section>
  );
}
