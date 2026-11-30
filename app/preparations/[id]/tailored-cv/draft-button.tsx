"use client";

import { useFormStatus } from "react-dom";

export function DraftButton({ regenerate }: { regenerate: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className="button" disabled={pending} type="submit">
      {pending ? "Preparing draft…" : regenerate ? "Regenerate tailored draft" : "Generate tailored draft"}
    </button>
  );
}
