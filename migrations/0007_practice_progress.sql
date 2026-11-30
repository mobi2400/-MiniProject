ALTER TABLE cv_comparisons
  ADD COLUMN IF NOT EXISTS practiced_requirement_ids INTEGER[] NOT NULL DEFAULT '{}';
