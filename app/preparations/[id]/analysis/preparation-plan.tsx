import { buildPreparationPlan } from "../../../../lib/preparation-plan";
import type { Requirement } from "../../../../lib/cv-fit";
import Link from "next/link";

export function PreparationPlan({ items, practiceHref }: { items: Requirement[]; practiceHref: string }) {
  const { actions, projects, hypotheticalScore, simulatedTopics } = buildPreparationPlan(items);
  const cards = actions.map(({ item, qualification, resource }) => (
    <li key={item.id}>
      <h3>{item.title}</h3>
      <p className="comparison-plan-meta">{item.required ? "Required" : "Preferred"} · {item.partial ? "Partial CV evidence" : "No CV evidence found"}</p>
      {qualification ? (
        <p>Check whether you meet this qualification or whether the employer accepts an equivalent. If you already meet it, add the relevant verifiable detail to your CV.</p>
      ) : (
        <>
          {resource ? (
            <>
              <p><a href={resource.url} target="_blank" rel="noopener noreferrer">{resource.label}</a></p>
              <details>
                <summary>Practice {resource.topic}</summary>
                <p>{resource.task}</p>
              </details>
            </>
          ) : <p>Choose a task you can complete and explain. No curated resource is available for this topic.</p>}
        </>
      )}
    </li>
  ));
  return (
    <section className="card stack comparison-resources" aria-labelledby="preparation-plan-heading">
      <h2 className="card-title" id="preparation-plan-heading">Your preparation plan</h2>
      {actions.length === 0 ? <p>Your CV shows evidence for every reviewed requirement. Go to Skill practice to see which requirements you can review or mark complete.</p> : (
        <>
          <p>Start with the first gap. Open a resource or try the practice task for that requirement.</p>
          <ol className="comparison-plan">
            {cards.slice(0, 3)}
          </ol>
          {cards.length > 3 && <details>
            <summary>Show {cards.length - 3} more preparation tasks</summary>
            <ol className="comparison-plan">{cards.slice(3)}</ol>
          </details>}
        </>
      )}
      <div><Link className="button-secondary" href={practiceHref}>Go to skill practice</Link></div>
      {actions.some(({ qualification }) => !qualification) && <p>If you already have relevant experience, add an example that explains your contribution and its outcome.</p>}
      {projects.length > 0 && (
        <>
          <h3>Portfolio projects</h3>
          <ul className="list">
            {projects.map(({ title, topics, requirements, deliverables, tools, steps }) => (
              <li key={title} className="list-row">
                <details>
                  <summary>{title}</summary>
                  <p><strong>Requirements addressed</strong> {requirements.join(", ")}</p>
                  <p><strong>Skills to demonstrate</strong> {[...topics].join(", ")}</p>
                  <p><strong>Tools</strong> {[...tools].join(", ")}</p>
                  <strong>Steps</strong>
                  <ol>{[...steps].map((step) => <li key={step}>{step}</li>)}</ol>
                  <strong>What to publish</strong>
                  <ul>{[...deliverables].map((deliverable) => <li key={deliverable}>{deliverable}</li>)}</ul>
                  <p><strong>CV bullet template after completion</strong> Built the {title.toLowerCase()} with {[...tools].join(", ")} to [your objective]. Verified [your result] using [your checks].</p>
                </details>
              </li>
            ))}
          </ul>
          <p>Add completed work to your CV with the tools you used, your contribution, and the result you can show.</p>
        </>
      )}
      {hypotheticalScore !== null && <details>
        <summary>Explore a possible score improvement</summary>
        <p><strong>Hypothetical match {hypotheticalScore}%</strong> if your CV demonstrates these required skills in full.</p>
        <ul>{simulatedTopics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
        <p>Your current match score updates after you add supporting evidence and compare again.</p>
      </details>}
      <details>
        <summary>Before you apply</summary>
        <ul>
          <li>Check the posting is still open and confirm any required qualifications.</li>
          <li>Lead with the experience and projects that address the role’s most important requirements.</li>
          <li>Review the CV for accurate claims, clear dates, and readable section headings.</li>
        </ul>
      </details>
    </section>
  );
}
