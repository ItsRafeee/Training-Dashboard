const SOURCE_LABELS: Record<string, string> = {
  whoop: "Whoop",
  strava: "Strava",
  trainingpeaks: "TrainingPeaks",
};

export default function ErrorBanner({ errors }: { errors: { source: string; message: string }[] }) {
  if (errors.length === 0) return null;
  return (
    <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 flex flex-col gap-2">
      {errors.map((e) => (
        <p key={e.source} className="text-sm text-danger">
          <span className="font-semibold">{SOURCE_LABELS[e.source] ?? e.source} : </span>
          {e.message}
        </p>
      ))}
      <a href="/reglages" className="text-sm font-medium underline underline-offset-2 self-start">
        Corriger dans Réglages
      </a>
    </div>
  );
}
