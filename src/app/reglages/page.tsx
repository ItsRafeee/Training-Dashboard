"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

type Status = {
  whoop: { connected: boolean; lastError: string | null; lastSyncAt: string | null };
  strava: { connected: boolean; lastError: string | null; lastSyncAt: string | null };
  trainingPeaks: {
    connected: boolean;
    lastError: string | null;
    lastSyncAt: string | null;
    cookieUpdatedAt: string | null;
  };
  whoopConfigured: boolean;
  stravaConfigured: boolean;
};

const ERROR_MESSAGES: Record<string, string> = {
  whoop_not_configured: "Whoop n'est pas configuré côté serveur (WHOOP_CLIENT_ID/SECRET manquants).",
  strava_not_configured: "Strava n'est pas configuré côté serveur (STRAVA_CLIENT_ID/SECRET manquants).",
  whoop_invalid_state: "Échec de la connexion Whoop (état invalide), merci de réessayer.",
  strava_invalid_state: "Échec de la connexion Strava (état invalide), merci de réessayer.",
  whoop_connect_failed: "La connexion à Whoop a échoué.",
  strava_connect_failed: "La connexion à Strava a échoué.",
};

export default function ReglagesPage() {
  return (
    <Suspense fallback={null}>
      <ReglagesContent />
    </Suspense>
  );
}

function ReglagesContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<Status | null>(null);
  const [cookie, setCookie] = useState("");
  const [savingCookie, setSavingCookie] = useState(false);
  const [cookieMessage, setCookieMessage] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const notice = searchParams.get("connected")
    ? `${searchParams.get("connected") === "whoop" ? "Whoop" : "Strava"} connecté avec succès.`
    : searchParams.get("error")
      ? ERROR_MESSAGES[searchParams.get("error") as string] ?? "Une erreur est survenue."
      : null;

  async function loadStatus() {
    const res = await fetch("/api/settings");
    if (res.ok) setStatus(await res.json());
  }

  useEffect(() => {
    let ignore = false;
    fetch("/api/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!ignore && data) setStatus(data);
      });
    return () => {
      ignore = true;
    };
  }, []);

  async function handleDisconnect(source: "whoop" | "strava" | "trainingpeaks") {
    await fetch(`/api/settings/${source}`, { method: "DELETE" });
    loadStatus();
  }

  async function handleSaveCookie() {
    if (!cookie.trim()) return;
    setSavingCookie(true);
    setCookieMessage(null);
    try {
      const res = await fetch("/api/settings/trainingpeaks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cookie: cookie.trim() }),
      });
      const data = await res.json();
      setCookieMessage(
        res.ok
          ? `Connecté : ${data.workouts} séances, ${data.metrics} points de charge récupérés.`
          : data.error ?? "Échec de l'enregistrement du cookie."
      );
      setCookie("");
      loadStatus();
    } finally {
      setSavingCookie(false);
    }
  }

  async function handleSyncAll() {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const data = await res.json();
      const summary = (data.results as { source: string; ok: boolean; message: string }[])
        .map((r) => `${r.source}: ${r.message}`)
        .join(" · ");
      setSyncMessage(summary || "Aucune source connectée à synchroniser.");
      loadStatus();
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-lg font-semibold">Réglages</h1>
        <p className="text-xs text-muted">Connexions et synchronisation</p>
      </header>

      {notice ? (
        <div className="rounded-2xl border border-border bg-surface p-3 text-sm">{notice}</div>
      ) : null}

      <IntegrationCard
        name="Whoop"
        description="Sommeil, récupération et strain quotidien."
        connected={status?.whoop.connected ?? false}
        configured={status?.whoopConfigured ?? true}
        lastError={status?.whoop.lastError ?? null}
        connectHref="/api/auth/whoop"
        onDisconnect={() => handleDisconnect("whoop")}
      />

      <IntegrationCard
        name="Strava"
        description="Activités : distance, allure, FC, type de séance."
        connected={status?.strava.connected ?? false}
        configured={status?.stravaConfigured ?? true}
        lastError={status?.strava.lastError ?? null}
        connectHref="/api/auth/strava"
        onDisconnect={() => handleDisconnect("strava")}
      />

      <div className="rounded-2xl border border-border bg-surface p-4 flex flex-col gap-3">
        <div>
          <div className="flex items-center justify-between">
            <span className="font-medium">TrainingPeaks</span>
            <StatusPill connected={status?.trainingPeaks.connected ?? false} />
          </div>
          <p className="text-xs text-muted mt-0.5">
            Séances planifiées/réalisées, TSS, CTL/ATL/TSB — via le cookie de session.
          </p>
        </div>

        {status?.trainingPeaks.lastError ? (
          <p className="text-xs text-danger">{status.trainingPeaks.lastError}</p>
        ) : null}
        {status?.trainingPeaks.cookieUpdatedAt ? (
          <p className="text-xs text-muted">
            Cookie enregistré le {new Date(status.trainingPeaks.cookieUpdatedAt).toLocaleString("fr-FR")}
          </p>
        ) : null}

        <details className="text-xs text-muted">
          <summary className="cursor-pointer select-none">Comment récupérer le cookie ?</summary>
          <ol className="list-decimal list-inside mt-1.5 flex flex-col gap-1">
            <li>Connectez-vous sur app.trainingpeaks.com dans votre navigateur.</li>
            <li>Ouvrez les outils de développement (F12) → onglet Application/Stockage → Cookies.</li>
            <li>Copiez la valeur du cookie nommé <code>Production_tpAuth</code>.</li>
            <li>Collez-la ci-dessous. À refaire quand la synchronisation TrainingPeaks échoue (cookie expiré).</li>
          </ol>
        </details>

        <textarea
          value={cookie}
          onChange={(e) => setCookie(e.target.value)}
          placeholder="Valeur du cookie Production_tpAuth"
          rows={3}
          className="w-full rounded-xl border border-border bg-background p-2.5 text-xs font-mono resize-none"
        />
        <div className="flex items-center gap-2">
          <button
            onClick={handleSaveCookie}
            disabled={savingCookie || !cookie.trim()}
            className="rounded-full bg-accent text-accent-foreground text-sm font-medium px-4 py-2 disabled:opacity-50"
          >
            {savingCookie ? "Vérification…" : "Enregistrer"}
          </button>
          {status?.trainingPeaks.connected ? (
            <button
              onClick={() => handleDisconnect("trainingpeaks")}
              className="text-sm font-medium text-muted px-3 py-2"
            >
              Déconnecter
            </button>
          ) : null}
        </div>
        {cookieMessage ? <p className="text-xs text-muted">{cookieMessage}</p> : null}
      </div>

      <div className="rounded-2xl border border-border bg-surface p-4 flex flex-col gap-2">
        <span className="font-medium">Synchronisation</span>
        <button
          onClick={handleSyncAll}
          disabled={syncing}
          className="self-start rounded-full border border-border text-sm font-medium px-4 py-2 disabled:opacity-50"
        >
          {syncing ? "Synchronisation…" : "Synchroniser maintenant"}
        </button>
        {syncMessage ? <p className="text-xs text-muted">{syncMessage}</p> : null}
      </div>
    </div>
  );
}

