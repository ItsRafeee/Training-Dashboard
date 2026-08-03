import { NextRequest, NextResponse } from "next/server";
import { setTrainingPeaksCookie, disconnectTrainingPeaks, syncTrainingPeaks } from "@/lib/trainingpeaks";
import { IntegrationError } from "@/lib/errors";
import { setSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { cookie?: string } | null;
  const cookie = body?.cookie?.trim();
  if (!cookie) {
    return NextResponse.json({ error: "Cookie manquant." }, { status: 400 });
  }

  setTrainingPeaksCookie(cookie);

  try {
    const result = await syncTrainingPeaks();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur inconnue.";
    setSettings({ tp_last_error: message });
    const status = err instanceof IntegrationError && err.needsReauth ? 401 : 502;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}

export async function DELETE() {
  disconnectTrainingPeaks();
  return NextResponse.json({ ok: true });
}
