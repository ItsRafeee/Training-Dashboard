import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

const DB_PATH = process.env.DATABASE_PATH || "./data/training.db";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS whoop_daily (
  date TEXT PRIMARY KEY,
  sleep_score INTEGER,
  sleep_duration_min INTEGER,
  sleep_need_min INTEGER,
  recovery_score INTEGER,
  hrv_ms REAL,
  resting_hr REAL,
  strain REAL,
  raw TEXT
);

CREATE TABLE IF NOT EXISTS strava_activities (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  name TEXT,
  type TEXT,
  distance_m REAL,
  moving_time_s INTEGER,
  avg_pace_s_per_km REAL,
  avg_hr REAL,
  max_hr REAL,
  raw TEXT
);
CREATE INDEX IF NOT EXISTS idx_strava_date ON strava_activities(date);

CREATE TABLE IF NOT EXISTS tp_workouts (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  title TEXT,
  workout_type TEXT,
  is_planned INTEGER NOT NULL DEFAULT 0,
  is_completed INTEGER NOT NULL DEFAULT 0,
  is_key_workout INTEGER NOT NULL DEFAULT 0,
  tss REAL,
  distance_m REAL,
  duration_s INTEGER,
  raw TEXT
);
CREATE INDEX IF NOT EXISTS idx_tp_workouts_date ON tp_workouts(date);

CREATE TABLE IF NOT EXISTS tp_metrics (
  date TEXT PRIMARY KEY,
  ctl REAL,
  atl REAL,
  tsb REAL
);

CREATE TABLE IF NOT EXISTS tp_events (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  name TEXT,
  race_type TEXT
);
CREATE INDEX IF NOT EXISTS idx_tp_events_date ON tp_events(date);
`;

function ensureDir(filePath: string) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function createDb(): Database.Database {
  ensureDir(DB_PATH);
  const instance = new Database(DB_PATH);
  instance.pragma("journal_mode = WAL");
  instance.exec(SCHEMA);
  return instance;
}

declare global {
  var __trainingDb: Database.Database | undefined;
}

export const db = globalThis.__trainingDb ?? createDb();
if (process.env.NODE_ENV !== "production") globalThis.__trainingDb = db;

export type SettingKey =
  | "whoop_access_token"
  | "whoop_refresh_token"
  | "whoop_expires_at"
  | "whoop_connected_at"
  | "whoop_last_error"
  | "strava_access_token"
  | "strava_refresh_token"
  | "strava_expires_at"
  | "strava_athlete_id"
  | "strava_connected_at"
  | "strava_last_error"
  | "tp_cookie"
  | "tp_athlete_id"
  | "tp_cookie_updated_at"
  | "tp_last_error"
  | "last_sync_at";

export function getSetting(key: SettingKey): string | null {
  const row = db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function getSettings(keys: SettingKey[]): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const key of keys) out[key] = getSetting(key);
  return out;
}

export function setSetting(key: SettingKey, value: string | null) {
  if (value === null) {
    db.prepare("DELETE FROM settings WHERE key = ?").run(key);
    return;
  }
  db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(key, value);
}

export function setSettings(values: Partial<Record<SettingKey, string | null>>) {
  for (const [key, value] of Object.entries(values)) {
    setSetting(key as SettingKey, value ?? null);
  }
}
