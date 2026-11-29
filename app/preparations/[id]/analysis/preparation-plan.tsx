import { buildPreparationPlan } from "../../../../lib/preparation-plan";
import type { Requirement } from "../../../../lib/cv-fit";

export function PreparationPlan({ items }: { items: Requirement[] }) {
  const { actions, projects } = buildPreparationPlan(items);
  return (
    <section className="card stack" aria-labelledby="preparation-plan-heading">
      <h2 className="card-title" id="preparation-plan-heading">Your preparation plan</h2>
      {actions.length === 0 ? <p>Your CV shows evidence for every reviewed requirement.</p> : (
        <ol className="stack">
          {actions.map(({ item, qualification, resource }) => (
            <li key={item.id}>
              <h3>{item.title}</h3>
              <p>{item.required ? "Required" : "Preferred"} · {item.partial ? "Partial CV evidence" : "No CV evidence found"}</p>
              {qualification ? (
                <p>Check whether you meet this qualification or whether the employer accepts an equivalent. If you already meet it, add the relevant verifiable detail to your CV.</p>
              ) : (
                <>
                  <p><strong>If you already have experience</strong> Add a specific example with your contribution and its outcome.</p>
                  {resource ? (
                    <>
                      <p><strong>Learn {resource.topic}</strong> · <a href={resource.url} target="_blank" rel="noopener noreferrer">{resource.label}</a></p>
                      <p><strong>Practice</strong> {resource.task}</p>
                    </>
                  ) : <p><strong>If you need practice</strong> Use this requirement to choose one task you can complete and explain. A curated resource is unavailable for this topic.</p>}
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      {projects.length > 0 && (
        <>
          <h3>Portfolio projects</h3>
          <ul className="list">
            {projects.map(({ title, topics, requirements, deliverables }) => (
              <li key={title} className="list-row">
                <strong>{title}</strong>
                <p>{[...topics].join(" · ")}</p>
                <p><strong>Requirements addressed</strong> {requirements.join(", ")}</p>
                {[...deliverables].map((deliverable) => <p key={deliverable}>{deliverable}</p>)}
              </li>
            ))}
          </ul>
          <p>Add completed work to your CV with the tools you used, your contribution, and the result you can show.</p>
        </>
      )}
    </section>
  );
}
