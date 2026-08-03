import { getHistoryData } from "@/lib/history";
import { formatFr } from "@/lib/date";
import { formatDistance, formatDuration, formatNumber, formatPace } from "@/lib/format";
import HistoryCharts from "@/components/HistoryCharts";

export const dynamic = "force-dynamic";

const SOURCE_LABEL: Record<string, string> = {
  strava: "Strava",
  trainingpeaks: "TrainingPeaks",
};

export default async function HistoriquePage() {
  const { sessions, series } = getHistoryData(30);

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-lg font-semibold">Historique</h1>
        <p className="text-xs text-muted">30 derniers jours</p>
      </header>

      <HistoryCharts series={series} />

      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted px-1">Séances</span>
        {sessions.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface p-4 text-sm text-muted">
            Aucune séance synchronisée pour le moment.
          </div>
        ) : (
          sessions.map((s, i) => (
            <div key={`${s.source}-${s.date}-${i}`} className="rounded-2xl border border-border bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium truncate">{s.title}</p>
                <span className="text-xs text-muted whitespace-nowrap">{formatFr(s.date)}</span>
              </div>
              <p className="text-xs text-muted mt-0.5">
                {SOURCE_LABEL[s.source]}
                {s.type ? ` · ${s.type}` : ""}
              </p>
              <p className="text-sm mt-1.5">
                {formatDistance(s.distance_m)} · {formatDuration(s.duration_s)}
                {s.distance_m && s.duration_s
                  ? ` · ${formatPace(s.duration_s / (s.distance_m / 1000))}`
                  : ""}
                {s.tss ? ` · TSS ${formatNumber(s.tss)}` : ""}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
