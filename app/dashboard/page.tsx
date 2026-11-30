import Link from "next/link";
import { readCv } from "../../lib/cv";
import { copy } from "../../lib/copy";
import { many, one } from "../../lib/db";
import { getStage, type JourneyStage } from "../../lib/journey";
import { requireAccount } from "../../lib/session";
import { readDiagnostic, readReassessments, readTrainingRequirements } from "../../lib/training";
import { hasCoverage } from "../../lib/training-bank";
import { skillLabel } from "../../lib/skill-label";
import "./dashboard.css";

type Prep = { id: string; title: string; version: number; company: string | null };

type JobSummary = {
  prep: Prep;
  stage: JourneyStage;
  score: number | null;
  answered: number;
};

const nextStepReason: Record<number, string> = {
  1: "Save the job description so we can compare it with your CV.",
  2: "Upload your CV so we can compare it with this job.",
  3: "Compare your CV with this job to see which skills it supports.",
  4: "Review the skills this role needs and pick up where you left off.",
  5: "Your revised CV is ready to review and download.",
};

async function summarize(accountId: string, prep: Prep, stage: JourneyStage): Promise<JobSummary> {
  const cv = await readCv(accountId, prep.id);
  const [comparison, diagnostic, attempts] = await Promise.all([
    cv
      ? one<{ score: number }>(
          "SELECT score FROM cv_comparisons WHERE preparation_id = $1 AND cv_version = $2 AND job_version = $3",
          [prep.id, cv.version, prep.version],
        )
      : Promise.resolve(undefined),
    readDiagnostic(accountId, prep.id, prep.version),
    readReassessments(accountId, prep.id, prep.version),
  ]);
  const answered = attempts.filter(({ score }) => score !== null).length + (diagnostic?.submittedAt ? 1 : 0);
  return { prep, stage, score: comparison?.score ?? null, answered };
}

