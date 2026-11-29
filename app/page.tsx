import Link from "next/link";

const steps = [
  {
    title: "Add a job",
    body: "Paste the job description you're preparing for, or save one from job search.",
  },
  {
    title: "Compare your CV",
    body: "See which requirements your experience supports, and where your CV needs clearer evidence.",
  },
  {
    title: "Practice weak skills",
    body: "Answer short skill checks with instant feedback until you pass two in a row.",
  },
  {
    title: "Get a revised CV",
    body: "Download a revised CV that highlights experience you have actually done.",
  },
] as const;

export default function Home() {
  return (
    <>
      <a className="skip" href="#main-content">Skip to content</a>
      <header className="shell header">
        <Link className="brand" href="/">CareerPilot</Link>
        <nav className="header-links" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#faq">FAQ</a>
          <Link href="/account">Sign in</Link>
          <Link className="button header-cta" href="/account?mode=register">Start free</Link>
        </nav>
      </header>

      <main id="main-content">
        <section className="shell hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="label">CareerPilot for students and job seekers</p>
            <h1 id="hero-title">Find the gap between your CV and the job, then close it.</h1>
            <p className="intro">
              Paste a job description and upload your CV. CareerPilot shows which requirements your
              experience already supports, helps you practice what&apos;s missing, and builds a revised
              CV from experience you can prove.
            </p>

            <ol className="journey-chips" aria-label="How CareerPilot works">
              {steps.map((step, index) => (
                <li key={step.title}>
                  <span className="chip-number">{index + 1}</span>
                  {step.title}
                </li>
              ))}
            </ol>

            <div className="hero-actions">
              <Link className="button" href="/account?mode=register">Create free account</Link>
              <Link className="button button-secondary" href="/account">Sign in</Link>
            </div>

            <aside className="need-card" aria-labelledby="need-title">
              <h2 id="need-title">What you&apos;ll need</h2>
              <ul>
                <li>A job description you want to apply for</li>
                <li>Your CV as a PDF, Word file, or .txt file</li>
              </ul>
              <p className="need-note">Free during the pilot. No credit card needed.</p>
            </aside>
          </div>

          <aside className="example" aria-labelledby="example-title">
            <p className="label">Example</p>
            <h2 id="example-title">Reporting Analyst Intern</h2>
            <dl>
              <div>
                <dt>The job asks for</dt>
                <dd>Build reports using SQL joins</dd>
              </div>
              <div>
                <dt>Your CV shows</dt>
                <dd>Database project with grouped reports</dd>
              </div>
              <div>
                <dt>Practice next</dt>
                <dd>Keep categories with no sales in a report</dd>
              </div>
            </dl>
            <div className="example-foot">
              <div className="example-score">
                <span>Example match</span>
                <strong>2 of 3 requirements covered</strong>
              </div>
              <progress className="progress" value={67} max={100} aria-label="Example match, 2 of 3 requirements covered" />
              <p>Each result links to the line in your CV that supports it, so you can see why.</p>
            </div>
          </aside>
        </section>

        <section className="workflow" id="how-it-works" aria-labelledby="workflow-title">
          <div className="shell">
            <p className="label">How it works</p>
            <h2 id="workflow-title">From job description to revised CV</h2>
            <ol className="how-grid">
              {steps.map((step, index) => (
                <li key={step.title} className="step-card">
                  <span className="step-num" aria-hidden="true">{index + 1}</span>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="band" id="who" aria-labelledby="who-title">
          <div className="shell">
            <p className="label">Who it&apos;s for</p>
            <h2 id="who-title">Built for the moment you need to prove you fit.</h2>
            <div className="audience-grid">
              <article className="audience-card">
                <h3>Final-year students</h3>
                <p>Turn coursework and projects into evidence that matches the graduate roles you are applying for.</p>
              </article>
              <article className="audience-card">
                <h3>Internship seekers</h3>
                <p>See which internship requirements your experience already covers, and which ones to practice first.</p>
              </article>
              <article className="audience-card">
                <h3>Job changers</h3>
                <p>Compare your current CV with a new role and close the gaps before you apply.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="workflow-tint" id="features" aria-labelledby="features-title">
          <div className="shell">
            <p className="label">What you get</p>
            <h2 id="features-title">Four tools, one clear picture of your readiness.</h2>
            <div className="feature-grid">
              <article className="feature-card">
                <span className="feature-tag">Match</span>
                <h3>A CV match report</h3>
                <p>See which requirements your CV supports, partly supports, or does not mention, with the exact CV line behind each result.</p>
              </article>
              <article className="feature-card">
                <span className="feature-tag">Practice</span>
                <h3>Skill checks with feedback</h3>
                <p>Short questions for the skills a job needs. Every answer comes with an explanation of what was right and why.</p>
              </article>
              <article className="feature-card">
                <span className="feature-tag">Deliver</span>
                <h3>A revised CV</h3>
                <p>A text download that highlights the experience lines you choose. It only uses lines already in your CV.</p>
              </article>
              <article className="feature-card">
                <span className="feature-tag">Find</span>
                <h3>Job search from your titles</h3>
                <p>Search listings by the job titles saved from your CV, then open a posting to start a new preparation.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="band" id="sample" aria-labelledby="sample-title">
          <div className="shell sample-layout">
            <div>
              <p className="label">A sample match</p>
              <h2 id="sample-title">Every result points to a line in your CV.</h2>
              <p className="section-lead">
                This is an illustration, not your data. Each requirement is sorted into one of three groups,
                so you know exactly what to fix before you apply.
              </p>
            </div>
            <div className="demo-card" aria-label="Sample match report">
              <div className="demo-group">
                <h3><span className="badge badge-ok">Supported</span> Build reports using SQL joins</h3>
                <p>From your CV: &ldquo;Database project with grouped reports&rdquo;</p>
              </div>
              <div className="demo-group">
                <h3><span className="badge badge-warn">Partly supported</span> Dashboards for business teams</h3>
                <p>Your CV mentions reporting, but no dashboard work. Add one line with the tool and the audience.</p>
              </div>
              <div className="demo-group">
                <h3><span className="badge badge-todo">Not found</span> Stakeholder presentations</h3>
                <p>No matching line in your CV yet. Add it only if it is true.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="workflow-tint" id="trust" aria-labelledby="trust-title">
          <div className="shell">
            <p className="label">Your data and your say</p>
            <h2 id="trust-title">You stay in control of your CV.</h2>
            <div className="trust-grid">
              <article className="trust-item">
                <h3>Only your experience</h3>
                <p>Revised CV lines come from your uploaded CV. Skills you add are ones you confirm yourself.</p>
              </article>
              <article className="trust-item">
                <h3>AI runs when you ask</h3>
                <p>AI drafts for a comparison start only when you press the button. Your CV is not sent anywhere in the background.</p>
              </article>
              <article className="trust-item">
                <h3>Delete it any time</h3>
                <p>Deleting a preparation removes its CV, comparisons, and practice results from the app.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="band faq" id="faq" aria-labelledby="faq-title">
          <div className="shell faq-inner">
            <p className="label">FAQ</p>
            <h2 id="faq-title">Questions before you start</h2>
            <details>
              <summary>Which CV file types can I upload?</summary>
              <p>PDF, Word (.docx), or plain text (.txt), up to 5 MB. Use a text version if your PDF is a scan.</p>
            </details>
            <details>
              <summary>Does it work for any job?</summary>
              <p>
                Comparisons and job search work for any job description. Skill checks currently cover SQL joins only.
                For now, a revised CV is available only when every required skill of the job is covered by practice.
              </p>
            </details>
            <details>
              <summary>Is it free?</summary>
              <p>Yes, during the pilot. Pricing will be announced before any paid plan starts.</p>
            </details>
            <details>
              <summary>Can I use CareerPilot for more than one job?</summary>
              <p>Yes. Each job gets its own comparison, practice record, and revised CV, and you can switch between them from the dashboard.</p>
            </details>
          </div>
        </section>

        <section className="shell cta-band" aria-labelledby="cta-title">
          <div>
            <h2 id="cta-title">Start with the job you want next.</h2>
            <p>Create an account in under a minute and add your first job.</p>
          </div>
          <Link className="button" href="/account?mode=register">Create free account</Link>
        </section>
      </main>

      <footer className="shell footer">CareerPilot · Career preparation for students and job seekers</footer>
    </>
  );
}
