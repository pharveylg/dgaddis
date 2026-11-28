-- PostgreSQL Schema for Option A Family Site
-- Note: The application also creates these tables automatically on startup when DATABASE_URL is set.

CREATE TABLE IF NOT EXISTS site_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS relatives (
  id SERIAL PRIMARY KEY,
  household_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL,
  connection TEXT NOT NULL DEFAULT '',
  attendance TEXT NOT NULL DEFAULT 'attending',
  party_size INTEGER NOT NULL DEFAULT 1,
  lodging_preference TEXT NOT NULL DEFAULT '',
  dietary_notes TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
