-- Clearbot D1 baseline schema (SQLite / Cloudflare D1).
-- This is a NEW target schema. It does not alter or replace the live PostgreSQL schema.
-- Run through Wrangler only in a local D1 database until migration validation is approved.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  data_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(data_json))
);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  source TEXT NOT NULL DEFAULT 'website',
  assigned_to TEXT NOT NULL DEFAULT '',
  follow_up_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  data_json TEXT NOT NULL CHECK (json_valid(data_json))
);
CREATE INDEX IF NOT EXISTS leads_created_at_idx ON leads(created_at DESC);
CREATE INDEX IF NOT EXISTS leads_status_created_at_idx ON leads(status, created_at DESC);
CREATE INDEX IF NOT EXISTS leads_email_idx ON leads(email COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS leads_assigned_to_idx ON leads(assigned_to);

CREATE TABLE IF NOT EXISTS blogs (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  data_json TEXT NOT NULL CHECK (json_valid(data_json))
);
CREATE INDEX IF NOT EXISTS blogs_status_published_idx ON blogs(status, published_at DESC);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  updated_at TEXT,
  data_json TEXT NOT NULL CHECK (json_valid(data_json))
);
CREATE INDEX IF NOT EXISTS projects_status_created_idx ON projects(status, created_at DESC);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT,
  data_json TEXT NOT NULL CHECK (json_valid(data_json))
);

CREATE TABLE IF NOT EXISTS seo_pages (
  id TEXT PRIMARY KEY NOT NULL,
  page_path TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  data_json TEXT NOT NULL CHECK (json_valid(data_json))
);

CREATE TABLE IF NOT EXISTS client_partners (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT,
  data_json TEXT NOT NULL CHECK (json_valid(data_json))
);
CREATE INDEX IF NOT EXISTS client_partners_status_idx ON client_partners(status);

CREATE TABLE IF NOT EXISTS site_images (
  id TEXT PRIMARY KEY NOT NULL,
  slot_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  data_json TEXT NOT NULL CHECK (json_valid(data_json))
);

CREATE TABLE IF NOT EXISTS admin_activity (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT,
  user_email TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  data_json TEXT NOT NULL CHECK (json_valid(data_json))
);
CREATE INDEX IF NOT EXISTS admin_activity_created_idx ON admin_activity(created_at DESC);
CREATE INDEX IF NOT EXISTS admin_activity_entity_idx ON admin_activity(entity, entity_id, created_at DESC);

-- Metadata only. Binary payloads belong in R2, not D1.
CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  size_bytes INTEGER NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  created_at TEXT NOT NULL,
  data_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(data_json))
);

CREATE TABLE IF NOT EXISTS request_rate_limits (
  bucket_key TEXT NOT NULL,
  window_start_ms INTEGER NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 0 CHECK (hit_count >= 0),
  PRIMARY KEY (bucket_key, window_start_ms)
);
CREATE INDEX IF NOT EXISTS request_rate_limits_window_idx ON request_rate_limits(window_start_ms);

-- Compatibility bucket for any collection not yet mapped to a typed domain table.
-- Do not discard rows from the PostgreSQL admin_records table during migration.
CREATE TABLE IF NOT EXISTS legacy_records (
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  data_json TEXT NOT NULL CHECK (json_valid(data_json)),
  PRIMARY KEY (collection, id)
);
CREATE INDEX IF NOT EXISTS legacy_records_collection_created_idx ON legacy_records(collection, created_at DESC);
