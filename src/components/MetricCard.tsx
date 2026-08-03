type Tone = "good" | "warn" | "bad" | "neutral";

const TONE_CLASSES: Record<Tone, string> = {
  good: "text-accent",
  warn: "text-warn",
  bad: "text-danger",
  neutral: "text-foreground",
};

export default function MetricCard({
  label,
  value,
  unit,
  sublabel,
  tone = "neutral",
}: {
  label: string;
  value: string;
  unit?: string;
  sublabel?: string;
  tone?: Tone;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4 flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
      <span className={`text-2xl font-semibold ${TONE_CLASSES[tone]}`}>
        {value}
        {unit ? <span className="text-sm font-normal ml-1 text-muted">{unit}</span> : null}
      </span>
      {sublabel ? <span className="text-xs text-muted">{sublabel}</span> : null}
    </div>
  );
}
