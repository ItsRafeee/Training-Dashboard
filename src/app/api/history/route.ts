import { NextRequest, NextResponse } from "next/server";
import { getHistoryData } from "@/lib/history";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const days = Math.min(180, Math.max(7, Number(request.nextUrl.searchParams.get("days") ?? 30)));
  return NextResponse.json(getHistoryData(days));
}
