import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { exchangeWhoopCode, syncWhoop } from "@/lib/whoop";
import { setSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

function settingsUrl(query: string) {
  const base = process.env.APP_BASE_URL || "http://localhost:3000";
  return new URL(`/reglages?${query}`, base);
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const error = request.nextUrl.searchParams.get("error");

  if (error) {
    return NextResponse.redirect(settingsUrl(`error=${encodeURIComponent(error)}`));
  }

  const jar = await cookies();
  const expectedState = jar.get("whoop_oauth_state")?.value;
  jar.delete("whoop_oauth_state");

  if (!code || !state || state !== expectedState) {
    return NextResponse.redirect(settingsUrl("error=whoop_invalid_state"));
  }

  try {
    await exchangeWhoopCode(code);
    await syncWhoop();
  } catch (err) {
    setSettings({
      whoop_last_error: err instanceof Error ? err.message : "Erreur de connexion Whoop.",
    });
    return NextResponse.redirect(settingsUrl("error=whoop_connect_failed"));
  }

  return NextResponse.redirect(settingsUrl("connected=whoop"));
}
