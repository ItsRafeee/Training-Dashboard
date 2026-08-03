"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import type { HistoryPoint } from "@/lib/history";
import { formatFrShort } from "@/lib/date";

const AXIS_STYLE = { fontSize: 11, fill: "var(--muted)" };

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{title}</span>
      <div className="mt-2 h-40">{children}</div>
    </div>
  );
}

export default function HistoryCharts({ series }: { series: HistoryPoint[] }) {
  const data = series.map((p) => ({ ...p, label: formatFrShort(p.date) }));

  return (
    <div className="flex flex-col gap-3">
      <ChartCard title="Sommeil & récupération (%)">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="label" tick={AXIS_STYLE} interval="preserveStartEnd" />
            <YAxis domain={[0, 100]} tick={AXIS_STYLE} width={30} />
            <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
            <Line type="monotone" dataKey="sleep_score" name="Sommeil" stroke="#3b82f6" dot={false} strokeWidth={2} connectNulls />
            <Line type="monotone" dataKey="recovery_score" name="Récupération" stroke="#16a34a" dot={false} strokeWidth={2} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Charge d'entraînement (CTL / ATL / TSB)">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="label" tick={AXIS_STYLE} interval="preserveStartEnd" />
            <YAxis tick={AXIS_STYLE} width={30} />
            <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
            <Line type="monotone" dataKey="ctl" name="CTL" stroke="#6366f1" dot={false} strokeWidth={2} connectNulls />
            <Line type="monotone" dataKey="atl" name="ATL" stroke="#f59e0b" dot={false} strokeWidth={2} connectNulls />
            <Line type="monotone" dataKey="tsb" name="TSB" stroke="#ef4444" dot={false} strokeWidth={2} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}
