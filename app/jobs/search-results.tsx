"use client";

import { useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { mergeListings, type BoardResult } from "../../lib/job-sources";
import type { DiscoveredJob, DiscoveryResponse } from "../../lib/tavily-jobs";
import { discoverWebJobs, prepareForListing, prepareFromDiscoveredJob, searchSavedJobs } from "./actions";

function PrepareJobButton({ title }: { title: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="button-secondary" aria-label={`Prepare for ${title}`} disabled={pending}>
      {pending ? "Opening preparation…" : "Prepare for this job"}
    </button>
  );
}

export function SearchResults({ hasConfiguredBoards = false, hasSavedTitles }: {
  hasConfiguredBoards?: boolean;
  hasSavedTitles: boolean;
}) {
  const [discovery, setDiscovery] = useState<DiscoveryResponse | null>(null);
  const [webLocation, setWebLocation] = useState("");
  const [webError, setWebError] = useState("");
  const [webPending, runWeb] = useTransition();

  const [results, setResults] = useState<BoardResult[]>([]);
  const [source, setSource] = useState("");
  const [location, setLocation] = useState("");
  const [boardError, setBoardError] = useState("");
  const [boardPending, runBoards] = useTransition();

  const listings = mergeListings(results).filter(
    (job) =>
      (!source || job.sources.some(({ id }) => id === source)) &&
      job.location.toLowerCase().includes(location.trim().toLowerCase()),
  );

  function searchWeb() {
    setWebError("");
    runWeb(async () => {
      try {
        const response = await discoverWebJobs(webLocation);
        if (response.error) {
          setWebError(response.error);
          return;
        }
        if (response.discovery) {
          setDiscovery(response.discovery);
        }
      } catch {
        setWebError("Web job search could not run. Try again.");
      }
    });
  }

  function searchBoards(retry?: string) {
    setBoardError("");
    runBoards(async () => {
      try {
        const response = await searchSavedJobs(retry);
        if (response.error) setBoardError(response.error);
        if (response.results) {
          const fresh = response.results;
          if (retry) {
            setResults((previous) => previous.map((entry) => (entry.board.id === retry ? fresh[0] : entry)));
          } else {
            setResults(fresh);
            setSource("");
            setLocation("");
          }
        }
      } catch {
        setBoardError("Job search could not run. Try again.");
      }
    });
  }

  async function startFromDiscovered(job: DiscoveredJob) {
    setWebError("");
    const result = await prepareFromDiscoveredJob(job);
    if (result?.error) setWebError(result.error);
  }

  return (
    <>
      <section className="fields" aria-labelledby="web-job-discovery">
        <h3 id="web-job-discovery">Search across job boards</h3>
        <form className="job-web-form" onSubmit={(event) => {
          event.preventDefault();
          if (hasSavedTitles && !webPending) searchWeb();
        }}>
          <label>
            Preferred location (optional)
            <input
              type="text"
              placeholder="e.g. Bengaluru, Remote, Hybrid"
              value={webLocation}
              onChange={(event) => setWebLocation(event.target.value)}
              maxLength={100}
            />
          </label>
          {!hasSavedTitles && <p className="workspace-field-hint">Save a search title to find matching jobs.</p>}
          <button type="submit" className="button" disabled={webPending || !hasSavedTitles}>
            {webPending ? "Searching the web…" : "Find matching jobs"}
          </button>
        </form>
        {!discovery && <p className="workspace-field-hint">Already have a posting? <Link href="/preparations/new">Analyze a job link</Link>.</p>}
        {webError && <p role="alert">{webError}</p>}
        {discovery && (
          <>
            <p role="status">
              {discovery.jobs.length} {discovery.jobs.length === 1 ? "job" : "jobs"} found ·{" "}
              {discovery.cached ? "Loaded from cache" : "Fresh search"} · Checked{" "}
              {new Date(discovery.checkedAt).toLocaleString()} ({discovery.remainingToday} searches left today)
            </p>
            {discovery.jobs.length === 0 ? (
              <p>No matching postings were found. Try broader job titles or a different location.</p>
            ) : (
              <ul className="workspace-job-results">
                {discovery.jobs.map((job) => (
                  <li key={job.url}>
                    <a href={job.url} target="_blank" rel="noopener noreferrer">
                      {job.title}
                    </a>
                    <p className="workspace-job-meta">
                      {job.company} · {job.location} · Source: {job.source}
                    </p>
                    <p>{job.snippet}</p>
                    <form action={() => startFromDiscovered(job)}>
                      <PrepareJobButton title={job.title} />
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      {hasConfiguredBoards && (
        <section className="fields" aria-labelledby="search-listings">
          <h3 id="search-listings">Configured company boards</h3>
          <button type="button" className="button" disabled={boardPending || !hasSavedTitles} onClick={() => searchBoards()}>
            {boardPending ? "Searching…" : "Search company boards"}
          </button>
          {boardError && <p role="alert">{boardError}</p>}
          {results.length > 0 && (
            <>
              <ul aria-label="Board status">
                {results.map((entry) => (
                  <li key={entry.board.id}>
                    <strong>{entry.board.name}</strong>{" "}
                    {"error" in entry ? (
                      <>
                        {entry.error}{" "}
                        <button
                          type="button"
                          className="text-button"
                          disabled={boardPending}
                          onClick={() => searchBoards(entry.board.id)}
                        >
                          Retry {entry.board.name}
                        </button>
                      </>
                    ) : (
                      <>
                        · {entry.jobs.length} matches · Checked {new Date(entry.checkedAt).toLocaleString()}
                      </>
                    )}
                  </li>
                ))}
              </ul>
              <label>
                Source{" "}
                <select value={source} onChange={(event) => setSource(event.target.value)}>
                  <option value="">All boards</option>
                  {results.map(({ board }) => (
                    <option key={board.id} value={board.id}>
                      {board.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Filter by location{" "}
                <input value={location} onChange={(event) => setLocation(event.target.value)} />
              </label>
              <p role="status">{listings.length} listings</p>
              <ul className="workspace-job-results">
                {listings.map((job) => (
                  <li key={job.url}>
                    <a href={job.url} target="_blank" rel="noopener noreferrer">
                      {job.title}
                    </a>
                    <p className="workspace-job-meta">
                      {job.company} · {job.location}
                    </p>
                    <p>Sources: {job.sources.map(({ name }) => name).join(", ")}</p>
                    <form
                      action={async () => {
                        const result = await prepareForListing(job.sources[0].id, job.listingId);
                        if (result?.error) setBoardError(result.error);
                      }}
                    >
                      <PrepareJobButton title={job.title} />
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  );
}
