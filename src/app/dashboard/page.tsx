import { getDashboardData } from "@/lib/dashboard";
import { formatFrWeekday } from "@/lib/date";
import { formatDistance, formatDuration, formatNumber, formatPace } from "@/lib/format";
import MetricCard from "@/components/MetricCard";
import RecommendationBanner from "@/components/RecommendationBanner";
import ErrorBanner from "@/components/ErrorBanner";
import RefreshButton from "@/components/RefreshButton";

export const dynamic = "force-dynamic";

function recoveryTone(score: number | null): "good" | "warn" | "bad" | "neutral" {
  if (score === null) return "neutral";
  if (score >= 67) return "good";
  if (score >= 34) return "warn";
  return "bad";
}

function sleepTone(score: number | null): "good" | "warn" | "bad" | "neutral" {
  if (score === null) return "neutral";
  if (score >= 80) return "good";
  if (score >= 60) return "warn";
  return "bad";
}

const SESSION_SOURCE_LABEL: Record<string, string> = {
  strava: "Strava",
  trainingpeaks: "TrainingPeaks",
};

export default async function DashboardPage() {
  const data = getDashboardData();

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold capitalize">{formatFrWeekday(data.date)}</h1>
          <p className="text-xs text-muted">Vue du jour</p>
        </div>
        <RefreshButton />
      </header>

      <ErrorBanner errors={data.errors} />

      <div className="grid grid-cols-2 gap-3">
        <MetricCard
          label="Sommeil"
          value={data.whoop?.sleep_score !== null && data.whoop?.sleep_score !== undefined ? String(data.whoop.sleep_score) : "—"}
          unit={data.whoop?.sleep_score !== null && data.whoop?.sleep_score !== undefined ? "%" : undefined}
          sublabel={data.whoop?.sleep_duration_min ? formatDuration(data.whoop.sleep_duration_min * 60) : "Pas de donnée"}
          tone={sleepTone(data.whoop?.sleep_score ?? null)}
        />
        <MetricCard
          label="Récupération"
          value={data.whoop?.recovery_score !== null && data.whoop?.recovery_score !== undefined ? String(data.whoop.recovery_score) : "—"}
          unit={data.whoop?.recovery_score !== null && data.whoop?.recovery_score !== undefined ? "%" : undefined}
          sublabel={data.whoop?.hrv_ms ? `VFC ${formatNumber(data.whoop.hrv_ms)} ms` : "Pas de donnée"}
          tone={recoveryTone(data.whoop?.recovery_score ?? null)}
        />
        <MetricCard
          label="Charge (TSB)"
          value={data.metrics?.tsb !== null && data.metrics?.tsb !== undefined ? formatNumber(data.metrics.tsb, 1) : "—"}
          sublabel={
            data.metrics
              ? `CTL ${formatNumber(data.metrics.ctl, 1)} · ATL ${formatNumber(data.metrics.atl, 1)}`
              : "Pas de donnée"
          }
        />
        <MetricCard
          label="Strain"
          value={data.whoop?.strain !== null && data.whoop?.strain !== undefined ? formatNumber(data.whoop.strain, 1) : "—"}
          sublabel="Effort cardiovasculaire du jour"
        />
      </div>

      <RecommendationBanner recommendation={data.recommendation} />

      {data.nextKeyEvent ? (
        <div className="rounded-2xl border border-border bg-surface p-4">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Prochaine séance clé</span>
          <p className="mt-1 text-sm">
            <span className="font-medium">{data.nextKeyEvent.name}</span> —{" "}
            {new Date(data.nextKeyEvent.date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
          </p>
        </div>
      ) : null}

      <div className="rounded-2xl border border-border bg-surface p-4">
        <span className="text-xs font-medium uppercase tracking-wide text-muted">Dernière séance</span>
        {data.lastSession ? (
          <div className="mt-1 flex flex-col gap-0.5">
            <p className="font-medium">{data.lastSession.title}</p>
            <p className="text-xs text-muted">
              {SESSION_SOURCE_LABEL[data.lastSession.source]} ·{" "}
              {new Date(data.lastSession.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
            </p>
            <p className="text-sm text-muted mt-1">
              {formatDistance(data.lastSession.distance_m)} · {formatDuration(data.lastSession.duration_s)}
              {data.lastSession.distance_m && data.lastSession.duration_s
                ? ` · ${formatPace(data.lastSession.duration_s / (data.lastSession.distance_m / 1000))}`
                : ""}
              {data.lastSession.tss ? ` · TSS ${formatNumber(data.lastSession.tss)}` : ""}
            </p>
          </div>
        ) : (
          <p className="mt-1 text-sm text-muted">Aucune séance enregistrée pour le moment.</p>
        )}
      </div>
    </div>
  );
}
