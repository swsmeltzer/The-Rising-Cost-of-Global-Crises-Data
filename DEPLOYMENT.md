# Deploying the app — step by step

This walks through getting the app live on Azure, restricted to specific
Microsoft/OneDrive accounts. It assumes no prior Azure experience. Budget about
30-45 minutes for the first time through; it's mostly clicking through setup
screens, not writing code.

Total cost: **$0**, as long as you stay on Azure's free tiers (this app is far too
small to hit any free-tier limit).

---

## Part 1 — Get this code onto GitHub

You'll actually create **two repositories** here — this is the one piece of the
setup that isn't just "click next." Here's why: `api/allowlist.json` holds real
people's email addresses, and that needs to stay private. But the dashboard's
actual data (disaster counts, refugee figures, etc.) is already public
information, and the simplest version of the "check for updates" feature relies
on being able to fetch it from GitHub with no login required. Splitting these
into two repos gets you both — a genuinely access-controlled app, and a simple,
free update mechanism — without needing to manage any extra access tokens.

1. **Create the main app repo — set its visibility to Private.**
   This holds everything: `src/`, `api/` (including `allowlist.json`), and these
   docs. Push the entire `crisis-app/` folder to it.
   - If you're comfortable with git: `git init`, `git add .`, `git commit -m "Initial commit"`,
     then follow GitHub's instructions to push to your new repo.
   - If you're not: GitHub's website lets you drag-and-drop a folder to upload it
     directly through the browser (on the repo's page, "Add file" → "Upload files").
2. **Create a second, small repo — set its visibility to Public.**
   Name it something like `crisis-dashboard-data`. Into it, push just the three
   files from `src/data/`: `timeseries.json`, `kpis.json`, `version.json`. That's
   all it needs to contain. Because this repo is public, anyone who found the URL
   could see these three JSON files — but since they're already public statistics
   (the same numbers published by EM-DAT, UNHCR, FAO, etc.), that's not a real
   exposure. Nobody can reach the app itself from this repo; it's purely a data
   source the app checks for updates.

From here on, "your repo" in this guide means the private app repo, unless a
step specifically says the data repo.

---

## Part 2 — Register the app for Microsoft sign-in

This is what lets people log in with their existing Microsoft/OneDrive account.

1. Go to [portal.azure.com](https://portal.azure.com) and sign in (this creates
   your free Azure account on first visit if you don't have one yet — it'll ask
   for a credit card for identity verification, but nothing in this guide incurs
   a charge).
2. Search the top bar for **"App registrations"** → **New registration**.
3. Name it anything (e.g. "Crisis Dashboard Login").
4. Under **Supported account types**, choose **"Accounts in any organizational
   directory and personal Microsoft accounts"** — this is the option that lets
   both personal OneDrive accounts and work/school accounts sign in.
5. Leave **Redirect URI** blank for now — you'll come back and add it in Part 4,
   once you know the app's URL.
6. Click **Register**. On the overview page that appears, copy the
   **Application (client) ID** somewhere safe — you'll need it in Part 3.
7. In the left sidebar, go to **Certificates & secrets** → **New client secret**.
   Give it any description, choose an expiry (24 months is fine), click **Add**.
   **Immediately copy the secret's "Value"** (not the Secret ID) — it's only shown
   once, and you'll need it in Part 3.

---

## Part 3 — Create the Azure Static Web App

1. In the Azure portal, search **"Static Web Apps"** → **Create**.
2. Fill in:
   - **Subscription / Resource group**: create a new resource group if you don't
     have one (e.g. "crisis-dashboard-rg").
   - **Name**: anything (e.g. "crisis-dashboard").
   - **Plan type**: **Free**.
   - **Region**: whichever is closest to you.
   - **Deployment source**: **GitHub** — sign in and authorize Azure, then pick
     the **private app repo** (not the data repo) and its branch, from Part 1.
     When authorizing, Azure will ask for permission to access your GitHub
     repos — this is normal and required even for a private repo.
   - **Build presets**: choose **Custom**. Set:
     - **App location**: `/src`
     - **Api location**: `/api`
     - **Output location**: *(leave blank)*
3. Click **Review + create**, then **Create**. Azure will automatically add a
   GitHub Actions workflow file to your repo and kick off the first deployment —
   this takes a few minutes. You can watch progress under the **Actions** tab of
   your GitHub repo.
4. Once deployed, go to the resource's **Overview** page in Azure and copy its
   URL (something like `https://<random-name>.azurestaticapps.net`).

---

## Part 4 — Connect the login registration to the live app

1. Back in **App registrations** → your app → **Authentication** → **Add a platform**
   → **Web**.
2. For **Redirect URI**, enter your app's URL from Part 3 plus
   `/.auth/login/aad/callback` — e.g.
   `https://<random-name>.azurestaticapps.net/.auth/login/aad/callback`.
3. Save.
4. Now go to your **Static Web App** resource in Azure → **Configuration** (left
   sidebar) → **Application settings** → **Add**:
   - Name: `AAD_CLIENT_ID` → Value: the Application (client) ID from Part 2.
   - Name: `AAD_CLIENT_SECRET` → Value: the client secret value from Part 2.
5. Click **Save**.

---

## Part 5 — Add the people who should have access

1. Open `api/allowlist.json` in your GitHub repo (use GitHub's web editor — click
   the file, then the pencil icon).
2. Replace the example entries with the real email addresses of everyone who
   should be able to open the app (their Microsoft/OneDrive email — personal
   accounts and work accounts both work).
3. Commit the change directly to your main branch. This triggers a new deployment
   automatically (a minute or two).

To add or remove someone later, just repeat this step.

---

## Part 6 — Point the app at the public data repo for updates

1. In `src/config.js` (in the **private app repo**), set:
   ```js
   const REMOTE_DATA_BASE_URL = "https://raw.githubusercontent.com/<your-username>/<your-data-repo>/main";
   ```
   — using the **public data repo** you created in Part 1 (`crisis-dashboard-data`
   or whatever you named it), not the private app repo.
2. Commit and push (to the private app repo — this file lives with the app code).
3. From now on, publishing a data update means: edit `timeseries.json` and/or
   `kpis.json` **in the public data repo**, bump `dataVersion` in `version.json`
   to anything different from before, and push. The app picks it up the next
   time it's opened — no reinstall, no touching the private repo at all.

---

## Part 7 — Try it

1. Visit your app's URL (from Part 3) on your phone's browser.
2. Sign in with a Microsoft account that's in `allowlist.json`.
3. You should land on the dashboard. On iPhone, use the Share button → "Add to
   Home Screen"; on Android, Chrome will usually offer an "Install app" banner
   automatically (the app also shows its own install prompt).
4. Test with an account *not* on the allowlist to confirm it's correctly blocked
   (you should land on the "Access restricted" page).

---

## Troubleshooting

- **Stuck in a login loop**: double-check the redirect URI in Part 4 exactly
  matches your app's real URL, including `https://` and no trailing slash before
  `/.auth/...`.
- **"Access restricted" for someone who should be allowed**: check
  `api/allowlist.json` for typos, and confirm they're signing in with the same
  email address that's listed (some people have multiple Microsoft accounts).
- **Data never updates**: confirm `REMOTE_DATA_BASE_URL` in `src/config.js` points
  at the **public data repo** (not the private app repo — a private repo's raw
  files aren't fetchable without extra authentication this app doesn't have, and
  the request will silently fail and fall back to cached data), and that
  `dataVersion` in `version.json` was actually changed — the app only
  re-downloads when that value differs from what it has cached.
- **Accidentally put real emails in a public repo**: if `api/allowlist.json` ever
  ends up pushed to a public repo (e.g. you started over and mixed this up),
  treat those email addresses as exposed — remove the file/repo and know that
  their presence there was public in the meantime. This is exactly the mistake
  the two-repo split in Part 1 is meant to prevent.
