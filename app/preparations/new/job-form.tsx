"use client";

import { useActionState, useState } from "react";
import { submitJobUrl, submitTargetJob } from "./actions";

export function JobForms({ id }: { id: string }) {
  const [state, action, pending] = useActionState(submitJobUrl, { error: "", url: "" });
  return (
    <div className="preparation-split">
      <section className="card" aria-labelledby="job-link-title">
        <h2 className="card-title" id="job-link-title">Import a job posting</h2>
        <form className="fields" action={action}>
          <label>
            Job posting URL
            <input name="url" type="url" required maxLength={2048} defaultValue={state.url} placeholder="https://…" />
          </label>
          <p className="list-row-meta">We’ll use your most recent saved CV if you have one. The job description and relevant CV excerpts are sent to Groq for matching.</p>
          {state.error && <p role="alert">{state.error}</p>}
          <button className="button" disabled={pending}>{pending ? "Reading job posting…" : "Analyze this job"}</button>
        </form>
      </section>
      <section className="card" aria-labelledby="manual-job-title">
        <h2 className="card-title" id="manual-job-title">Enter a job description</h2>
        <JobForm id={id} sourceUrl={state.url} />
      </section>
    </div>
  );
}

function JobForm({ id, sourceUrl }: { id: string; sourceUrl: string }) {
  const [error, action, pending] = useActionState(submitTargetJob.bind(null, id), "");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  return (
    <form className="fields" action={action}>
      {sourceUrl && <input type="hidden" name="sourceUrl" value={sourceUrl} />}
      <label>
        Role title
        <span style={{ fontSize: "0.875rem", color: "var(--muted)", fontWeight: 400 }}>Example: Junior Data Analyst, Software Engineer Intern</span>
        <input name="title" required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label>
        Job description
        <span style={{ fontSize: "0.875rem", color: "var(--muted)", fontWeight: 400 }}>Paste the full job description. Include the requirements section.</span>
        <textarea name="description" required maxLength={20000} rows={8} value={description} onChange={(event) => setDescription(event.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="button" disabled={pending}>{pending ? "Saving…" : sourceUrl ? "Analyze pasted description" : "Save job and continue"}</button>
    </form>
  );
}
