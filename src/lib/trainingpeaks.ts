import { getSetting, setSettings, db } from "@/lib/db";
import { IntegrationError } from "@/lib/errors";
import { isoDate, daysAgoIso } from "@/lib/date";

/**
 * TrainingPeaks has no public personal-use API. This talks to the same
 * internal API the TrainingPeaks web app uses (tpapi.trainingpeaks.com),
 * authenticated with the `Production_tpAuth` session cookie the user
 * copies from their browser in Réglages.
 *
 * This is unofficial and reverse-engineered: TrainingPeaks can change these
 * endpoints/response shapes at any time without notice. If syncing starts
 * failing with "réponse TrainingPeaks inattendue", open TrainingPeaks in a
 * browser, open DevTools > Network, reload the calendar/dashboard, and look
 * for XHR requests to tpapi.trainingpeaks.com to find the current paths —
 * then update the constants below.
 */
const TP_API_BASE = "https://tpapi.trainingpeaks.com";
const USER_PATH = "/users/v3/user";
const WORKOUTS_PATH = (athleteId: string, start: string, end: string) =>
  `${TP_API_BASE}/fitness/v6/athletes/${athleteId}/workouts/${start}/${end}`;
const PMC_PATH = (athleteId: string, start: string, end: string) =>
  `${TP_API_BASE}/fitness/v6/athletes/${athleteId}/performancemanagerdata?startDate=${start}&endDate=${end}`;

const QUALITY_KEYWORDS = [
  "fractionn",
  "seuil",
  "vma",
  "tempo",
  "interval",
  "course",
  "compét",
  "competit",
  "race",
  "meeting",
  "chrono",
  "test",
];

function getCookie(): string {
  const cookie = getSetting("tp_cookie");
  if (!cookie) {
    throw new IntegrationError(
      "trainingpeaks",
      "Aucun cookie TrainingPeaks enregistré. Ajoutez-le dans Réglages.",
      true
    );
  }
  return cookie;
}

async function tpFetch(url: string): Promise<unknown> {
  const cookie = getCookie();
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      Cookie: `Production_tpAuth=${cookie}`,
      Authorization: `Bearer ${cookie}`,
      "User-Agent": "Mozilla/5.0 (compatible; training-dashboard/1.0)",
    },
    cache: "no-store",
  });

  if (res.status === 401 || res.status === 403) {
    setSettings({
      tp_last_error: "Cookie TrainingPeaks invalide ou expiré. Merci de le rafraîchir dans Réglages.",
    });
    throw new IntegrationError(
      "trainingpeaks",
      "Cookie TrainingPeaks invalide ou expiré. Merci de le rafraîchir dans Réglages.",
      true
    );
  }
  if (!res.ok) {
    throw new IntegrationError("trainingpeaks", `Erreur TrainingPeaks (${res.status}).`);
  }
  try {
    return await res.json();
  } catch {
    throw new IntegrationError(
      "trainingpeaks",
      "Réponse TrainingPeaks inattendue (le format de l'API a peut-être changé)."
    );
  }
}

function pick(obj: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) return obj[key];
  }
  return null;
}

function num(obj: Record<string, unknown>, ...keys: string[]): number | null {
  const v = pick(obj, ...keys);
  if (v === null) return null;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
}

function str(obj: Record<string, unknown>, ...keys: string[]): string | null {
  const v = pick(obj, ...keys);
  return v === null ? null : String(v);
}

async function getAthleteId(): Promise<string> {
  const cached = getSetting("tp_athlete_id");
  if (cached) return cached;

  const data = (await tpFetch(`${TP_API_BASE}${USER_PATH}`)) as Record<string, unknown>;
  const user = (data.user as Record<string, unknown>) ?? data;
  const id = str(user, "userId", "UserId", "personId", "PersonId", "id", "Id");
  if (!id) {
    throw new IntegrationError(
      "trainingpeaks",
      "Impossible de déterminer l'identifiant TrainingPeaks depuis la réponse."
    );
  }
  setSettings({ tp_athlete_id: id });
  return id;
}

function isQualityTitle(title: string | null): boolean {
  if (!title) return false;
  const lower = title.toLowerCase();
  return QUALITY_KEYWORDS.some((kw) => lower.includes(kw));
}

