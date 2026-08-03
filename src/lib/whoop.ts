import { getSetting, setSettings, db } from "@/lib/db";
import { IntegrationError } from "@/lib/errors";
import { isoDate } from "@/lib/date";

const AUTH_URL = "https://api.prod.whoop.com/oauth/oauth2/auth";
const TOKEN_URL = "https://api.prod.whoop.com/oauth/oauth2/token";
const API_BASE = "https://api.prod.whoop.com/developer/v1";
const SCOPES = "read:recovery read:sleep read:cycles read:profile offline";

function clientId() {
  const id = process.env.WHOOP_CLIENT_ID;
  if (!id) throw new IntegrationError("whoop", "WHOOP_CLIENT_ID n'est pas configuré.");
  return id;
}

function clientSecret() {
  const secret = process.env.WHOOP_CLIENT_SECRET;
  if (!secret) throw new IntegrationError("whoop", "WHOOP_CLIENT_SECRET n'est pas configuré.");
  return secret;
}

function redirectUri() {
  const base = process.env.APP_BASE_URL || "http://localhost:3000";
  return `${base}/api/auth/whoop/callback`;
}

export function isWhoopConfigured() {
  return Boolean(process.env.WHOOP_CLIENT_ID && process.env.WHOOP_CLIENT_SECRET);
}

export function isWhoopConnected() {
  return Boolean(getSetting("whoop_refresh_token"));
}

export function buildWhoopAuthUrl(state: string) {
  const url = new URL(AUTH_URL);
  url.searchParams.set("client_id", clientId());
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPES);
  url.searchParams.set("state", state);
  return url.toString();
}

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
};

export async function exchangeWhoopCode(code: string) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(),
      client_id: clientId(),
      client_secret: clientSecret(),
    }),
  });
  if (!res.ok) {
    throw new IntegrationError("whoop", `Échec de l'échange du code Whoop (${res.status}).`);
  }
  const data = (await res.json()) as TokenResponse;
  storeTokens(data);
}

function storeTokens(data: TokenResponse) {
  const expiresAt = Date.now() + data.expires_in * 1000;
  setSettings({
    whoop_access_token: data.access_token,
    whoop_refresh_token: data.refresh_token,
    whoop_expires_at: String(expiresAt),
    whoop_connected_at: new Date().toISOString(),
    whoop_last_error: null,
  });
}

async function refreshWhoopToken() {
  const refreshToken = getSetting("whoop_refresh_token");
  if (!refreshToken) {
    throw new IntegrationError("whoop", "Whoop n'est pas connecté.", true);
  }
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId(),
      client_secret: clientSecret(),
      scope: SCOPES,
    }),
  });
  if (!res.ok) {
    setSettings({
      whoop_access_token: null,
      whoop_refresh_token: null,
      whoop_last_error: "Session Whoop expirée, merci de reconnecter le compte.",
    });
    throw new IntegrationError(
      "whoop",
      "Session Whoop expirée, merci de reconnecter le compte.",
      true
    );
  }
  const data = (await res.json()) as TokenResponse;
  storeTokens(data);
  return data.access_token;
}

async function getAccessToken(): Promise<string> {
  const token = getSetting("whoop_access_token");
  const expiresAt = Number(getSetting("whoop_expires_at") || 0);
  if (!token || Date.now() > expiresAt - 60_000) {
    return refreshWhoopToken();
  }
  return token;
}

