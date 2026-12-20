-- Add a separate competition category without deleting or rewriting results.
-- NULL remains accepted for compatibility with the previous deployment during rollout.
ALTER TABLE er_disciplines ADD COLUMN IF NOT EXISTS competition_mode text CHECK (competition_mode IN ('record','crown','both'));
UPDATE er_disciplines d
SET competition_mode=CASE
 WHEN direction='match' THEN 'crown'
 WHEN EXISTS(SELECT 1 FROM er_results r WHERE r.discipline_id=d.id AND r.kind='crown') OR EXISTS(SELECT 1 FROM er_challenges c WHERE c.discipline_id=d.id) THEN 'both'
 ELSE 'record'
END
WHERE competition_mode IS NULL;
