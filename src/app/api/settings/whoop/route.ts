import { NextResponse } from "next/server";
import { disconnectWhoop } from "@/lib/whoop";

export const dynamic = "force-dynamic";

export async function DELETE() {
  disconnectWhoop();
  return NextResponse.json({ ok: true });
}
