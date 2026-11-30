"use client";

import { useActionState, useState } from "react";
import type { CvEvidence } from "../../lib/cv-text";
import { parseJobTitles } from "../../lib/job-search-titles";
import { saveSearchTitles } from "./actions";

export function TitleForm({ initialTitles, suggestions }: {
  initialTitles: string[];
  suggestions: { title: string; source: CvEvidence }[];
}) {
  const [text, setText] = useState(initialTitles.join("\n"));
  const [state, action, pending] = useActionState(saveSearchTitles, {});
  const current = parseJobTitles(text);
  return (
    <>
      <form className="fields" action={action}>
        <label>Search titles
          <textarea name="titles" rows={3} maxLength={3000} value={text}
            onChange={(event) => setText(event.target.value)} />
        </label>
        <p className="workspace-field-hint">Enter one title per line.</p>
        {state.error && <p role="alert">{state.error}</p>}
        {state.titles && current?.join("\n") === state.titles.join("\n") && <p role="status">Search titles saved.</p>}
        <button className="button" disabled={pending}>{pending ? "Saving…" : "Save search titles"}</button>
      </form>
      {suggestions.length > 0 && <details className="workspace-title-suggestions">
        <summary>Titles suggested from your CV ({suggestions.length})</summary>
        <ul>{suggestions.map(({ title, source }) => {
          const added = current?.some((item) => item.toLowerCase() === title.toLowerCase());
          return <li key={title}>
            {added ? <strong>{title} added</strong> : <button className="text-button" type="button"
              disabled={pending || !current || current.length >= 10} onClick={() => setText([text.trim(), title].filter(Boolean).join("\n"))}>
              Add {title}
            </button>}
            <p>{source.section} · Line {source.line}: {source.excerpt}</p>
          </li>;
        })}</ul>
      </details>}
    </>
  );
}
