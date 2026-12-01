import { skillCatalog } from "./ats-keywords";
import type { CvEvidence } from "./cv-text";
import { validateJobAnalysis } from "./job-analysis";

const requiredHeading = /^(?:(?:minimum|basic|required|essential|mandatory) )?(?:requirements|qualifications|skills)$|^what you(?:['’]ll| will) need$/iu;
const preferredHeading = /^(?:(?:preferred|desired|additional|optional) (?:requirements|qualifications|skills)|nice to have|bonus points)$/iu;
const otherHeading = /^(?:responsibilities|key responsibilities|what you(?:['’]ll| will) do|your impact|benefits|about .+|how to apply|equal opportunity.*|compensation.*)$/iu;
const uncertainEvidence = /\b(?:no|not|never|without|beginner|learning|interested in|looking to learn|plan(?:ning)? to learn)\b/iu;

function normalize(text: string) {
  return ` ${text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, " ").trim()} `;
}

function postingRequirements(description: string) {
  const rows = new Map<string, { title: string; required: boolean }>();
  let required: boolean | null = null;
  let inList = false;
  for (const raw of description.split(/\r?\n/u)) {
    const line = raw.trim();
    const heading = line.replace(/^#+\s*/u, "").replace(/^\*\*|\*\*$/gu, "").replace(/:$/u, "").trim();
    if (requiredHeading.test(heading) || preferredHeading.test(heading)) {
      required = requiredHeading.test(heading);
      inList = false;
      continue;
    }
    if (!line) continue;
    const bullet = /^(?:[-*•▪–]|\d+[.)])\s+/u.exec(line);
    if (/^#/u.test(line) || otherHeading.test(heading) || (inList && !bullet)) required = null;
    if (required === null) continue;
    inList ||= Boolean(bullet);
    const title = line.slice(bullet?.[0].length ?? 0).trim();
    const key = normalize(title);
    if (!key.trim() || title.length > 300) continue;
    const mandatory = required && !/\b(?:preferred|nice to have|bonus)\b/iu.test(title);
    if (!rows.has(key) || mandatory) rows.set(key, { title, required: mandatory });
  }
  return [...rows.values()].sort((a, b) => Number(b.required) - Number(a.required)).slice(0, 30);
}

export function compareCvLocally(description: string, evidence: CvEvidence[]) {
  const cvLines = evidence.filter(({ excerpt }) => !uncertainEvidence.test(excerpt))
    .map((source) => ({ source, text: normalize(source.excerpt) }));
  const terms = skillCatalog.map(normalize);
  const items = postingRequirements(description).map(({ title, required }) => {
    const requirement = normalize(title);
    const skills = terms.filter((term) => requirement.includes(term));
    const exact = cvLines.find(({ text }) => text.includes(requirement));
    const related = exact ?? cvLines.find(({ text }) => skills.some((skill) => text.includes(skill)));
    return {
      title,
      required,
      evidence: related ? String(related.source.line) : "",
      partial: Boolean(related && !exact),
      category: skills.length ? "Technical skills" : "Experience",
      explanation: exact ? "A CV line contains the wording of this requirement. Review the line in context."
        : related ? "A CV line mentions a skill from this requirement. Review whether it supports the full qualification."
          : "The wording check did not find a supporting CV line. Review any relevant experience described differently.",
      evidenceQuote: related?.source.excerpt.slice(0, 500) ?? "",
    };
  });
  const report = validateJobAnalysis({ items }, description, evidence);
  return report && { ...report, analysis: { ...report.analysis, method: "local" as const } };
}
