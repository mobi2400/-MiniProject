"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { comparisonRetrySeconds, pauseComparisonRetry } from "./comparison-cooldown";

export function AutomaticComparison({ analyze, startAutomatically, stale }: {
  analyze: (useLocal: boolean) => Promise<{ error?: string; retryAfterSeconds?: number }>;
  startAutomatically: boolean;
  stale: boolean;
}) {
  const router = useRouter();
  const started = useRef(false);
  const running = useRef(false);
  const [status, setStatus] = useState<"idle" | "pending" | "failed">(startAutomatically ? "pending" : "idle");
  const [error, setError] = useState("");
  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setStatus("pending");
    setError("");
    try {
      const result = await analyze(comparisonRetrySeconds() > 0);
      if (result.retryAfterSeconds) pauseComparisonRetry(result.retryAfterSeconds);
      if (result.error) {
        setError(result.error);
        setStatus("failed");
        return;
      }
      router.refresh();
    } catch {
      setError("The comparison could not finish. Try again or use the manual comparison below.");
      setStatus("failed");
    } finally {
      running.current = false;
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
      {status !== "pending" && <div className="cluster">
        <button className="button" type="button" onClick={() => void run()}>
          {stale ? "Recalculate CV match" : "Analyze CV match"}
        </button>
        {status === "failed" && <a href="#edit-comparison">Compare manually now</a>}
      </div>}
    </section>
  );
}
