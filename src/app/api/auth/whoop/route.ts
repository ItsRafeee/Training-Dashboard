import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { buildWhoopAuthUrl, isWhoopConfigured } from "@/lib/whoop";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isWhoopConfigured()) {
    return NextResponse.redirect(
      new URL("/reglages?error=whoop_not_configured", process.env.APP_BASE_URL || "http://localhost:3000")
    );
  }
  const state = crypto.randomUUID();
  const jar = await cookies();
  jar.set("whoop_oauth_state", state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  });
  return NextResponse.redirect(buildWhoopAuthUrl(state));
}
