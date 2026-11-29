"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

export function AutomaticComparison({ analyze, startAutomatically, stale }: {
  analyze: () => Promise<{ error?: string }>;
  startAutomatically: boolean;
  stale: boolean;
}) {
  const router = useRouter();
  const started = useRef(false);
  const [status, setStatus] = useState<"idle" | "pending" | "failed">(startAutomatically ? "pending" : "idle");
  const [error, setError] = useState("");
  const run = useCallback(async () => {
    try {
      const result = await analyze();
      if (result.error) {
        setError(result.error);
        setStatus("failed");
        return;
      }
      router.refresh();
    } catch {
      setError("The comparison could not finish. Try again or use the manual comparison below.");
      setStatus("failed");
    }
  }, [analyze, router]);

  useEffect(() => {
    if (startAutomatically && !started.current) {
      started.current = true;
      void run();
    }
  }, [run, startAutomatically]);

  return (
    <section className="card" aria-label="Automatic CV comparison">
      {stale && <p>Your CV or job description changed. Recalculate to see a match for the current versions.</p>}
      {status === "pending" && <p role="status">Comparing your CV with the job posting…</p>}
      {status === "failed" && <p role="alert">{error}</p>}
      {status !== "pending" && <button className="button" type="button" onClick={() => {
        setStatus("pending");
        void run();
      }}>{stale ? "Recalculate CV match" : "Analyze CV match"}</button>}
    </section>
  );
}
