import { today, daysAgoIso, isoDate } from "@/lib/date";
import {
  getWhoopRange,
  getStravaRange,
  getTpWorkoutsRange,
  getLatestMetric,
  getLastSession,
  getNextKeyEvent,
} from "@/lib/queries";
import { computeRecommendation } from "@/lib/recommendation";
import { getSetting } from "@/lib/db";
import type { DashboardData } from "@/lib/types";

export function getDashboardData(): DashboardData {
  const date = today();
  const weekAgo = daysAgoIso(7);
  const inThreeDays = isoDate(new Date(Date.now() + 3 * 86400_000));

  const recentWhoop = getWhoopRange(weekAgo, date);
  const recentActivities = getStravaRange(weekAgo, date);
  const recentWorkouts = getTpWorkoutsRange(weekAgo, date).filter((w) => w.is_completed);
  const upcomingWorkouts = getTpWorkoutsRange(date, inThreeDays).filter(
    (w) => w.is_planned && w.date !== date
  );
  const latestMetrics = getLatestMetric();

  const recommendation = computeRecommendation({
    date,
    recentWhoop,
    recentActivities,
    recentWorkouts,
    upcomingWorkouts,
    latestMetrics,
  });

  const errors: { source: string; message: string }[] = [];
  const whoopError = getSetting("whoop_last_error");
  const stravaError = getSetting("strava_last_error");
  const tpError = getSetting("tp_last_error");
  if (whoopError) errors.push({ source: "whoop", message: whoopError });
  if (stravaError) errors.push({ source: "strava", message: stravaError });
  if (tpError) errors.push({ source: "trainingpeaks", message: tpError });

  return {
    date,
    whoop: recentWhoop.find((w) => w.date === date) ?? null,
    metrics: latestMetrics,
    lastSession: getLastSession(),
    nextKeyEvent: getNextKeyEvent(date),
    recommendation,
    errors,
  };
}