/** Pulls planned/completed workouts and CTL/ATL/TSB for [pastDays, futureDays] around today. */
export async function syncTrainingPeaks(pastDays = 60, futureDays = 21) {
  const athleteId = await getAthleteId();
  const start = daysAgoIso(pastDays);
  const end = isoDate(new Date(Date.now() + futureDays * 86400_000));

  const workoutsRaw = (await tpFetch(WORKOUTS_PATH(athleteId, start, end))) as unknown;
  const workouts = Array.isArray(workoutsRaw)
    ? (workoutsRaw as Record<string, unknown>[])
    : ((workoutsRaw as { workouts?: Record<string, unknown>[] })?.workouts ?? []);

  const upsertWorkout = db.prepare(`
    INSERT INTO tp_workouts (id, date, title, workout_type, is_planned, is_completed, is_key_workout, tss, distance_m, duration_s, raw)
    VALUES (@id, @date, @title, @workout_type, @is_planned, @is_completed, @is_key_workout, @tss, @distance_m, @duration_s, @raw)
    ON CONFLICT(id) DO UPDATE SET
      date = excluded.date,
      title = excluded.title,
      workout_type = excluded.workout_type,
      is_planned = excluded.is_planned,
      is_completed = excluded.is_completed,
      is_key_workout = excluded.is_key_workout,
      tss = excluded.tss,
      distance_m = excluded.distance_m,
      duration_s = excluded.duration_s,
      raw = excluded.raw
  `);

  const upsertEvent = db.prepare(`
    INSERT INTO tp_events (id, date, name, race_type)
    VALUES (@id, @date, @name, @race_type)
    ON CONFLICT(id) DO UPDATE SET date = excluded.date, name = excluded.name, race_type = excluded.race_type
  `);

  const tx = db.transaction((rows: Record<string, unknown>[]) => {
    for (const w of rows) {
      const id = str(w, "workoutId", "WorkoutId", "id", "Id");
      const dateRaw = str(w, "workoutDay", "WorkoutDay", "date", "Date");
      if (!id || !dateRaw) continue;
      const date = isoDate(new Date(dateRaw));
      const title = str(w, "title", "Title");
      const typeId = str(w, "workoutTypeValueId", "WorkoutTypeValueId", "workoutTypeName", "WorkoutTypeName");
      const workoutType = str(w, "workoutTypeName", "WorkoutTypeName") ?? (typeId ? `Type ${typeId}` : null);

      const distancePlanned = num(w, "distancePlanned", "DistancePlanned");
      const distanceActual = num(w, "distance", "Distance");
      const timePlannedHours = num(w, "totalTimePlanned", "TotalTimePlanned");
      const timeActualHours = num(w, "totalTime", "TotalTime");
      const tssPlanned = num(w, "tssPlanned", "TssPlanned");
      const tssActual = num(w, "tssActual", "TssActual");
      const completedFlag = pick(w, "completed", "Completed");

      const isCompleted =
        completedFlag === true || (timeActualHours ?? 0) > 0 || (distanceActual ?? 0) > 0;
      const isPlanned = (timePlannedHours ?? 0) > 0 || (distancePlanned ?? 0) > 0 || tssPlanned !== null;

      const raceType = str(w, "workoutTypeName", "WorkoutTypeName");
      const isRaceType = raceType ? /race|course|compét|competit/i.test(raceType) : false;
      const isKey = isRaceType || isQualityTitle(title);

      if (isRaceType) {
        upsertEvent.run({ id, date, name: title, race_type: raceType });
      }

      upsertWorkout.run({
        id,
        date,
        title,
        workout_type: workoutType,
        is_planned: isPlanned ? 1 : 0,
        is_completed: isCompleted ? 1 : 0,
        is_key_workout: isKey ? 1 : 0,
        tss: isCompleted ? tssActual ?? tssPlanned : tssPlanned,
        distance_m: isCompleted ? distanceActual ?? distancePlanned : distancePlanned,
        duration_s: Math.round(((isCompleted ? timeActualHours ?? timePlannedHours : timePlannedHours) ?? 0) * 3600) || null,
        raw: JSON.stringify(w),
      });
    }
  });
  tx(workouts);

  const pmcRaw = (await tpFetch(PMC_PATH(athleteId, start, isoDate(new Date())))) as unknown;
  const pmcRows = Array.isArray(pmcRaw)
    ? (pmcRaw as Record<string, unknown>[])
    : ((pmcRaw as { performanceManagerData?: Record<string, unknown>[] })?.performanceManagerData ?? []);

  const upsertMetric = db.prepare(`
    INSERT INTO tp_metrics (date, ctl, atl, tsb)
    VALUES (@date, @ctl, @atl, @tsb)
    ON CONFLICT(date) DO UPDATE SET ctl = excluded.ctl, atl = excluded.atl, tsb = excluded.tsb
  `);
  const txMetrics = db.transaction((rows: Record<string, unknown>[]) => {
    for (const m of rows) {
      const dateRaw = str(m, "date", "Date");
      if (!dateRaw) continue;
      upsertMetric.run({
        date: isoDate(new Date(dateRaw)),
        ctl: num(m, "ctl", "CTL", "ctlValue"),
        atl: num(m, "atl", "ATL", "atlValue"),
        tsb: num(m, "tsb", "TSB", "tsbValue"),
      });
    }
  });
  txMetrics(pmcRows);

  setSettings({ tp_last_error: null });
  return { workouts: workouts.length, metrics: pmcRows.length };
}

export function isTrainingPeaksConnected() {
  return Boolean(getSetting("tp_cookie"));
}

export function setTrainingPeaksCookie(cookie: string) {
  setSettings({
    tp_cookie: cookie,
    tp_cookie_updated_at: new Date().toISOString(),
    tp_athlete_id: null,
    tp_last_error: null,
  });
}

export function disconnectTrainingPeaks() {
  setSettings({
    tp_cookie: null,
    tp_athlete_id: null,
    tp_cookie_updated_at: null,
    tp_last_error: null,
  });
}
