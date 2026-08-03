import { NextResponse } from "next/server";
import { getSetting } from "@/lib/db";
import { isWhoopConfigured, isWhoopConnected } from "@/lib/whoop";
import { isStravaConfigured, isStravaConnected } from "@/lib/strava";
import { isTrainingPeaksConnected } from "@/lib/trainingpeaks";
import type { SettingsStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const lastSyncAt = getSetting("last_sync_at");

  const status: SettingsStatus & {
    whoopConfigured: boolean;
    stravaConfigured: boolean;
  } = {
    whoop: {
      connected: isWhoopConnected(),
      lastError: getSetting("whoop_last_error"),
      lastSyncAt,
    },
    strava: {
      connected: isStravaConnected(),
      lastError: getSetting("strava_last_error"),
      lastSyncAt,
    },
    trainingPeaks: {
      connected: isTrainingPeaksConnected(),
      lastError: getSetting("tp_last_error"),
      lastSyncAt,
      cookieUpdatedAt: getSetting("tp_cookie_updated_at"),
    },
    whoopConfigured: isWhoopConfigured(),
    stravaConfigured: isStravaConfigured(),
  };

  return NextResponse.json(status);
}
