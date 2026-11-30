import Link from "next/link";
import { currentAccountId } from "../lib/session";
import "./landing.css";

const steps = [
  { title: "Add a target role", description: "Paste the posting link or job description and select the CV you want to use." },
  { title: "Review your evidence", description: "See what your CV supports, what it partly supports, and what’s missing." },
  { title: "Prepare and revise", description: "Work through suggested resources or skill checks, then improve your CV with evidence you can stand behind." },
] as const;

const questions = [
  ["Which CV files can I use?", "Upload a PDF, Word (.docx), or plain text (.txt) file up to 5 MB. If your PDF is a scan, use a text version."],
  ["Does it work for any job?", "You can compare your CV against any job description. When a posting link can’t be read, paste the description. The current skill checks cover SQL joins and the revised CV unlocks after qualifying checks for a supported role."],
  ["Can I prepare for more than one job?", "Yes. Each role keeps its own CV match, practice record, and revised CV. Switch between roles in your dashboard."],
  ["How is my CV used?", "When you request an AI match, the job description and relevant CV excerpts go to Groq. You can delete a preparation and its saved CV, comparisons, and practice results."],
  ["Is it free?", "CareerPilot is free during the pilot."],
] as const;

export default async function Home() {
  const signedIn = Boolean(await currentAccountId());
  const startUrl = signedIn ? "/dashboard" : "/account?mode=register";
  const startLabel = signedIn ? "Open my workspace" : "Start preparing";

  return (
    <div className="career-landing">
      <header className="landing-nav landing-width">
        <Link href="/" className="landing-brand"><span aria-hidden="true">↗</span>CareerPilot</Link>
        <nav aria-label="Main navigation">
          <Link href="#how-it-works" prefetch={false}>How it works</Link>
          <Link href="#faq" prefetch={false}>FAQ</Link>
          {!signedIn && <Link href="/account">Sign in</Link>}
          <Link className="landing-button landing-button-dark" href={startUrl}>{startLabel} <span aria-hidden="true">↗</span></Link>
        </nav>
      </header>

      <main id="main-content">
        <section className="landing-hero">
          <div className="landing-width landing-hero-grid">
            <div className="landing-hero-copy">
              <p className="landing-audience">For students and early-career candidates</p>
              <h1>See where your CV fits.<br /> <em>Know what to work on.</em></h1>
              <p>Bring a job posting and your CV. Get a match backed by your experience and a practical plan for the skills you still need.</p>
              <div className="landing-actions">
                <Link className="landing-button" href={startUrl}>{startLabel} <span aria-hidden="true">↗</span></Link>
                <Link href="#how-it-works" prefetch={false}>See how it works <span aria-hidden="true">↓</span></Link>
              </div>
            </div>

            <aside className="landing-example" aria-labelledby="landing-example-title">
              <div className="landing-example-title">
                <div>
                  <p>Sample CV match</p>
                  <h2 id="landing-example-title">Reporting Analyst Intern</h2>
                </div>
                <span className="landing-example-score">60<span>%</span></span>
              </div>
              <progress value={60} max={100} aria-label="Sample CV match, 60 percent" />
              <dl>
                <div><dt>Supported</dt><dd>Built reports using SQL joins</dd></div>
                <div><dt>Partial evidence</dt><dd>Present findings with dashboards</dd></div>
                <div><dt>No evidence yet</dt><dd>Validate data before reporting</dd></div>
              </dl>
              <div className="landing-example-next">
                <span aria-hidden="true">→</span>
                <p><strong>Practice next</strong> Reconcile report totals against the original data.</p>
              </div>
            </aside>
          </div>
        </section>

        <section className="landing-width landing-workflow" id="how-it-works" aria-labelledby="landing-workflow-title">
          <h2 id="landing-workflow-title">From posting to preparation plan</h2>
          <ol className="landing-steps">
            {steps.map(({ title, description }) => <li key={title}><h3>{title}</h3><p>{description}</p></li>)}
          </ol>
        </section>

        <section className="landing-width landing-faq" id="faq" aria-labelledby="landing-faq-title">
          <div><h2 id="landing-faq-title">Before you start</h2><p>What to bring, and what you can expect from your preparation.</p></div>
          <div>{questions.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
        </section>

        <section className="landing-width landing-cta">
          <div><h2>Start with the job you want next.</h2><p>Use a posting you’re considering or find one from your workspace.</p></div>
          <Link className="landing-button landing-button-dark" href={startUrl}>{startLabel} <span aria-hidden="true">↗</span></Link>
        </section>
      </main>
      <footer className="landing-width landing-footer">CareerPilot</footer>
    </div>
  );
}