async function whoopFetch(path: string, params: Record<string, string>) {
  const token = await getAccessToken();
  const url = new URL(`${API_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    // Token might have just been invalidated server-side; try one refresh + retry.
    const fresh = await refreshWhoopToken();
    const retry = await fetch(url, { headers: { Authorization: `Bearer ${fresh}` } });
    if (!retry.ok) {
      throw new IntegrationError("whoop", `Whoop a refusé la requête (${retry.status}).`, true);
    }
    return retry.json();
  }
  if (!res.ok) {
    throw new IntegrationError("whoop", `Erreur Whoop (${res.status}).`);
  }
  return res.json();
}

async function paginate<T>(path: string, start: string, end: string): Promise<T[]> {
  const records: T[] = [];
  let nextToken: string | undefined;
  do {
    const params: Record<string, string> = {
      start: `${start}T00:00:00.000Z`,
      end: `${end}T23:59:59.999Z`,
      limit: "25",
    };
    if (nextToken) params.nextToken = nextToken;
    const page = await whoopFetch(path, params);
    records.push(...(page.records ?? []));
    nextToken = page.next_token;
  } while (nextToken);
  return records;
}

type WhoopCycle = {
  id: number;
  start: string;
  score_state: string;
  score?: { strain?: number };
};

type WhoopRecovery = {
  cycle_id: number;
  score_state: string;
  score?: { recovery_score?: number; resting_heart_rate?: number; hrv_rmssd_milli?: number };
};

type WhoopSleep = {
  id: string;
  start: string;
  end: string;
  score_state: string;
  score?: {
    sleep_performance_percentage?: number;
    stage_summary?: {
      total_light_sleep_time_milli?: number;
      total_slow_wave_sleep_time_milli?: number;
      total_rem_sleep_time_milli?: number;
    };
    sleep_needed?: {
      baseline_milli?: number;
      need_from_sleep_debt_milli?: number;
      need_from_recent_strain_milli?: number;
      need_from_recent_nap_milli?: number;
    };
  };
};

/** Pulls the last `days` days of Whoop data and upserts it into whoop_daily. */
export async function syncWhoop(days = 30) {
  const end = isoDate(new Date());
  const start = isoDate(new Date(Date.now() - days * 86400_000));

  const [cycles, recoveries, sleeps] = await Promise.all([
    paginate<WhoopCycle>("/cycle", start, end),
    paginate<WhoopRecovery>("/recovery", start, end),
    paginate<WhoopSleep>("/activity/sleep", start, end),
  ]);

  const recoveryByCycle = new Map(recoveries.map((r) => [r.cycle_id, r]));
  const sleepByDate = new Map(sleeps.map((s) => [isoDate(new Date(s.end)), s]));

  const upsert = db.prepare(`
    INSERT INTO whoop_daily (date, sleep_score, sleep_duration_min, sleep_need_min, recovery_score, hrv_ms, resting_hr, strain, raw)
    VALUES (@date, @sleep_score, @sleep_duration_min, @sleep_need_min, @recovery_score, @hrv_ms, @resting_hr, @strain, @raw)
    ON CONFLICT(date) DO UPDATE SET
      sleep_score = excluded.sleep_score,
      sleep_duration_min = excluded.sleep_duration_min,
      sleep_need_min = excluded.sleep_need_min,
      recovery_score = excluded.recovery_score,
      hrv_ms = excluded.hrv_ms,
      resting_hr = excluded.resting_hr,
      strain = excluded.strain,
      raw = excluded.raw
  `);

  const tx = db.transaction((rows: ReturnType<typeof buildRow>[]) => {
    for (const row of rows) upsert.run(row);
  });

  function buildRow(cycle: WhoopCycle) {
    const date = isoDate(new Date(cycle.start));
    const recovery = recoveryByCycle.get(cycle.id);
    const sleep = sleepByDate.get(date);
    const stages = sleep?.score?.stage_summary;
    const sleepDurationMs =
      (stages?.total_light_sleep_time_milli ?? 0) +
      (stages?.total_slow_wave_sleep_time_milli ?? 0) +
      (stages?.total_rem_sleep_time_milli ?? 0);
    const need = sleep?.score?.sleep_needed;
    const sleepNeedMs =
      (need?.baseline_milli ?? 0) +
      (need?.need_from_sleep_debt_milli ?? 0) +
      (need?.need_from_recent_strain_milli ?? 0) -
      (need?.need_from_recent_nap_milli ?? 0);

    return {
      date,
      sleep_score: sleep?.score?.sleep_performance_percentage ?? null,
      sleep_duration_min: sleepDurationMs > 0 ? Math.round(sleepDurationMs / 60000) : null,
      sleep_need_min: sleepNeedMs > 0 ? Math.round(sleepNeedMs / 60000) : null,
      recovery_score: recovery?.score?.recovery_score ?? null,
      hrv_ms: recovery?.score?.hrv_rmssd_milli ?? null,
      resting_hr: recovery?.score?.resting_heart_rate ?? null,
      strain: cycle.score?.strain ?? null,
      raw: JSON.stringify({ cycle, recovery, sleep }),
    };
  }

  tx(cycles.map(buildRow));
  setSettings({ whoop_last_error: null });
  return cycles.length;
}

export function disconnectWhoop() {
  setSettings({
    whoop_access_token: null,
    whoop_refresh_token: null,
    whoop_expires_at: null,
    whoop_connected_at: null,
    whoop_last_error: null,
  });
}
