-- Google sign-in: Google accounts have no password, and are matched by Google's stable subject id.
-- Existing password accounts keep their hash and are not changed.
ALTER TABLE accounts ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS google_sub TEXT UNIQUE;
