-- Official entries made directly by the Committee may have no attached proof.
-- All existing participant uploads keep their original evidence.
ALTER TABLE er_results ADD COLUMN IF NOT EXISTS manual_no_evidence boolean NOT NULL DEFAULT false;
