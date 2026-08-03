import { NextResponse } from "next/server";
import { disconnectStrava } from "@/lib/strava";

export const dynamic = "force-dynamic";

export async function DELETE() {
  disconnectStrava();
  return NextResponse.json({ ok: true });
}
