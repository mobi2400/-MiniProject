"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Requirement } from "../../../../lib/cv-fit";
import type { CvEvidence } from "../../../../lib/cv-text";
import { ComparisonResult, type Report } from "./comparison-result";

const firstRequirement: Requirement = { id: 1, title: "", required: true, evidence: "", partial: false };

export function CompareForm({ evidence, report, save, suggest, suggestions = [], compact = false }: {
  evidence: CvEvidence[];
  report?: Report;
  save: (items: Requirement[]) => Promise<{ error?: string; report?: Report }>;
  suggest?: () => Promise<{ error?: string; items?: Requirement[] }>;
  suggestions?: string[];
  compact?: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState(report?.items ?? [firstRequirement]);
  const [result, setResult] = useState(report);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [suggesting, startSuggestion] = useTransition();
  const busy = pending || suggesting;
  const [picked, setPicked] = useState<string[]>([]);

  // Adds the ticked requirements as rows; the empty starter row is replaced, and duplicates are skipped.
  function addPicked() {
    const existing = new Set(items.map(({ title }) => title.trim().toLowerCase()));
    const fresh = picked.filter((text) => !existing.has(text.trim().toLowerCase()));
    const kept = items.filter((item) => item.title.trim() !== "" || items.length > 1);
    let nextId = Math.max(0, ...items.map(({ id }) => id)) + 1;
    const added: Requirement[] = fresh.map((title) => ({
      id: nextId++,
      title,
      required: !/preferred|nice to have|bonus/iu.test(title),
      evidence: "",
      partial: false,
    }));
    setItems([...kept, ...added].slice(0, 30));
    setPicked([]);
    setResult(undefined);
  }

  function update(id: number, patch: Partial<Requirement>) {
    setItems(items.map((item) => item.id === id ? { ...item, ...patch } : item));
    setResult(undefined);
  }

  const editor = (
    <>
      {suggest && (
        <section className="fields" aria-label="AI comparison">
          <p>Generate a draft from your job description and CV excerpts sent to Groq. Review the suggested requirements and evidence before saving.</p>
          <button type="button" className="button" disabled={busy} onClick={() => {
            setError("");
            startSuggestion(async () => {
              try {
                const response = await suggest();
                if (response.error) setError(response.error);
                if (response.items) {
                  setItems(response.items);
                  setResult(undefined);
                }
              } catch {
                setError("AI comparison could not be generated. Try again or compare the CV manually.");
              }
            });
          }}>{suggesting ? "Generating draft…" : "Draft comparison with Groq"}</button>
        </section>
      )}
      {suggestions.length > 0 && (
        <section className="card" aria-labelledby="suggestions-heading">
          <h2 id="suggestions-heading" className="card-title">Requirements found in this job description</h2>
          <p className="list-row-meta">Tick the ones you want to compare. Each one is added as a required item, and you can change its priority afterwards.</p>
          <ul className="list">
            {suggestions.map((text) => (
              <li key={text} className="list-row">
                <label className="option">
                  <input
                    type="checkbox"
                    checked={picked.includes(text)}
                    disabled={busy}
                    onChange={(event) =>
                      setPicked(event.target.checked ? [...picked, text] : picked.filter((entry) => entry !== text))
                    }
                  />
                  <span>{text}</span>
                </label>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="button-secondary checklist-add"
            disabled={busy || picked.length === 0 || items.length >= 30}
            onClick={addPicked}
          >
            {picked.length ? `Add ${picked.length} selected requirement${picked.length === 1 ? "" : "s"}` : "Add selected requirements"}
          </button>
        </section>
      )}

      <form className="fields" onSubmit={(event) => {
        event.preventDefault();
        setError("");
        startTransition(async () => {
          try {
            const response = await save(items);
            if (response.error) setError(response.error);
            if (response.report) {
              setResult(response.report);
              router.refresh();
            }
          } catch {
            setError("The comparison could not be saved. Try again.");
          }
        });
      }}>
        <p>Add requirements from the job description and choose supporting lines from your CV. This estimate reflects the evidence you select.</p>
        
        {items.map((item, index) => (
          <fieldset className="fields" key={item.id} disabled={busy}>
            <legend>Requirement {index + 1}</legend>
            <label>Requirement <input required pattern=".*\S.*" maxLength={300} value={item.title}
              onChange={(event) => update(item.id, { title: event.target.value })} /></label>
            <label>Priority <select value={item.required ? "required" : "preferred"}
              onChange={(event) => update(item.id, { required: event.target.value === "required" })}>
              <option value="required">Required</option>
              <option value="preferred">Preferred</option>
            </select></label>
            <label>Experience from your CV <select value={item.evidence}
              onChange={(event) => update(item.id, { evidence: event.target.value })}>
              <option value="">No supporting evidence</option>
              {evidence.map((entry) => (
                <option key={entry.line} value={entry.line}>
                  {entry.section} · Line {entry.line} · {entry.excerpt.slice(0, 140)}
                </option>
              ))}
            </select></label>
            {item.evidence && <label className="check-label"><input type="checkbox" checked={item.partial}
              onChange={(event) => update(item.id, { partial: event.target.checked })} /> This line only partially supports the requirement</label>}
            {items.length > 1 && <button type="button" className="text-button" onClick={() => {
              setItems(items.filter(({ id }) => id !== item.id));
              setResult(undefined);
            }}>Remove requirement {index + 1}</button>}
          </fieldset>
        ))}

        <details style={{ marginBlock: "0.5rem" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Add a requirement not listed</summary>
          {items.length < 30 && (
            <button type="button" className="text-button" style={{ marginTop: "0.5rem" }} disabled={busy} onClick={() => {
              setItems([...items, { ...firstRequirement, id: Math.max(...items.map(({ id }) => id)) + 1 }]);
              setResult(undefined);
            }}>+ Add another requirement</button>
          )}
        </details>

        {error && <p role="alert">{error}</p>}
        <button className="button" disabled={busy}>{pending ? "Saving comparison…" : "Compare CV"}</button>
      </form>
    </>
  );

  return (
    <>
      {!compact && editor}
      {result && <ComparisonResult result={result} evidence={evidence} />}
      {compact && <details className="card">
        <summary>Review or adjust the comparison</summary>
        {editor}
      </details>}
    </>
  );
}
