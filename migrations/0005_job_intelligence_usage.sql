CREATE TABLE IF NOT EXISTS job_intelligence_usage (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('import', 'compare')),
  requests INTEGER NOT NULL CHECK (requests BETWEEN 1 AND 20),
  PRIMARY KEY (account_id, day, operation)
);