async function loadJobDetails(accountId: string, prep: Prep) {
  const [diagnostic, attempts, required] = await Promise.all([
    readDiagnostic(accountId, prep.id, prep.version),
    readReassessments(accountId, prep.id, prep.version),
    readTrainingRequirements(accountId, prep.id, prep.version),
  ]);
  return { diagnostic, attempts, required };
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="stat">
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
    </div>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const accountId = await requireAccount();
  const profile = await one<{ name: string; career_goal: string }>(
    "SELECT name, career_goal FROM profiles WHERE account_id = $1",
    [accountId],
  );

  const preparations = await many<Prep>(
    `
    SELECT p.id, j.title, j.version, s.company
    FROM preparations p JOIN target_job_versions j ON j.preparation_id = p.id
    LEFT JOIN listing_snapshots s ON s.preparation_id = p.id
    WHERE p.account_id = $1 AND j.version = (
      SELECT MAX(version) FROM target_job_versions WHERE preparation_id = p.id
    )
    ORDER BY p.created_at DESC, p.id
    `,
    [accountId],
  );

  const stages = await Promise.all(preparations.map((prep) => getStage(accountId, prep.id)));
  const summaries = await Promise.all(preparations.map((prep, i) => summarize(accountId, prep, stages[i])));

  // Summary across all of the account's jobs
  const inProgress = summaries.filter(({ stage }) => stage.step < 5).length;
  const ready = summaries.filter(({ stage }) => stage.step === 5).length;
  const totalAnswered = summaries.reduce((sum, { answered }) => sum + answered, 0);

  // The job to continue with: the one picked in the switcher, otherwise the most recent
  const selectedId = (await searchParams).role;
  const selected = summaries.find(({ prep }) => prep.id === selectedId) ?? summaries[0];
  const details = selected ? await loadJobDetails(accountId, selected.prep) : null;
  const scored = details?.attempts.filter(({ score }) => score !== null) ?? [];
  const history = [
    ...(details?.diagnostic?.submittedAt
      ? [{ key: "diagnostic", label: copy.diagnostic, score: details.diagnostic.score, href: `/preparations/${selected?.prep.id}/diagnostic` }]
      : []),
    ...scored.map((attempt, index) => ({
      key: `check-${attempt.sequence}`,
      label: `${copy.reassessment} ${index + 1}`,
      score: attempt.score,
      href: `/preparations/${selected?.prep.id}/reassessment`,
    })),
  ];
  const latestCheck = history.at(-1)?.score ?? null;

  return (
    <main className="candidate-dashboard" id="main-content">
      <header className="candidate-dashboard-heading">
        <div>
          <h1>{profile?.name ? `Hi, ${profile.name}` : "Welcome to CareerPilot"}</h1>
          <p>{profile?.career_goal || "Your target roles, CV evidence, and next steps in one place."}</p>
        </div>
        {profile && <Link className="button" href="/preparations/new">Add a job <span aria-hidden="true">↗</span></Link>}
      </header>

      {selected && details ? (
        <>
          <section className="candidate-dashboard-stats" aria-label="Your progress across all jobs">
            <Stat label="Saved jobs" value={summaries.length} />
            <Stat label="In preparation" value={inProgress} />
            <Stat label="Revised CV ready" value={ready} />
            <Stat label="Skill checks answered" value={totalAnswered} />
          </section>
          <div className="candidate-dashboard-grid">
            <div className="candidate-dashboard-column">
              <section className="candidate-resume" aria-labelledby="continue-heading">
                <p className="candidate-resume-label">Continue preparation</p>
                <h2 id="continue-heading">{selected.prep.title}</h2>
                {selected.prep.company && <p className="candidate-resume-company">{selected.prep.company}</p>}
                <p>{nextStepReason[selected.stage.step]}</p>
                <Link className="candidate-resume-action" href={selected.stage.nextAction.href}>
                  {selected.stage.nextAction.label.replace(/^Next:\s*/u, "")} <span aria-hidden="true">→</span>
                </Link>
              </section>

              <section className="candidate-panel" aria-labelledby="jobs-heading">
                <div className="candidate-panel-heading">
                  <h2 id="jobs-heading">Saved jobs</h2>
                  <Link href="/jobs">Find jobs</Link>
                </div>
                <ul className="candidate-job-list">
                  {summaries.map(({ prep, stage, score }) => (
                    <li key={prep.id}>
                      <Link className="candidate-job-row" href={`/dashboard?role=${encodeURIComponent(prep.id)}`}
                        aria-current={selected.prep.id === prep.id ? "true" : undefined}>
                        <span><strong>{prep.title}</strong>{prep.company && <small>{prep.company}</small>}</span>
                        <span className="candidate-job-status">{stage.name}</span>
                        <span className="candidate-job-score">{score === null ? "No match yet" : `${score}% match`}</span>
                        <span aria-hidden="true">→</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <div className="candidate-dashboard-column">
              <section className="candidate-panel" aria-labelledby="selected-role">
                <div className="candidate-panel-heading"><h2 id="selected-role">Role progress</h2></div>
                <p className="candidate-role-name">{selected.prep.title}</p>
                <dl className="candidate-role-stats">
                  <div><dt>CV match</dt><dd>{selected.score === null ? "Pending" : `${selected.score}%`}</dd></div>
                  <div><dt>Latest skill check</dt><dd>{latestCheck === null ? "Pending" : `${latestCheck}%`}</dd></div>
                </dl>
                <div className="candidate-role-links">
                  <Link href={`/preparations/${selected.prep.id}/setup`}>Job and CV</Link>
                  {selected.stage.step >= 3 && <Link href={`/preparations/${selected.prep.id}/analysis`}>CV match</Link>}
                  {selected.stage.step >= 4 && <Link href={`/preparations/${selected.prep.id}/offer`}>Practice</Link>}
                  {selected.stage.step === 5 && <Link href={`/preparations/${selected.prep.id}/revised-cv`}>Revised CV</Link>}
                </div>
              </section>

              <section className="candidate-panel" aria-labelledby="skills-heading">
                <div className="candidate-panel-heading"><h2 id="skills-heading">Skills for this role</h2></div>
                {details.required.length ? (
                  <ul className="candidate-detail-list">
                    {details.required.map((item) => (
                      <li key={item.id}>
                        <span>{skillLabel(item.title)}</span>
                        <span className={`badge ${hasCoverage(item.title) ? "badge-ok" : "badge-warn"}`}>
                          {hasCoverage(item.title) ? "Practice available" : "No practice yet"}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="candidate-panel-empty">{copy.compareFirstPrompt}</p>}
              </section>

              <section className="candidate-panel" aria-labelledby="history-heading">
                <div className="candidate-panel-heading"><h2 id="history-heading">Skill check history</h2></div>
                {history.length ? (
                  <ul className="candidate-detail-list">
                    {history.map((row) => (
                      <li key={row.key}>
                        <Link href={row.href}>{row.label}</Link>
                        <span className={`badge ${row.score === 100 ? "badge-ok" : "badge-warn"}`}>{row.score === 100 ? "Correct" : "Not correct"}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="candidate-panel-empty">Your completed skill checks will appear here.</p>}
                {selected.stage.step < 5 && <p className="candidate-panel-empty">Two correct checks in a row unlock your revised CV for supported skills.</p>}
              </section>
            </div>
          </div>
        </>
      ) : (
        <section className="candidate-start" aria-labelledby="start-heading">
          <div>
            <h2 id="start-heading">{profile ? "Start with one role" : "Complete your profile"}</h2>
            <p>{profile ? "Bring a job posting you’re interested in. CareerPilot will guide you through matching your CV and preparing for it." : "Add your name and target role so you can start saving preparations."}</p>
            <div className="candidate-start-actions">
              <Link className="button" href={profile ? "/preparations/new" : "/profile"}>{profile ? "Add your first job" : "Set up profile"}</Link>
              {profile && <Link href="/jobs">Browse jobs</Link>}
            </div>
          </div>
          <ol className="candidate-start-steps">
            <li>Add a job posting</li>
            <li>Compare your CV</li>
            <li>Practice the skills you need</li>
          </ol>
        </section>
      )}
    </main>
  );
}
