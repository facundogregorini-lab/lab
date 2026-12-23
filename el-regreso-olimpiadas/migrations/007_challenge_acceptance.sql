-- Keep the existing game/result status independent from invitation acceptance.
ALTER TABLE er_challenges
 ADD COLUMN IF NOT EXISTS accepted_at timestamptz,
 ADD COLUMN IF NOT EXISTS accepted_by text REFERENCES er_profiles(id),
 ADD COLUMN IF NOT EXISTS acceptance_source text CHECK (acceptance_source IN ('champion','committee','external-confirmation'));

-- One-time capability to deliver an explicitly confirmed, externally registered event.
ALTER TABLE er_activity ADD COLUMN IF NOT EXISTS dispatch_key_hash text;
