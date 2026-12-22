-- Opt-in subscriptions and a durable event/delivery ledger.
CREATE TABLE IF NOT EXISTS er_push_subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 profile_id text NOT NULL REFERENCES er_profiles(id),
 endpoint text NOT NULL UNIQUE,
 p256dh text NOT NULL,
 auth_key text NOT NULL,
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS er_push_profile ON er_push_subscriptions(profile_id,enabled);
CREATE TABLE IF NOT EXISTS er_activity (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id text NOT NULL REFERENCES er_profiles(id),
 action text NOT NULL,
 title text NOT NULL,
 body text NOT NULL,
 url text NOT NULL DEFAULT '/',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS er_push_deliveries (
 event_id uuid NOT NULL REFERENCES er_activity(id),
 subscription_id uuid NOT NULL REFERENCES er_push_subscriptions(id),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','sent','failed')),
 attempts integer NOT NULL DEFAULT 0,
 next_attempt timestamptz NOT NULL DEFAULT now(),
 attempted_at timestamptz,
 completed_at timestamptz,
 last_status integer,
 PRIMARY KEY(event_id,subscription_id)
);
CREATE INDEX IF NOT EXISTS er_push_pending ON er_push_deliveries(state,next_attempt);
