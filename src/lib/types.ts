export type WhoopDaily = {
  date: string;
  sleep_score: number | null;
  sleep_duration_min: number | null;
  sleep_need_min: number | null;
  recovery_score: number | null;
  hrv_ms: number | null;
  resting_hr: number | null;
  strain: number | null;
};

export type StravaActivity = {
  id: string;
  date: string;
  name: string | null;
  type: string | null;
  distance_m: number | null;
  moving_time_s: number | null;
  avg_pace_s_per_km: number | null;
  avg_hr: number | null;
  max_hr: number | null;
};

export type TpWorkout = {
  id: string;
  date: string;
  title: string | null;
  workout_type: string | null;
  is_planned: 0 | 1;
  is_completed: 0 | 1;
  is_key_workout: 0 | 1;
  tss: number | null;
  distance_m: number | null;
  duration_s: number | null;
};

export type TpMetric = {
  date: string;
  ctl: number | null;
  atl: number | null;
  tsb: number | null;
};

export type TpEvent = {
  id: string;
  date: string;
  name: string | null;
  race_type: string | null;
};

export type ConnectionStatus = {
  connected: boolean;
  lastError: string | null;
  lastSyncAt: string | null;
};

export type SettingsStatus = {
  whoop: ConnectionStatus;
  strava: ConnectionStatus;
  trainingPeaks: ConnectionStatus & { cookieUpdatedAt: string | null };
};

export type MuscuRecommendation =
  | "muscu"
  | "activation_legere"
  | "mobilite"
  | "repos";

export type Recommendation = {
  level: MuscuRecommendation;
  label: string;
  reason: string;
  focus: string[];
};

export type UpcomingKeyItem = {
  kind: "workout" | "event";
  date: string;
  name: string;
};

export type LastSession = {
  date: string;
  title: string;
  type: string | null;
  source: "strava" | "trainingpeaks";
  distance_m: number | null;
  duration_s: number | null;
  tss: number | null;
};

export type DashboardData = {
  date: string;
  whoop: WhoopDaily | null;
  metrics: TpMetric | null;
  lastSession: LastSession | null;
  nextKeyEvent: UpcomingKeyItem | null;
  recommendation: Recommendation;
  errors: { source: string; message: string }[];
};
