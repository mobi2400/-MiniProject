import { randomUUID } from "node:crypto";
import { one, run } from "./db";
import type { CvEvidence } from "./cv-text";
import type { CvFormat } from "./cv-extract";

export async function saveCvCorrection(
  accountId: string,
  preparationId: string,
  version: number,
  evidence: CvEvidence[],
): Promise<boolean> {
  const count = await run(
    `
    INSERT INTO cv_versions (id, preparation_id, version, filename, source, evidence_json, format, uploaded_at)
    SELECT $1, c.preparation_id, c.version + 1, c.filename, c.source, $2, c.format, c.uploaded_at
    FROM cv_versions c JOIN preparations p ON p.id = c.preparation_id
    WHERE p.id = $3 AND p.account_id = $4 AND c.version = $5
      AND c.version = (SELECT MAX(version) FROM cv_versions WHERE preparation_id = p.id)
    `,
    [randomUUID(), JSON.stringify(evidence), preparationId, accountId, version],
  );
  return count === 1;
}

export async function saveCv(
  accountId: string,
  preparationId: string,
  filename: string,
  bytes: Uint8Array,
  evidence: CvEvidence[],
  format: CvFormat = "txt",
): Promise<boolean> {
  const count = await run(
    `
    INSERT INTO cv_versions (id, preparation_id, version, filename, source, evidence_json, format, uploaded_at)
    SELECT $1, p.id, COALESCE((SELECT MAX(version) FROM cv_versions WHERE preparation_id = p.id), 0) + 1, $2, $3, $4, $5, $8
    FROM preparations p WHERE p.id = $6 AND p.account_id = $7
    `,
    [randomUUID(), filename, Buffer.from(bytes), JSON.stringify(evidence), format, preparationId, accountId, Date.now()],
  );
  return count === 1;
}

export async function readCv(
  accountId: string,
  preparationId: string,
): Promise<{ filename: string; version: number; evidence: CvEvidence[]; format: CvFormat } | undefined> {
  const row = await one<{ filename: string; version: number; evidence_json: string; format: CvFormat }>(
    `
    SELECT c.filename, c.version, c.evidence_json, COALESCE(c.format, 'txt') as format
    FROM cv_versions c JOIN preparations p ON p.id = c.preparation_id
    WHERE p.id = $1 AND p.account_id = $2 ORDER BY c.version DESC LIMIT 1
    `,
    [preparationId, accountId],
  );
  return row
    ? {
        filename: row.filename,
        version: row.version,
        evidence: JSON.parse(row.evidence_json) as CvEvidence[],
        format: (row.format as CvFormat) || "txt",
      }
    : undefined;
}
