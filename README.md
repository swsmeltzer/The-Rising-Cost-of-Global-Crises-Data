# Global Crisis Dashboard — Companion App

A small, installable phone app (Progressive Web App) that shows the same data as the
full `global_crisis_dashboard.html` report — the 10 time-series metrics and the 34
point-in-time key figures — in a searchable, offline-capable, phone-sized format.

It's built to be restricted to specific people (sign-in with Microsoft/OneDrive
account, checked against an allowlist you control) and to quietly check a "master"
copy of the data on GitHub each time it's opened, pulling down anything new.

**This project lives across two GitHub repos, by design:**
- This repo (**private**) — the app itself, including `api/allowlist.json`,
  which has real people's email addresses in it and should never be public.
- A second, small repo (**public**) — just the three files from `src/data/`.
  The dashboard's actual numbers aren't sensitive (they're already-public
  humanitarian statistics), and keeping them in a public repo is what lets the
  "check for updates" feature work with zero extra authentication.

See **DEPLOYMENT.md** for the full step-by-step guide, including creating both repos.

## What's in here

```
crisis-app/
├── src/                    ← the actual app (this is what gets deployed as the "app")
│   ├── index.html
│   ├── app.js               ← data loading, rendering, search, update-check logic
│   ├── styles.css
│   ├── config.js            ← ← ONE LINE you'll edit: where the "master" data lives
│   ├── manifest.json         (PWA install metadata)
│   ├── service-worker.js     (offline caching)
│   ├── staticwebapp.config.json  (Azure auth/access-control rules)
│   ├── 403.html              (shown to signed-in-but-not-allowlisted users)
│   ├── icons/
│   └── data/                 (bundled starter copy of the data — works offline
│                               immediately, even before any update-check runs)
├── api/                    ← a single small Azure Function backing the login check
│   ├── GetRoles/             (checks the signed-in user's email against allowlist.json)
│   ├── allowlist.json      ← ← THE FILE you'll edit to add/remove people
│   └── ...
├── README.md                (this file)
└── DEPLOYMENT.md            (step-by-step Azure setup)
```

## The two files you'll actually touch after this

1. **`api/allowlist.json`** — add or remove the email addresses of people allowed
   to open the app. One entry per person, their Microsoft/OneDrive email.
2. **`src/config.js`** — set `REMOTE_DATA_BASE_URL` to point at the **public data
   repo** (not this one) once it exists, so the app knows where to check for
   updates. Until this is set, the app works fine offline on its bundled copy, it
   just won't ever pull anything newer.

## How the update-check works

The app always ships with a working copy of the data in `src/data/`, so it's never
broken or empty on first open, even offline. Every time it's opened (and every 12
hours while left open), it quietly fetches `data/version.json` from the URL in
`config.js`. If the version number there is newer than what it has cached, it pulls
the new `timeseries.json` and `kpis.json` and updates itself — no app-store update,
no reinstall, just a normal background refresh. If there's no network, it silently
keeps using whatever it last had — never shows an error for being offline.

To publish a new version of the data: edit `data/timeseries.json` and/or
`data/kpis.json` (in the GitHub repo the app points to), bump `dataVersion` in
`data/version.json` to anything different from before, and push. The app picks it
up the next time it's opened.
