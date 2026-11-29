import Link from "next/link";
import { readCv } from "../../lib/cv";
import { copy } from "../../lib/copy";
import { many, one } from "../../lib/db";
import { getStage, type JourneyStage } from "../../lib/journey";
import { requireAccount } from "../../lib/session";
import { readDiagnostic, readReassessments, readTrainingRequirements } from "../../lib/training";
import { hasCoverage } from "../../lib/training-bank";
import { skillLabel } from "../../lib/skill-label";

type Prep = { id: string; title: string; version: number };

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
  4: "Practice the skills this job needs. Two correct skill checks in a row unlock your revised CV.",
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
  const cv = await readCv(accountId, prep.id);
  const [comparison, diagnostic, attempts, required] = await Promise.all([
    cv
      ? one<{ score: number }>(
          "SELECT score FROM cv_comparisons WHERE preparation_id = $1 AND cv_version = $2 AND job_version = $3",
          [prep.id, cv.version, prep.version],
        )
      : Promise.resolve(undefined),
    readDiagnostic(accountId, prep.id, prep.version),
    readReassessments(accountId, prep.id, prep.version),
    readTrainingRequirements(accountId, prep.id, prep.version),
  ]);
  return { comparison, diagnostic, attempts, required };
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
  const account = await one<{ email: string }>("SELECT email FROM accounts WHERE id = $1", [accountId]);
  const profile = await one<{ name: string; career_goal: string }>(
    "SELECT name, career_goal FROM profiles WHERE account_id = $1",
    [accountId],
  );

  const preparations = await many<Prep>(
    `
    SELECT p.id, j.title, j.version
    FROM preparations p JOIN target_job_versions j ON j.preparation_id = p.id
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
  const scores = summaries.map(({ score }) => score).filter((value): value is number => value !== null);
  const averageMatch = scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : null;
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

  const gettingStarted = [
    { done: Boolean(profile), label: "Complete your profile", href: "/profile" },
    { done: summaries.length > 0, label: "Add a job you're preparing for", href: "/preparations/new" },
    {
      done: summaries.some(({ stage }) => stage.step >= 3),
      label: "Upload your CV",
      href: summaries[0] ? `/preparations/${summaries[0].prep.id}/setup` : "/preparations/new",
    },
    {
      done: summaries.some(({ stage }) => stage.step >= 4),
      label: "Compare your CV with a job",
      href: summaries[0] ? `/preparations/${summaries[0].prep.id}/analysis` : "/preparations/new",
    },
  ];

  return (
    <main className="page-shell dashboard-page" id="main-content">
      <header className="card dashboard-hero">
        <div>
          <p className="kicker">Dashboard</p>
          <h1>{profile?.name ? `Hi, ${profile.name}` : "Welcome"}</h1>
          <p className="auth-lead">
            {profile?.career_goal ? `Goal: ${profile.career_goal}` : "Add your career goal so we can personalize your preparation."}
          </p>
        </div>
        <div className="account-chip">
          <span className="list-row-meta">Signed in as</span>
          <strong>{account?.email}</strong>
          <Link href="/profile">Edit profile</Link>
        </div>
      </header>

      <section className="stat-grid" aria-label="Your progress across all jobs">
        <Stat label="Jobs in progress" value={inProgress} />
        <Stat label="Ready for revised CV" value={ready} />
        <Stat label="Average CV match" value={averageMatch === null ? "—" : `${averageMatch}%`} />
        <Stat label="Skill checks answered" value={totalAnswered} />
      </section>

      {summaries.length === 0 ? (
        <section className="card" aria-labelledby="start-heading">
          <h2 id="start-heading" className="card-title">Getting started</h2>
          <ul className="list">
            {gettingStarted.map((item) => (
              <li key={item.label} className="list-row">
                <Link href={item.href}>{item.label}</Link>
                <span className={`badge ${item.done ? "badge-ok" : "badge-todo"}`}>{item.done ? "Done" : "To do"}</span>
              </li>
            ))}
          </ul>
          <div className="cluster">
            <Link className="button" href="/preparations/new">{copy.addJobTitle}</Link>
          </div>
        </section>
      ) : (
        <>
          {selected && (
            <section className="card next-card" aria-labelledby="continue-heading">
              <p className="kicker">Continue with</p>
              <h2 id="continue-heading" className="card-title">{selected.prep.title}</h2>
              <p>
                Step {selected.stage.step} of 5: <strong>{selected.stage.name}</strong>. {nextStepReason[selected.stage.step]}
              </p>
              <Link className="button" href={selected.stage.nextAction.href}>{selected.stage.nextAction.label}</Link>
            </section>
          )}

          <section className="card" aria-labelledby="jobs-heading">
            <div className="card-header">
              <h2 id="jobs-heading" className="card-title">Your jobs</h2>
              <Link className="button-secondary" href="/preparations/new">{copy.addJobTitle}</Link>
            </div>
            <div className="job-grid">
              {summaries.map(({ prep, stage, score }) => (
                <article key={prep.id} className={`job-card ${selected?.prep.id === prep.id ? "is-selected" : ""}`}>
                  <h3 className="card-title">{prep.title}</h3>
                  <p className="list-row-meta">Step {stage.step} of 5: {stage.name}</p>
                  <progress className="progress" value={stage.step} max={5} aria-label={`Progress for ${prep.title}`} />
                  <div className="cluster">
                    <span className={`badge ${stage.step === 5 ? "badge-ok" : "badge-todo"}`}>
                      {stage.step === 5 ? copy.readinessMet : copy.inProgress}
                    </span>
                    {score !== null && <span className="badge badge-todo">{score}% match</span>}
                  </div>
                  <Link href={`/dashboard?role=${encodeURIComponent(prep.id)}`}>Open job details</Link>
                </article>
              ))}
            </div>
          </section>

          {selected && details && (
            <>
              <section className="card" aria-labelledby="selected-role">
                <div className="card-header">
                  <div>
                    <p className="kicker">Job details</p>
                    <h2 id="selected-role" className="card-title">{selected.prep.title}</h2>
                  </div>
                  {summaries.length > 1 && (
                    <form method="get" action="/dashboard" className="switch-role">
                      <label>
                        Switch job
                        <select name="role" defaultValue={selected.prep.id}>
                          {summaries.map(({ prep }) => (
                            <option key={prep.id} value={prep.id}>{prep.title}</option>
                          ))}
                        </select>
                      </label>
                      <button className="button-secondary">Show</button>
                    </form>
                  )}
                </div>
                <div className="cluster">
                  <Link href={`/preparations/${selected.prep.id}/setup`}>Edit job and CV</Link>
                  <Link href={`/preparations/${selected.prep.id}/analysis`}>View match</Link>
                  <Link href={`/preparations/${selected.prep.id}/offer`}>View practice</Link>
                </div>
              </section>

              <div className="grid-2">
                <section className="card" aria-labelledby="skills-heading">
                  <h2 id="skills-heading" className="card-title">Skills for this role</h2>
                  {details.required.length ? (
                    <ul className="list">
                      {details.required.map((item) => (
                        <li key={item.id} className="list-row">
                          <span>{skillLabel(item.title)}</span>
                          {hasCoverage(item.title) ? (
                            <span className="badge badge-ok">Practice available</span>
                          ) : (
                            <span className="badge badge-warn">No practice yet</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="list-row-meta">{copy.compareFirstPrompt}</p>
                  )}
                </section>

                <section className="card" aria-labelledby="match-heading">
                  <h2 id="match-heading" className="card-title">{copy.cvFitEstimate}</h2>
                  <dl className="dashboard-scores">
                    <div>
                      <dt>CV match</dt>
                      <dd>{details.comparison ? `${details.comparison.score}%` : "Not compared yet"}</dd>
                    </div>
                    <div>
                      <dt>Skill check</dt>
                      <dd>{scored.length ? `${scored.length} answered` : copy.untested}</dd>
                    </div>
                  </dl>
                </section>
              </div>

              <section className="card" aria-labelledby="history-heading">
                <h2 id="history-heading" className="card-title">Skill checks</h2>
                {history.length ? (
                  <ul className="list">
                    {history.map((row) => (
                      <li key={row.key} className="list-row">
                        <div className="list-row-main"><strong>{row.label}</strong></div>
                        <div className="cluster">
                          <span className={`badge ${row.score === 100 ? "badge-ok" : "badge-warn"}`}>
                            {row.score === 100 ? "Correct" : "Not correct"}
                          </span>
                          <Link href={row.href}>View feedback</Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="list-row-meta">No skill checks yet for this job.</p>
                )}
              </section>

              <section className="card" aria-labelledby="revised-heading">
                <h2 id="revised-heading" className="card-title">Revised CV</h2>
                {selected.stage.step === 5 ? (
                  <Link className="button-secondary" href={`/preparations/${selected.prep.id}/revised-cv`}>Review revised CV</Link>
                ) : (
                  <p className="list-row-meta">Available after two correct skill checks in a row.</p>
                )}
              </section>
            </>
          )}
        </>
      )}

      <section className="card" aria-labelledby="find-jobs-heading">
        <h2 id="find-jobs-heading" className="card-title">Find jobs that match your CV</h2>
        <p className="list-row-meta">Search job opportunities matching your skills and titles.</p>
        <Link className="button-secondary" href="/jobs">Search jobs</Link>
      </section>
    </main>
  );
}
