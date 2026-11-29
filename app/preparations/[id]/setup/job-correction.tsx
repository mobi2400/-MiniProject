"use client";

import { useActionState, useState } from "react";
import { saveJobCorrection } from "./job-action";

export function JobCorrection({ id, job }: { id: string; job: { version: number; title: string; description: string } }) {
  const [error, action, pending] = useActionState(saveJobCorrection.bind(null, id, job.version), "");
  const [title, setTitle] = useState(job.title);
  const [description, setDescription] = useState(job.description);
  return (
    <details>
      <summary>Correct the imported job details</summary>
      <form className="fields" action={action}>
        <label>Role title <input name="title" required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label>Job description <textarea name="description" required maxLength={20000} rows={10}
          value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        {error && <p role="alert">{error}</p>}
        <button className="button" disabled={pending}>{pending ? "Saving…" : "Save corrected job"}</button>
      </form>
    </details>
  );
}
