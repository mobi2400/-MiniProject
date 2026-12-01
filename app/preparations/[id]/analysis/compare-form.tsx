"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import type { Requirement } from "../../../../lib/cv-fit";
import type { CvEvidence } from "../../../../lib/cv-text";
import { ComparisonResult, PostingInsights, type Report } from "./comparison-result";
import { CvSuggestions } from "./cv-suggestions";
import { comparisonRetrySeconds, pauseComparisonRetry, useComparisonRetrySeconds } from "./comparison-cooldown";
import { PreparationPlan } from "./preparation-plan";

const views = [
  { hash: "#match-summary", label: "Match summary" },
  { hash: "#preparation-plan-heading", label: "Practice resources" },
  { hash: "#improve-cv", label: "Improve your CV" },
  { hash: "#edit-comparison", label: "Edit comparison" },
  { hash: "#job-and-keywords", label: "Job & keywords" },
] as const;

const firstRequirement: Requirement = { id: 1, title: "", required: true, evidence: "", partial: false };
const maxRequirements = 30;

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

function getHash() { return window.location.hash; }
function getServerHash() { return ""; }

export function CompareForm({ evidence, report, save, suggest, suggestions = [], automatic = false, practiceHref, tailorHref, posting }: {
  evidence: CvEvidence[];
  report?: Report;
  save: (items: Requirement[]) => Promise<{ error?: string; report?: Report }>;
  suggest?: (useLocal: boolean) => Promise<{ error?: string; items?: Requirement[]; retryAfterSeconds?: number; localDraft?: boolean }>;
  suggestions?: string[];
  automatic?: boolean;
  practiceHref: string;
  tailorHref?: string;
  posting: ReactNode;
}) {
  const router = useRouter();
  const [result, setResult] = useState(report);
  const [savedRevision, setSavedRevision] = useState(0);
  const [items, setItems] = useState(report?.items ?? [firstRequirement]);
  const [activeId, setActiveId] = useState(items[0].id);
  const [error, setError] = useState("");
  const [localDraft, setLocalDraft] = useState(false);
  const [pending, startTransition] = useTransition();
  const [suggesting, startSuggestion] = useTransition();
  const [picked, setPicked] = useState<string[]>([]);
  const busy = pending || suggesting;
  const retrySeconds = useComparisonRetrySeconds();
  const hash = useSyncExternalStore(subscribeToHash, getHash, getServerHash);
  const allowedViews = result ? views : views.slice(3);
  const fallback = result ? views[0] : automatic ? undefined : views[3];
  const active = allowedViews.find((view) => view.hash === hash) ?? fallback;
  const viewNav = useRef<HTMLElement>(null);
  const activeIndex = items.findIndex(({ id }) => id === activeId);
  const item = items[activeIndex] ?? items[0];
  const activeTitle = useRef<HTMLInputElement>(null);
  const focusEditField = useRef(false);
  const dirty = result && items !== result.items;
  const requirementTitles = new Set(items.map(({ title }) => title.trim().toLowerCase()));
  const availableSuggestions = suggestions.filter((title) => !requirementTitles.has(title.trim().toLowerCase()));
  const pickedSuggestions = availableSuggestions.filter((title) => picked.includes(title));

  useEffect(() => {
    if (hash) viewNav.current?.scrollIntoView({ block: "nearest" });
  }, [hash]);

  useEffect(() => {
    if (focusEditField.current) {
      activeTitle.current?.focus();
      focusEditField.current = false;
    }
  }, [item.id]);

  function update(patch: Partial<Requirement>) {
    setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, ...patch } : entry));
  }

  function addRequirements(titles: string[]) {
    const kept = items.length === 1 && !items[0].title.trim() ? [] : items;
    const nextId = Math.max(0, ...items.map(({ id }) => id)) + 1;
    const added = titles.slice(0, maxRequirements - kept.length).map((title, index) => ({
      ...firstRequirement,
      id: nextId + index,
      title,
      required: !/preferred|nice to have|bonus/iu.test(title),
    }));
    if (!added.length) return;
    focusEditField.current = true;
    setItems([...kept, ...added]);
    setActiveId(added[0].id);
    setPicked([]);
  }

  const editor = (
    <section className="card comparison-editor" aria-labelledby="comparison-editor-heading">
      <header>
        <h2 className="card-title" id="comparison-editor-heading">{result ? "Edit scored requirements" : "Compare your CV manually"}</h2>
        <p>Choose a requirement, then check its priority and the CV line that supports it. Saving recalculates your match.</p>
      </header>
      <form className="fields" noValidate onSubmit={(event) => {
        event.preventDefault();
        const invalid = items.find(({ title }) => !title.trim());
        if (invalid) {
          setError("Enter a title for this requirement before saving the comparison.");
          if (invalid.id === item.id) activeTitle.current?.focus();
          else { focusEditField.current = true; setActiveId(invalid.id); }
          return;
        }
        setError("");
        startTransition(async () => {
          try {
            const response = await save(items);
            if (response.error) setError(response.error);
            if (response.report) {
              setResult(response.report);
              setSavedRevision((revision) => revision + 1);
              setItems(response.report.items);
              setActiveId(response.report.items[0].id);
              window.location.hash = "match-summary";
              router.refresh();
            }
          } catch {
            setError("The comparison could not be saved. Try again.");
          }
        });
      }}>
        {items.length > 1 && <label className="comparison-picker">
          Choose a requirement ({activeIndex + 1} of {items.length})
          <select value={item.id} disabled={busy} onChange={(event) => setActiveId(Number(event.target.value))}>
            {items.map(({ id, title }, index) => <option value={id} key={id}>{index + 1}. {title.trim() || "Untitled requirement"}</option>)}
          </select>
        </label>}
        <fieldset className="fields comparison-edit-fields" disabled={busy}>
          <legend>Requirement {activeIndex + 1}</legend>
          <label>Requirement <input ref={activeTitle} required maxLength={300} value={item.title}
            onChange={(event) => update({ title: event.target.value })} /></label>
          <div className="comparison-edit-pair">
            <label>Priority <select value={item.required ? "required" : "preferred"}
              onChange={(event) => update({ required: event.target.value === "required" })}>
              <option value="required">Required</option>
              <option value="preferred">Preferred</option>
            </select></label>
            <label>Experience from your CV <select value={item.evidence}
              onChange={(event) => update({ evidence: event.target.value, partial: Boolean(event.target.value && item.partial) })}>
              <option value="">No supporting evidence</option>
              {evidence.map(({ line, section, excerpt }) => <option key={line} value={line}>{section} · Line {line} · {excerpt.slice(0, 140)}</option>)}
            </select></label>
          </div>
          {item.evidence && <label className="check-label"><input type="checkbox" checked={item.partial}
            onChange={(event) => update({ partial: event.target.checked })} /> This line only partially supports the requirement</label>}
          {items.length > 1 && <button type="button" className="text-button" onClick={() => {
            const remaining = items.filter(({ id }) => id !== item.id);
            setItems(remaining);
            setActiveId(remaining[Math.min(activeIndex, remaining.length - 1)].id);
          }}>Remove requirement {activeIndex + 1}</button>}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="comparison-edit-actions">
          <button type="submit" className="button" disabled={busy || Boolean(result && !dirty)}>{pending ? "Saving comparison…" : "Save and recalculate"}</button>
          {items.length < maxRequirements && <button type="button" className="button-secondary" disabled={busy} onClick={() => addRequirements([""])}>Add a requirement</button>}
          {dirty && <button type="button" className="text-button" disabled={busy} onClick={() => {
            setItems(result.items);
            setActiveId(result.items[0].id);
            setError("");
            setLocalDraft(false);
          }}>Discard changes</button>}
        </div>
      </form>
      {availableSuggestions.length > 0 && items.length < maxRequirements && <details className="comparison-edit-tool">
        <summary>Pick requirements from the job posting</summary>
        <ul className="list">
          {availableSuggestions.map((title) => <li key={title} className="list-row">
            <label className="option"><input type="checkbox" checked={picked.includes(title)} disabled={busy}
              onChange={(event) => setPicked(event.target.checked ? [...picked, title] : picked.filter((value) => value !== title))} />{title}</label>
          </li>)}
        </ul>
        <button type="button" className="button-secondary checklist-add" disabled={busy || !pickedSuggestions.length}
          onClick={() => addRequirements(pickedSuggestions)}>Add selected requirements</button>
      </details>}
      {suggest && <details className="comparison-edit-tool">
        <summary>Draft requirements with AI</summary>
        <p>{retrySeconds ? "Draft requirements from the job posting and CV text." : "Send the job description and CV excerpts to Groq."} The draft replaces the requirements in this editor. Review it before saving.</p>
        {localDraft && <p role="status">Text-based draft ready. Review the requirements and their cited CV lines before saving.</p>}
        <button type="button" className="button-secondary" disabled={busy} onClick={() => {
          setError("");
          setLocalDraft(false);
          startSuggestion(async () => {
            try {
              const response = await suggest(comparisonRetrySeconds() > 0);
              if (response.retryAfterSeconds) pauseComparisonRetry(response.retryAfterSeconds);
              if (response.error) setError(response.error);
              if (response.items?.length) {
                setLocalDraft(Boolean(response.localDraft));
                setItems(response.items);
                setActiveId(response.items[0].id);
                setPicked([]);
              }
            } catch {
              setError("AI comparison could not be generated. Try again or compare the CV manually.");
            }
          });
        }}>{suggesting ? "Generating draft…" : retrySeconds ? "Draft from CV text" : "Draft comparison with Groq"}</button>
      </details>}
    </section>
  );

  return (
    <div className="comparison-workspace">
      <nav ref={viewNav} className="comparison-nav" aria-label="CV match views">
        {allowedViews.map((view) => <a key={view.hash} href={view.hash} aria-current={active === view ? "location" : undefined}>
          {view === views[3] && !result ? "Compare manually" : view.label}
        </a>)}
      </nav>
      {dirty && <p className="comparison-draft-note" role="status">Unsaved changes. The report still shows your last saved comparison. <a href="#edit-comparison">Return to edits</a></p>}
      {active === views[0] && result && <ComparisonResult result={result} evidence={evidence} practiceHref={practiceHref} />}
      {active === views[1] && result && <PreparationPlan items={result.items} practiceHref={practiceHref} />}
      {result && <div hidden={active !== views[2]}>
        <CvSuggestions key={savedRevision} items={result.items} evidence={evidence} practiceHref={practiceHref} tailorHref={tailorHref} />
      </div>}
      {active === views[3] && editor}
      <div hidden={active !== views[4]} className="comparison-posting">
        <h2 className="card-title">Job posting and keywords</h2>
        {posting}
        <PostingInsights analysis={result?.analysis} />
      </div>
    </div>
  );
}
