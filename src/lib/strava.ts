import { getSetting, setSettings, db } from "@/lib/db";
import { IntegrationError } from "@/lib/errors";
import { isoDate } from "@/lib/date";

const AUTH_URL = "https://www.strava.com/oauth/authorize";
const TOKEN_URL = "https://www.strava.com/oauth/token";
const API_BASE = "https://www.strava.com/api/v3";
const SCOPES = "read,activity:read_all";

function clientId() {
  const id = process.env.STRAVA_CLIENT_ID;
  if (!id) throw new IntegrationError("strava", "STRAVA_CLIENT_ID n'est pas configuré.");
  return id;
}

function clientSecret() {
  const secret = process.env.STRAVA_CLIENT_SECRET;
  if (!secret) throw new IntegrationError("strava", "STRAVA_CLIENT_SECRET n'est pas configuré.");
  return secret;
}

function redirectUri() {
  const base = process.env.APP_BASE_URL || "http://localhost:3000";
  return `${base}/api/auth/strava/callback`;
}

export function isStravaConfigured() {
  return Boolean(process.env.STRAVA_CLIENT_ID && process.env.STRAVA_CLIENT_SECRET);
}

export function isStravaConnected() {
  return Boolean(getSetting("strava_refresh_token"));
}

export function buildStravaAuthUrl(state: string) {
  const url = new URL(AUTH_URL);
  url.searchParams.set("client_id", clientId());
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("approval_prompt", "auto");
  url.searchParams.set("scope", SCOPES);
  url.searchParams.set("state", state);
  return url.toString();
}

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_at: number; // unix seconds
  athlete?: { id: number };
};

function storeTokens(data: TokenResponse) {
  setSettings({
    strava_access_token: data.access_token,
    strava_refresh_token: data.refresh_token,
    strava_expires_at: String(data.expires_at * 1000),
    strava_connected_at: new Date().toISOString(),
    strava_last_error: null,
    ...(data.athlete ? { strava_athlete_id: String(data.athlete.id) } : {}),
  });
}

export async function exchangeStravaCode(code: string) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: clientId(),
      client_secret: clientSecret(),
    }),
  });
  if (!res.ok) {
    throw new IntegrationError("strava", `Échec de l'échange du code Strava (${res.status}).`);
  }
  storeTokens((await res.json()) as TokenResponse);
}

async function refreshStravaToken() {
  const refreshToken = getSetting("strava_refresh_token");
  if (!refreshToken) {
    throw new IntegrationError("strava", "Strava n'est pas connecté.", true);
  }
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId(),
      client_secret: clientSecret(),
    }),
  });
  if (!res.ok) {
    setSettings({
      strava_access_token: null,
      strava_refresh_token: null,
      strava_last_error: "Session Strava expirée, merci de reconnecter le compte.",
    });
    throw new IntegrationError(
      "strava",
      "Session Strava expirée, merci de reconnecter le compte.",
      true
    );
  }
  const data = (await res.json()) as TokenResponse;
  storeTokens(data);
  return data.access_token;
}

async function getAccessToken(): Promise<string> {
  const token = getSetting("strava_access_token");
  const expiresAt = Number(getSetting("strava_expires_at") || 0);
  if (!token || Date.now() > expiresAt - 60_000) {
    return refreshStravaToken();
  }
  return token;
}

type StravaActivityApi = {
  id: number;
  name: string;
  type: string;
  sport_type?: string;
  distance: number;
  moving_time: number;
  average_speed?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  start_date_local: string;
};

/** Pulls activities from the last `days` days and upserts them into strava_activities. */
export async function syncStrava(days = 60) {
  const token = await getAccessToken();
  const after = Math.floor((Date.now() - days * 86400_000) / 1000);

  const activities: StravaActivityApi[] = [];
  let page = 1;
  for (;;) {
    const url = new URL(`${API_BASE}/athlete/activities`);
    url.searchParams.set("after", String(after));
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));

    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      throw new IntegrationError("strava", "Strava a refusé la requête (token invalide).", true);
    }
    if (!res.ok) {
      throw new IntegrationError("strava", `Erreur Strava (${res.status}).`);
    }
    const batch = (await res.json()) as StravaActivityApi[];
    activities.push(...batch);
    if (batch.length < 100) break;
    page += 1;
  }

  const upsert = db.prepare(`
    INSERT INTO strava_activities (id, date, name, type, distance_m, moving_time_s, avg_pace_s_per_km, avg_hr, max_hr, raw)
    VALUES (@id, @date, @name, @type, @distance_m, @moving_time_s, @avg_pace_s_per_km, @avg_hr, @max_hr, @raw)
    ON CONFLICT(id) DO UPDATE SET
      date = excluded.date,
      name = excluded.name,
      type = excluded.type,
      distance_m = excluded.distance_m,
      moving_time_s = excluded.moving_time_s,
      avg_pace_s_per_km = excluded.avg_pace_s_per_km,
      avg_hr = excluded.avg_hr,
      max_hr = excluded.max_hr,
      raw = excluded.raw
  `);

  const tx = db.transaction((rows: StravaActivityApi[]) => {
    for (const a of rows) {
      const paceSPerKm =
        a.distance > 0 && a.moving_time > 0 ? a.moving_time / (a.distance / 1000) : null;
      upsert.run({
        id: String(a.id),
        date: isoDate(new Date(a.start_date_local)),
        name: a.name ?? null,
        type: a.sport_type ?? a.type ?? null,
        distance_m: a.distance ?? null,
        moving_time_s: a.moving_time ?? null,
        avg_pace_s_per_km: paceSPerKm,
        avg_hr: a.average_heartrate ?? null,
        max_hr: a.max_heartrate ?? null,
        raw: JSON.stringify(a),
      });
    }
  });
  tx(activities);
  setSettings({ strava_last_error: null });
  return activities.length;
}

export function disconnectStrava() {
  setSettings({
    strava_access_token: null,
    strava_refresh_token: null,
    strava_expires_at: null,
    strava_athlete_id: null,
    strava_connected_at: null,
    strava_last_error: null,
  });
}
