import { db } from "@/lib/db";
import type {
  LastSession,
  StravaActivity,
  TpMetric,
  TpWorkout,
  UpcomingKeyItem,
  WhoopDaily,
} from "@/lib/types";

export function getWhoopRange(start: string, end: string): WhoopDaily[] {
  return db
    .prepare(
      `SELECT date, sleep_score, sleep_duration_min, sleep_need_min, recovery_score, hrv_ms, resting_hr, strain
       FROM whoop_daily WHERE date BETWEEN ? AND ? ORDER BY date ASC`
    )
    .all(start, end) as WhoopDaily[];
}

export function getStravaRange(start: string, end: string): StravaActivity[] {
  return db
    .prepare(
      `SELECT id, date, name, type, distance_m, moving_time_s, avg_pace_s_per_km, avg_hr, max_hr
       FROM strava_activities WHERE date BETWEEN ? AND ? ORDER BY date ASC`
    )
    .all(start, end) as StravaActivity[];
}

export function getTpWorkoutsRange(start: string, end: string): TpWorkout[] {
  return db
    .prepare(
      `SELECT id, date, title, workout_type, is_planned, is_completed, is_key_workout, tss, distance_m, duration_s
       FROM tp_workouts WHERE date BETWEEN ? AND ? ORDER BY date ASC`
    )
    .all(start, end) as TpWorkout[];
}

export function getMetricsRange(start: string, end: string): TpMetric[] {
  return db
    .prepare(`SELECT date, ctl, atl, tsb FROM tp_metrics WHERE date BETWEEN ? AND ? ORDER BY date ASC`)
    .all(start, end) as TpMetric[];
}

export function getLatestMetric(): TpMetric | null {
  return (
    (db.prepare(`SELECT date, ctl, atl, tsb FROM tp_metrics ORDER BY date DESC LIMIT 1`).get() as
      | TpMetric
      | undefined) ?? null
  );
}

export function getLastSession(): LastSession | null {
  const activity = db
    .prepare(
      `SELECT date, name, type, distance_m, moving_time_s FROM strava_activities ORDER BY date DESC LIMIT 1`
    )
    .get() as
    | { date: string; name: string | null; type: string | null; distance_m: number | null; moving_time_s: number | null }
    | undefined;

  const workout = db
    .prepare(
      `SELECT date, title, workout_type, distance_m, duration_s, tss FROM tp_workouts WHERE is_completed = 1 ORDER BY date DESC LIMIT 1`
    )
    .get() as
    | { date: string; title: string | null; workout_type: string | null; distance_m: number | null; duration_s: number | null; tss: number | null }
    | undefined;

  if (!activity && !workout) return null;
  if (activity && (!workout || activity.date >= workout.date)) {
    return {
      date: activity.date,
      title: activity.name ?? "Séance",
      type: activity.type,
      source: "strava",
      distance_m: activity.distance_m,
      duration_s: activity.moving_time_s,
      tss: null,
    };
  }
  return {
    date: workout!.date,
    title: workout!.title ?? "Séance",
    type: workout!.workout_type,
    source: "trainingpeaks",
    distance_m: workout!.distance_m,
    duration_s: workout!.duration_s,
    tss: workout!.tss,
  };
}

/** Next upcoming key quality session or race from the TrainingPeaks calendar, if any. */
export function getNextKeyEvent(fromDate: string): UpcomingKeyItem | null {
  const row = db
    .prepare(
      `SELECT date, title FROM tp_workouts
       WHERE is_key_workout = 1 AND is_planned = 1 AND date >= ?
       ORDER BY date ASC LIMIT 1`
    )
    .get(fromDate) as { date: string; title: string | null } | undefined;
  if (!row) return null;
  return { kind: "workout", date: row.date, name: row.title ?? "Séance clé" };
}
