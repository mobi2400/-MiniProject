import { run } from "./db";

export async function reserveJobImport(accountId: string) {
  const used = await run(`
    INSERT INTO job_intelligence_usage (account_id, day, operation, requests)
    VALUES ($1, (NOW() AT TIME ZONE 'UTC')::date, 'import', 1)
    ON CONFLICT (account_id, day, operation) DO UPDATE SET requests = job_intelligence_usage.requests + 1
    WHERE job_intelligence_usage.requests < 20
  `, [accountId]);
  return used === 1;
}
