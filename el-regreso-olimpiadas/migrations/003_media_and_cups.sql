-- Additive migration: legacy photos and results are untouched.
CREATE TABLE IF NOT EXISTS er_video_uploads (
 owner_id text PRIMARY KEY REFERENCES er_profiles(id),
 id uuid NOT NULL UNIQUE,
 mime text NOT NULL CHECK(mime IN ('video/mp4','video/quicktime','video/webm')),
 total integer NOT NULL CHECK(total BETWEEN 12 AND 20000000),
 bytes bytea NOT NULL DEFAULT ''::bytea CHECK(octet_length(bytes)<=20000000),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS er_result_videos (
 result_id uuid PRIMARY KEY REFERENCES er_results(id),
 mime text NOT NULL CHECK(mime IN ('video/mp4','video/quicktime','video/webm')),
 bytes bytea NOT NULL CHECK(octet_length(bytes) BETWEEN 12 AND 20000000)
);
CREATE TABLE IF NOT EXISTS er_result_members (
 result_id uuid NOT NULL REFERENCES er_results(id),
 profile_id text NOT NULL REFERENCES er_profiles(id),
 PRIMARY KEY(result_id,profile_id)
);
INSERT INTO er_disciplines(name,icon,metric,unit,direction,stopwatch,competition_mode) VALUES
 ('Tenis - Copa El Regreso','🎾','Últimos campeones','','match',false,'crown'),
 ('Sapo','🐸','Último ganador','','match',false,'crown'),
 ('Metegol','⚽','Último ganador','','match',false,'crown'),
 ('Pool','🎱','Último ganador','','match',false,'crown'),
 ('Scalextric','🏎️','Último ganador','','match',false,'crown'),
 ('Arco y flecha','🏹','Último ganador','','match',false,'crown'),
 ('Tiro al blanco','🎯','Último ganador','','match',false,'crown')
ON CONFLICT(name) DO NOTHING;
