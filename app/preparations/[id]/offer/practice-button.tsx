"use client";

import { useFormStatus } from "react-dom";

export function PracticeButton({ practiced, title }: { practiced: boolean; title: string }) {
  const { pending } = useFormStatus();
  const label = practiced ? "Undo practice" : "Mark as practiced";
  return (
    <button className="button-secondary" type="submit" aria-label={`${label}: ${title}`} disabled={pending}>
      {pending ? "Saving…" : label}
    </button>
  );
}
