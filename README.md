# Suivi Entraînement

Web app personnelle de suivi d'entraînement pour un coureur demi-fond (800m/1500m),
utilisable sur mobile via navigateur (PWA installable sur l'écran d'accueil).

Elle centralise :

- **Whoop** (OAuth officiel) : sommeil, récupération, strain quotidien.
- **Strava** (OAuth officiel) : activités (distance, allure, FC, type de séance).
- **TrainingPeaks** (cookie de session, API non officielle) : séances planifiées/réalisées,
  TSS, CTL/ATL/TSB.

... et propose une recommandation quotidienne de renforcement musculaire adaptée à un jeune
athlète 800/1500 (règles simples croisant récupération, charge et proximité d'une séance
clé/compétition).

Un seul utilisateur, pas d'authentification : les identifiants/tokens vivent dans une base
SQLite locale.

## Démarrage local

```bash
npm install
cp .env.example .env.local   # puis renseigner les variables (voir ci-dessous)
npm run dev
```

Ouvrir http://localhost:3000, puis aller dans **Réglages** pour connecter les comptes.

## Configuration des intégrations

### Whoop

1. Créer une app sur https://developer-dashboard.whoop.com.
2. Renseigner l'URL de redirection : `http://localhost:3000/api/auth/whoop/callback`
   (remplacer par le domaine de prod si déployé).
3. Copier `WHOOP_CLIENT_ID` / `WHOOP_CLIENT_SECRET` dans `.env.local`.

### Strava

1. Créer une app sur https://www.strava.com/settings/api.
2. "Authorization Callback Domain" = `localhost` en local, ou le domaine de prod.
3. Copier `STRAVA_CLIENT_ID` / `STRAVA_CLIENT_SECRET` dans `.env.local`.

### TrainingPeaks (non officiel)

TrainingPeaks n'a pas d'API publique pour un usage personnel. L'app utilise donc le cookie
de session `Production_tpAuth`, à récupérer manuellement :

1. Se connecter sur https://app.trainingpeaks.com dans un navigateur.
2. Ouvrir les outils de développement (F12) → onglet Application/Stockage → Cookies.
3. Copier la valeur du cookie `Production_tpAuth`.
4. Le coller dans **Réglages → TrainingPeaks** de l'app.

Ce cookie expire régulièrement (session TrainingPeaks) : quand la synchronisation échoue
avec un message "cookie invalide/expiré", il suffit de répéter l'opération et de coller la
nouvelle valeur.

**Important — fragilité connue** : cette intégration s'appuie sur l'API interne que le site
web de TrainingPeaks utilise (`tpapi.trainingpeaks.com`), et non sur une API publique
documentée. TrainingPeaks peut faire évoluer ces endpoints/le format des réponses sans
préavis. Si la synchronisation TrainingPeaks casse après un changement côté TrainingPeaks :

1. Ouvrir TrainingPeaks dans un navigateur, DevTools → Network, filtrer sur `tpapi.trainingpeaks.com`.
2. Recharger le calendrier/dashboard TrainingPeaks et repérer les requêtes XHR utilisées.
3. Mettre à jour les constantes d'URL en haut de `src/lib/trainingpeaks.ts` en conséquence.

## Déploiement

### Local / serveur toujours actif (recommandé)

L'app utilise SQLite (fichier `data/training.db` par défaut, voir `DATABASE_PATH`). C'est le
mode de déploiement recommandé : `npm run build && npm run start` sur un serveur, une VM, ou
un conteneur avec un disque persistant.

### Vercel

Déployable sur Vercel (`npm run build`), mais **attention** : les fonctions serverless de
Vercel ont un système de fichiers éphémère et non partagé entre invocations. Le fichier
SQLite ne persistera donc pas de façon fiable (tokens Whoop/Strava, cookie TrainingPeaks et
historique synchronisé peuvent disparaître entre deux requêtes ou déploiements). Pour un
usage réel sur Vercel, il faudrait remplacer le stockage local par une base gérée compatible
(ex. Turso/libSQL, Postgres) — hors scope de cette version volontairement simple.

## Stack

- Next.js (App Router) + Tailwind CSS, mobile-first.
- SQLite (`better-sqlite3`), un seul utilisateur, pas d'auth.
- `recharts` pour les courbes de l'historique.

## Structure

```
src/
  app/
    dashboard/        Vue du jour : sommeil, récupération, charge, dernière séance, recommandation
    historique/        Liste des séances + courbes (charge, sommeil, récupération)
    reglages/          Connexions Whoop/Strava, cookie TrainingPeaks, sync manuelle
    api/
      auth/whoop|strava/         OAuth (redirect + callback)
      settings/                  Statut des connexions + gestion cookie TP
      sync/                      Déclenche une synchronisation de toutes les sources connectées
      dashboard/, history/       Données JSON (mêmes helpers que les pages serveur)
  lib/
    db.ts              SQLite : schéma + accès key/value pour les tokens/cookie
    whoop.ts           OAuth + sync Whoop
    strava.ts          OAuth + sync Strava
    trainingpeaks.ts   Client cookie-based TrainingPeaks (non officiel)
    recommendation.ts  Moteur de règles pour la suggestion de renforcement
    sync.ts            Orchestration des 3 syncs, isolant les erreurs par source
    dashboard.ts, history.ts, queries.ts   Assemblage des données pour l'UI
```

## Moteur de recommandation muscu

Implémenté dans `src/lib/recommendation.ts`, en pur JS (pas de ML), sur ce principe :

1. Un jour de repos complet est obligatoire chaque semaine, quelle que soit la récupération.
2. Une compétition ou séance qualité clé dans les 48h prime sur tout le reste (pas de muscu).
3. Récupération basse (< 34%) → repos. Récupération moyenne (34–66%) → activation
   légère/mobilité selon la charge. Récupération haute (≥ 67%) → muscu possible.
4. Charge élevée (TSB très négatif, ou strain élevé sur 3 jours) réduit quand même
   l'intensité proposée, même si la récupération est bonne.
5. Le focus proposé (gainage / renforcement général / pliométrie légère) tourne d'un jour à
   l'autre pour ne jamais répéter deux jours de suite, et exclut volontairement toute charge
   lourde — adapté à un jeune athlète 800/1500.
