import type { Requirement } from "./cv-fit";

const resources = [
  {
    topic: "SQL joins", match: /\bjoin(?:s|ing)?\b.*\b(?:sql|table|dataset)s?\b|\b(?:sql|postgresql)\b.*\bjoin(?:s|ing)?\b|\b(?:left|inner|outer) join\b/iu,
    label: "PostgreSQL tutorial on joins", url: "https://www.postgresql.org/docs/current/tutorial-join.html",
    task: "Join customers and orders with INNER JOIN and LEFT JOIN. Write a sales report that includes customers with zero orders and explain the difference between the results.",
    project: "Customer sales and retention report", deliverable: "SQL queries, sample tables, and a README explaining the join choices and checks.",
  },
  {
    topic: "SQL querying", match: /\b(?:sql|postgresql)\b/iu,
    label: "PostgreSQL SQL tutorial", url: "https://www.postgresql.org/docs/current/tutorial-sql.html",
    task: "Load a sample orders table and write filters, aggregate queries, and checks for duplicate and missing values.",
    project: "Customer sales and retention report", deliverable: "SQL queries, a small dataset, and a summary of the resulting metrics and data checks.",
  },
  {
    topic: "Python and pandas", match: /\b(?:python|pandas)\b/iu,
    label: "pandas introductory tutorials", url: "https://pandas.pydata.org/docs/getting_started/intro_tutorials/index.html",
    task: "Load an unfamiliar CSV, document missing values, and produce a grouped summary with one chart.",
    project: "Reproducible data-cleaning notebook", deliverable: "A notebook, sample dataset, tests or checks for expected output, and a README describing the result.",
  },
  {
    topic: "Power BI dashboards", match: /\bpower\s*bi\b/iu,
    label: "Microsoft Learn Power BI training", url: "https://learn.microsoft.com/en-us/training/powerplatform/power-bi/",
    task: "Build a dashboard over two related tables with a time filter and two measures. Verify the displayed totals against the source data.",
    project: "Customer sales and retention report", deliverable: "A dashboard, metric definitions, sample data, and screenshots that explain the filters.",
  },
  {
    topic: "Building React interfaces", match: /\breact(?:\.js|js)?\b/iu,
    label: "React Learn", url: "https://react.dev/learn",
    task: "Build a filterable list with a form and show loading, empty, and error states for the data.",
    project: "Accessible data browser", deliverable: "Source code, a runnable demo, and screenshots showing loading, empty, and error states.",
  },
  {
    topic: "Version control with Git", match: /\bgit\b/iu,
    label: "Pro Git book", url: "https://git-scm.com/book/en/v2",
    task: "Create a feature branch, make two focused commits, and open a pull request summarizing the changes and tests.",
    project: "Reviewed feature contribution", deliverable: "A repository with a documented branch, commits, and pull request.",
  },
];

const qualifications = /\b(?:degree|bachelor'?s?|master'?s?|phd|diploma|certifications?|licensed|work authori[sz]ation|security clearance|(?:years?|months?)\s+(?:of\s+)?(?:\w+\s+){0,3}experience)\b/iu;

export function buildPreparationPlan(items: Requirement[]) {
  const gaps = items.filter(({ evidence, partial }) => !evidence || partial)
    .sort((a, b) => Number(b.required) - Number(a.required));
  const projects = new Map<string, { title: string; topics: Set<string>; requirements: string[]; deliverables: Set<string> }>();
  const actions = gaps.map((item) => {
    const qualification = qualifications.test(item.title);
    const resource = qualification ? undefined : resources.find(({ match }) => match.test(item.title));
    if (resource) {
      const project = projects.get(resource.project) ?? {
        title: resource.project, topics: new Set<string>(), requirements: [], deliverables: new Set<string>(),
      };
      project.topics.add(resource.topic);
      project.requirements.push(item.title);
      project.deliverables.add(resource.deliverable);
      projects.set(resource.project, project);
    }
    return { item, qualification, resource };
  });
  return {
    actions,
    projects: [...projects.values()].sort((a, b) => b.requirements.length - a.requirements.length).slice(0, 3),
  };
}
