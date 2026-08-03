import { isWhoopConnected, syncWhoop } from "@/lib/whoop";
import { isStravaConnected, syncStrava } from "@/lib/strava";
import { isTrainingPeaksConnected, syncTrainingPeaks } from "@/lib/trainingpeaks";
import { IntegrationError } from "@/lib/errors";
import { setSettings } from "@/lib/db";

export type SyncResult = {
  source: string;
  ok: boolean;
  message: string;
};

/** Syncs every connected source, isolating failures so one broken integration doesn't block the others. */
export async function syncAll(): Promise<SyncResult[]> {
  const results: SyncResult[] = [];

  if (isWhoopConnected()) {
    try {
      const n = await syncWhoop();
      results.push({ source: "whoop", ok: true, message: `${n} jours synchronisés.` });
    } catch (err) {
      results.push({ source: "whoop", ok: false, message: messageFor(err) });
    }
  }

  if (isStravaConnected()) {
    try {
      const n = await syncStrava();
      results.push({ source: "strava", ok: true, message: `${n} activités synchronisées.` });
    } catch (err) {
      results.push({ source: "strava", ok: false, message: messageFor(err) });
    }
  }

  if (isTrainingPeaksConnected()) {
    try {
      const { workouts, metrics } = await syncTrainingPeaks();
      results.push({
        source: "trainingpeaks",
        ok: true,
        message: `${workouts} séances et ${metrics} points de charge synchronisés.`,
      });
    } catch (err) {
      results.push({ source: "trainingpeaks", ok: false, message: messageFor(err) });
    }
  }

  setSettings({ last_sync_at: new Date().toISOString() });
  return results;
}

function messageFor(err: unknown): string {
  if (err instanceof IntegrationError) return err.message;
  if (err instanceof Error) return err.message;
  return "Erreur inconnue.";
}
