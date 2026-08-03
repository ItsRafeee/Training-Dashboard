import { today, daysAgoIso } from "@/lib/date";
import { getWhoopRange, getStravaRange, getTpWorkoutsRange, getMetricsRange } from "@/lib/queries";
import type { LastSession } from "@/lib/types";

export type HistorySession = LastSession;

export type HistoryPoint = {
  date: string;
  recovery_score: number | null;
  sleep_score: number | null;
  strain: number | null;
  ctl: number | null;
  atl: number | null;
  tsb: number | null;
};

export type HistoryData = {
  days: number;
  sessions: HistorySession[];
  series: HistoryPoint[];
};

export function getHistoryData(days = 30): HistoryData {
  const end = today();
  const start = daysAgoIso(days);

  const whoop = getWhoopRange(start, end);
  const activities = getStravaRange(start, end);
  const workouts = getTpWorkoutsRange(start, end).filter((w) => w.is_completed);
  const metrics = getMetricsRange(start, end);

  const sessions: HistorySession[] = [
    ...activities.map((a) => ({
      date: a.date,
      title: a.name ?? "Séance",
      type: a.type,
      source: "strava" as const,
      distance_m: a.distance_m,
      duration_s: a.moving_time_s,
      tss: null,
    })),
    ...workouts.map((w) => ({
      date: w.date,
      title: w.title ?? "Séance",
      type: w.workout_type,
      source: "trainingpeaks" as const,
      distance_m: w.distance_m,
      duration_s: w.duration_s,
      tss: w.tss,
    })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));

  const dates = new Set<string>([...whoop.map((w) => w.date), ...metrics.map((m) => m.date)]);
  const whoopByDate = new Map(whoop.map((w) => [w.date, w]));
  const metricsByDate = new Map(metrics.map((m) => [m.date, m]));

  const series: HistoryPoint[] = Array.from(dates)
    .sort()
    .map((date) => {
      const w = whoopByDate.get(date);
      const m = metricsByDate.get(date);
      return {
        date,
        recovery_score: w?.recovery_score ?? null,
        sleep_score: w?.sleep_score ?? null,
        strain: w?.strain ?? null,
        ctl: m?.ctl ?? null,
        atl: m?.atl ?? null,
        tsb: m?.tsb ?? null,
      };
    });

  return { days, sessions, series };
}
