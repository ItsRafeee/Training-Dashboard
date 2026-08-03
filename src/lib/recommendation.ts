import type {
  Recommendation,
  StravaActivity,
  TpMetric,
  TpWorkout,
  WhoopDaily,
} from "@/lib/types";
import { daysBetween } from "@/lib/date";

export type RecommendationInput = {
  /** Today's date, ISO. */
  date: string;
  /** Whoop daily rows for the last ~7 days, most recent last. */
  recentWhoop: WhoopDaily[];
  /** Strava activities in the last 7 days. */
  recentActivities: StravaActivity[];
  /** Completed TrainingPeaks workouts in the last 7 days. */
  recentWorkouts: TpWorkout[];
  /** Planned/upcoming TrainingPeaks workouts in the next 3 days (excluding today). */
  upcomingWorkouts: TpWorkout[];
  /** Latest CTL/ATL/TSB reading, if TrainingPeaks is connected. */
  latestMetrics: TpMetric | null;
};

const FOCUS_ROTATION = ["Gainage", "Renforcement général", "Pliométrie légère"];

function todaysRecovery(input: RecommendationInput): number | null {
  const today = input.recentWhoop.find((w) => w.date === input.date);
  return today?.recovery_score ?? null;
}

function hadTrainingOn(input: RecommendationInput, date: string): boolean {
  const activity = input.recentActivities.some((a) => a.date === date);
  const workout = input.recentWorkouts.some((w) => w.date === date && w.is_completed);
  return activity || workout;
}

/** True if there has been at least one full rest day in the trailing 7-day window (today excluded). */
function hasWeeklyRestDay(input: RecommendationInput): boolean {
  const seen = new Set<string>();
  for (let i = 1; i <= 6; i++) {
    const d = new Date(input.date);
    d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    seen.add(iso);
  }
  for (const iso of seen) {
    if (!hadTrainingOn(input, iso)) return true;
  }
  return false;
}

/** Rotates deterministically by day so two consecutive days never suggest the same focus. */
function focusForDate(dateIso: string): string {
  const epochDay = Math.floor(new Date(`${dateIso}T00:00:00Z`).getTime() / 86_400_000);
  return FOCUS_ROTATION[epochDay % FOCUS_ROTATION.length];
}

function daysUntilNextKeyOrRace(input: RecommendationInput): number | null {
  const upcoming = input.upcomingWorkouts
    .filter((w) => w.is_key_workout)
    .map((w) => daysBetween(input.date, w.date))
    .filter((d) => d >= 0);
  if (upcoming.length === 0) return null;
  return Math.min(...upcoming);
}

function averageStrain(input: RecommendationInput, lastNDays: number): number | null {
  const values = input.recentWhoop
    .slice(-lastNDays)
    .map((w) => w.strain)
    .filter((s): s is number => s !== null);
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function computeRecommendation(input: RecommendationInput): Recommendation {
  const recovery = todaysRecovery(input);
  const daysToKey = daysUntilNextKeyOrRace(input);
  const tsb = input.latestMetrics?.tsb ?? null;
  const strain3d = averageStrain(input, 3);
  const focus = focusForDate(input.date);

  // 1. One full rest day per week is non-negotiable.
  if (!hasWeeklyRestDay(input) && !hadTrainingOn(input, input.date)) {
    return {
      level: "repos",
      label: "Repos complet",
      reason:
        "Aucun jour de repos complet cette semaine : ce jour doit rester un vrai jour off, sans muscu.",
      focus: [],
    };
  }

  // 2. A competition or key quality session very soon takes priority over everything.
  if (daysToKey !== null && daysToKey <= 1) {
    return {
      level: daysToKey === 0 ? "repos" : "mobilite",
      label: daysToKey === 0 ? "Repos / affûtage" : "Mobilité légère uniquement",
      reason:
        daysToKey === 0
          ? "Séance clé ou compétition aujourd'hui : pas de renforcement, priorité à la fraîcheur."
          : "Séance clé ou compétition dans moins de 48h : pas de muscu, mobilité légère seulement.",
      focus: [],
    };
  }

  // 3. Recovery is the primary signal when available.
  if (recovery !== null) {
    if (recovery < 34) {
      return {
        level: "repos",
        label: "Repos recommandé",
        reason: `Récupération basse (${recovery}%) : privilégier le repos ou une récupération très légère aujourd'hui.`,
        focus: [],
      };
    }
    if (recovery < 67) {
      if (tsb !== null && tsb < -15) {
        return {
          level: "mobilite",
          label: "Mobilité légère",
          reason: `Récupération moyenne (${recovery}%) et charge élevée (TSB ${tsb.toFixed(
            1
          )}) : mobilité/étirements plutôt que du renforcement.`,
          focus: [],
        };
      }
      return {
        level: "activation_legere",
        label: "Activation légère",
        reason: `Récupération moyenne (${recovery}%) : gainage léger ou activation, pas de charge.`,
        focus: ["Gainage léger"],
      };
    }
  }

  // 4. High accumulated load overrides a green/unknown recovery.
  if ((tsb !== null && tsb < -20) || (strain3d !== null && strain3d > 15)) {
    return {
      level: "mobilite",
      label: "Mobilité légère",
      reason:
        tsb !== null
          ? `Charge d'entraînement élevée (TSB ${tsb.toFixed(1)}) : mobilité légère plutôt que du renforcement.`
          : `Strain élevé sur les 3 derniers jours : mobilité légère plutôt que du renforcement.`,
      focus: [],
    };
  }

  // 5. Green light.
  return {
    level: "muscu",
    label: "Séance de renforcement possible",
    reason:
      recovery !== null
        ? `Bonne récupération (${recovery}%) et charge maîtrisée : jour propice à une séance de renforcement.`
        : "Charge maîtrisée et pas de séance clé proche : jour propice à une séance de renforcement.",
    focus: [focus],
  };
}
