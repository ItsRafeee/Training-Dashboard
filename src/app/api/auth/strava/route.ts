import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { buildStravaAuthUrl, isStravaConfigured } from "@/lib/strava";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isStravaConfigured()) {
    return NextResponse.redirect(
      new URL("/reglages?error=strava_not_configured", process.env.APP_BASE_URL || "http://localhost:3000")
    );
  }
  const state = crypto.randomUUID();
  const jar = await cookies();
  jar.set("strava_oauth_state", state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  });
  return NextResponse.redirect(buildStravaAuthUrl(state));
}
