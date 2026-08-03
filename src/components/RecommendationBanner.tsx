import type { Recommendation } from "@/lib/types";

const STYLES: Record<Recommendation["level"], { bg: string; dot: string }> = {
  muscu: { bg: "bg-accent/10 border-accent/30", dot: "bg-accent" },
  activation_legere: { bg: "bg-warn/10 border-warn/30", dot: "bg-warn" },
  mobilite: { bg: "bg-warn/10 border-warn/30", dot: "bg-warn" },
  repos: { bg: "bg-danger/10 border-danger/30", dot: "bg-danger" },
};

export default function RecommendationBanner({ recommendation }: { recommendation: Recommendation }) {
  const style = STYLES[recommendation.level];
  return (
    <div className={`rounded-2xl border p-4 flex flex-col gap-1.5 ${style.bg}`}>
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${style.dot}`} />
        <span className="font-semibold">{recommendation.label}</span>
      </div>
      <p className="text-sm text-muted">{recommendation.reason}</p>
      {recommendation.focus.length > 0 ? (
        <div className="flex flex-wrap gap-2 mt-1">
          {recommendation.focus.map((f) => (
            <span key={f} className="text-xs font-medium rounded-full bg-surface border border-border px-2.5 py-1">
              {f}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