function StatusPill({ connected }: { connected: boolean }) {
  return (
    <span
      className={`text-xs font-medium rounded-full px-2 py-0.5 ${
        connected ? "bg-accent/15 text-accent" : "bg-muted/15 text-muted"
      }`}
    >
      {connected ? "Connecté" : "Non connecté"}
    </span>
  );
}

function IntegrationCard({
  name,
  description,
  connected,
  configured,
  lastError,
  connectHref,
  onDisconnect,
}: {
  name: string;
  description: string;
  connected: boolean;
  configured: boolean;
  lastError: string | null;
  connectHref: string;
  onDisconnect: () => void;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-medium">{name}</span>
        <StatusPill connected={connected} />
      </div>
      <p className="text-xs text-muted">{description}</p>
      {lastError ? <p className="text-xs text-danger">{lastError}</p> : null}
      {!configured ? (
        <p className="text-xs text-warn">Non configuré côté serveur (variables d&apos;environnement manquantes).</p>
      ) : connected ? (
        <button onClick={onDisconnect} className="self-start text-sm font-medium text-muted">
          Déconnecter
        </button>
      ) : (
        <a
          href={connectHref}
          className="self-start rounded-full bg-accent text-accent-foreground text-sm font-medium px-4 py-2"
        >
          Connecter {name}
        </a>
      )}
    </div>
  );
}
