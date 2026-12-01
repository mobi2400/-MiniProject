import { validateRequirements, type Requirement } from "./cv-fit";
import type { CvEvidence } from "./cv-text";

export const requirementCategories = [
  "Technical skills", "Soft skills", "Projects", "Experience", "Education", "Certifications", "Domain knowledge",
] as const;
type Category = typeof requirementCategories[number];

export type JobAnalysis = {
  method?: "local";
  details: { category: Category; explanation: string; evidenceQuote: string }[];
  responsibilities: string[];
  inferred: { topic: string; source: string }[];
  industry: string;
  location: string;
};

function sourceQuote(value: unknown, source: string, limit = 350): value is string {
  return typeof value === "string" && value.length <= limit && Boolean(value.trim()) && source.includes(value);
}

function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, " ").trim();
}

export function validateJobAnalysis(value: unknown, description: string, evidence: CvEvidence[]): { items: Requirement[]; analysis: JobAnalysis } | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  if (!Array.isArray(candidate.items)) return null;
  const evidenceByLine = new Map(evidence.map(({ line, excerpt }) => [String(line), excerpt]));
  const citedItems = candidate.items.map((item) => {
    const citation: unknown = item?.evidence;
    if (typeof citation !== "string" || !/^\d+(?:,\s*\d+)*$/.test(citation)) return item;
    const lines = citation.split(",").map((line) => line.trim());
    if (!lines.every((line) => evidenceByLine.has(line))) return item;
    const citedLine = lines.find((line) => sourceQuote(item.evidenceQuote, evidenceByLine.get(line) ?? "", 500));
    if (citedLine) return { ...item, evidence: citedLine };
    // Correct a mismatched line number only when the exact quote pinpoints one CV excerpt.
    const matchingEvidence = evidence.filter(({ excerpt }) => sourceQuote(item.evidenceQuote, excerpt, 500));
    return matchingEvidence.length === 1 ? { ...item, evidence: String(matchingEvidence[0].line) } : item;
  });
  const items = validateRequirements(citedItems, evidence.map(({ line }) => line));
  if (!items) return null;

  const seen = new Set<string>();
  const details: JobAnalysis["details"] = [];
  for (const [index, item] of items.entries()) {
    const { category, explanation, evidenceQuote } = citedItems[index] as Record<string, unknown>;
    const key = normalize(item.title);
    const excerpt = evidenceByLine.get(item.evidence);
    if (!key || seen.has(key) || !sourceQuote(item.title, description) ||
      !requirementCategories.includes(category as Category) || typeof explanation !== "string" ||
      !explanation.trim() || explanation.length > 350 ||
      (item.evidence ? !excerpt || !sourceQuote(evidenceQuote, excerpt, 500) : evidenceQuote !== "")) return null;
    seen.add(key);
    details.push({ category: category as Category, explanation: explanation.trim(), evidenceQuote: evidenceQuote as string });
  }

  const { responsibilities, inferred, industry, location } = candidate;
  const confirmedResponsibilities = Array.isArray(responsibilities)
    ? [...new Set(responsibilities.filter((item) => sourceQuote(item, description)))].slice(0, 12)
    : [];
  const suggestions: JobAnalysis["inferred"] = [];
  for (const item of Array.isArray(inferred) ? inferred : []) {
    if (suggestions.length === 6) break;
    if (!item || typeof item !== "object" || typeof item.topic !== "string" || item.topic.length > 200) continue;
    // The provider sometimes calls the supporting passage "quote".
    const source = item.source ?? item.quote;
    const key = normalize(item.topic);
    if (!key || seen.has(key) || !sourceQuote(source, description)) continue;
    seen.add(key);
    suggestions.push({ topic: item.topic.trim(), source });
  }
  return {
    items,
    analysis: {
      details,
      responsibilities: confirmedResponsibilities,
      inferred: suggestions,
      industry: sourceQuote(industry, description, 160) ? industry : "",
      location: sourceQuote(location, description, 160) ? location : "",
    },
  };
}
