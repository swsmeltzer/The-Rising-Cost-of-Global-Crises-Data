(function () {
  "use strict";

  const CFG = window.APP_CONFIG || { REMOTE_DATA_BASE_URL: "", UPDATE_CHECK_INTERVAL_HOURS: 12 };
  const LS_KEYS = {
    timeseries: "crisisapp.timeseries",
    kpis: "crisisapp.kpis",
    version: "crisisapp.dataVersion",
    lastCheck: "crisisapp.lastCheckTs",
    lastSync: "crisisapp.lastSyncTs",
  };

  const root = document.getElementById("appRoot");
  const seriesPane = document.getElementById("seriesPane");
  const kpiPane = document.getElementById("kpiPane");
  const emptyState = document.getElementById("emptyState");
  const searchBox = document.getElementById("searchBox");
  const searchCount = document.getElementById("searchCount");
  const syncStatus = document.getElementById("syncStatus");
  const dataVersionLabel = document.getElementById("dataVersionLabel");
  const lastSyncedLabel = document.getElementById("lastSyncedLabel");
  const themeToggle = document.getElementById("themeToggle");

  let timeseries = null;
  let kpis = null;
  let activeTab = "series";

  /* ------------------------------ theme ------------------------------ */
  themeToggle.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("crisisapp.theme", next);
  });
  (function initTheme() {
    const saved = localStorage.getItem("crisisapp.theme");
    if (saved) document.documentElement.setAttribute("data-theme", saved);
  })();

  /* ------------------------------ tabs ------------------------------ */
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeTab = btn.dataset.tab;
      seriesPane.style.display = activeTab === "series" ? "" : "none";
      kpiPane.style.display = activeTab === "kpis" ? "" : "none";
      applySearch();
    });
  });

  /* ------------------------------ data loading ------------------------------ */
  async function loadBundled(name) {
    const res = await fetch(`data/${name}.json`, { cache: "no-store" });
    if (!res.ok) throw new Error(`Failed to load bundled ${name}`);
    return res.json();
  }

  function readCache() {
    try {
      const ts = localStorage.getItem(LS_KEYS.timeseries);
      const kp = localStorage.getItem(LS_KEYS.kpis);
      if (ts && kp) return { timeseries: JSON.parse(ts), kpis: JSON.parse(kp) };
    } catch (e) { /* corrupt cache, ignore */ }
    return null;
  }

  function writeCache(tsData, kpData, version) {
    try {
      localStorage.setItem(LS_KEYS.timeseries, JSON.stringify(tsData));
      localStorage.setItem(LS_KEYS.kpis, JSON.stringify(kpData));
      if (version) localStorage.setItem(LS_KEYS.version, version);
      localStorage.setItem(LS_KEYS.lastSync, String(Date.now()));
    } catch (e) { /* storage full or unavailable — app still works from memory */ }
  }

  async function initialLoad() {
    // 1. Instant paint from whatever's cached locally, if anything.
    const cached = readCache();
    if (cached) {
      timeseries = cached.timeseries;
      kpis = cached.kpis;
      render();
      setSyncStatus("cached", localStorage.getItem(LS_KEYS.lastSync));
    }

    // 2. If nothing cached yet, load the bundled copy that shipped with the app —
    //    this always works, even fully offline on first-ever open.
    if (!cached) {
      try {
        const [tsData, kpData] = await Promise.all([loadBundled("timeseries"), loadBundled("kpis")]);
        timeseries = tsData; kpis = kpData;
        const versionInfo = await loadBundled("version").catch(() => null);
        writeCache(tsData, kpData, versionInfo ? versionInfo.dataVersion : null);
        render();
        setSyncStatus("bundled", Date.now());
      } catch (e) {
        setSyncStatus("error");
        return;
      }
    }

    // 3. Regardless, try a background check against the remote "master" copy.
    checkForUpdates();
  }

  async function checkForUpdates(force) {
    if (!CFG.REMOTE_DATA_BASE_URL) { setSyncStatus(readCache() ? "cached-only" : "bundled-only"); return; }

    const lastCheck = Number(localStorage.getItem(LS_KEYS.lastCheck) || 0);
    const intervalMs = (CFG.UPDATE_CHECK_INTERVAL_HOURS || 12) * 3600 * 1000;
    if (!force && Date.now() - lastCheck < intervalMs) return;

    try {
      const res = await fetch(`${CFG.REMOTE_DATA_BASE_URL}/version.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("version check failed");
      const remote = await res.json();
      localStorage.setItem(LS_KEYS.lastCheck, String(Date.now()));

      const localVersion = localStorage.getItem(LS_KEYS.version);
      if (remote.dataVersion && remote.dataVersion !== localVersion) {
        const [tsData, kpData] = await Promise.all([
          fetch(`${CFG.REMOTE_DATA_BASE_URL}/timeseries.json`, { cache: "no-store" }).then((r) => r.json()),
          fetch(`${CFG.REMOTE_DATA_BASE_URL}/kpis.json`, { cache: "no-store" }).then((r) => r.json()),
        ]);
        timeseries = tsData; kpis = kpData;
        writeCache(tsData, kpData, remote.dataVersion);
        render();
        setSyncStatus("updated", Date.now());
      } else {
        setSyncStatus("current", localStorage.getItem(LS_KEYS.lastSync));
      }
    } catch (e) {
      // Offline or unreachable — silently keep using what's cached. Not an error state.
      setSyncStatus(readCache() ? "offline" : "bundled-only");
    }
  }

  function setSyncStatus(state, ts) {
    const version = localStorage.getItem(LS_KEYS.version) || "bundled";
    dataVersionLabel.textContent = version;
    if (ts) lastSyncedLabel.textContent = new Date(Number(ts)).toLocaleString();
    syncStatus.classList.remove("updated", "offline");
    const map = {
      cached: "Loaded from device",
      bundled: "Loaded (first run)",
      "bundled-only": "Offline copy — no update source set",
      "cached-only": "Offline copy — no update source set",
      updated: "Data updated ✓",
      current: "Up to date",
      offline: "Offline — using saved data",
      error: "Couldn't load data",
    };
    syncStatus.textContent = map[state] || "";
    if (state === "updated") syncStatus.classList.add("updated");
    if (state === "offline") syncStatus.classList.add("offline");
  }

  /* ------------------------------ rendering: time series ------------------------------ */
  function drawSparkline(canvas, dataObj, color) {
    const years = Object.keys(dataObj).map(Number).sort((a, b) => a - b);
    const values = years.map((y) => dataObj[y]);
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 300, h = 46;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const min = Math.min(...values), max = Math.max(...values);
    const pad = 3;
    const xStep = (w - pad * 2) / Math.max(1, values.length - 1);
    ctx.beginPath();
    values.forEach((v, i) => {
      const x = pad + i * xStep;
      const y = max === min ? h / 2 : h - pad - ((v - min) / (max - min)) * (h - pad * 2);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.lineJoin = "round"; ctx.stroke();
  }

  function seriesCard(key, s) {
    const div = document.createElement("div");
    div.className = "card";
    div.dataset.search = [s.label, key, s.source, s.unit].join(" ").toLowerCase();
    const years = Object.keys(s.data).map(Number).sort((a, b) => a - b);
    const latestYear = years[years.length - 1];
    const latestVal = s.data[latestYear];
    const colorIdx = (Math.abs(hashCode(key)) % 5) + 1;
    div.innerHTML = `
      <div class="card-label">${escapeHtml(s.label)}</div>
      <div class="card-value">${formatValue(latestVal, s.unit)} <span style="font-size:12px;color:var(--text-muted);font-weight:500;">in ${latestYear}</span></div>
      <div class="spark-wrap"><canvas></canvas></div>
      <div class="spark-stats"><span>${years[0]}</span><span>${years[years.length - 1]}</span></div>
      <div class="card-meta"><strong>Source:</strong> ${escapeHtml(s.source)} · updates ${escapeHtml(s.update_cadence || "periodically")}</div>
      ${s.caveat ? `<div class="card-note">${escapeHtml(s.caveat)}</div>` : ""}
    `;
    seriesPane.appendChild(div);
    const canvas = div.querySelector("canvas");
    requestAnimationFrame(() => drawSparkline(canvas, s.data, `var(--series-${colorIdx})`));
  }

  function renderSeriesPane() {
    seriesPane.innerHTML = "";
    if (!timeseries || !timeseries.series) return;
    Object.entries(timeseries.series).forEach(([key, s]) => seriesCard(key, s));
  }

  /* ------------------------------ rendering: KPIs ------------------------------ */
  function kpiCard(k) {
    const div = document.createElement("div");
    div.className = "card";
    div.dataset.search = [k.label, k.section, k.source, k.note].filter(Boolean).join(" ").toLowerCase();
    div.innerHTML = `
      <div class="card-label">${escapeHtml(k.label)}</div>
      <div class="card-value">${escapeHtml(String(k.value))} <span style="font-size:12px;color:var(--text-muted);font-weight:500;">${escapeHtml(k.unit || "")}</span></div>
      <div class="card-meta"><strong>${escapeHtml(k.section)}</strong> · ${escapeHtml(k.source)} · as of ${escapeHtml(k.as_of)}</div>
      ${k.note ? `<div class="card-note">${escapeHtml(k.note)}</div>` : ""}
    `;
    return div;
  }

  function renderKpiPane() {
    kpiPane.innerHTML = "";
    if (!kpis || !kpis.kpis) return;
    const groups = {};
    kpis.kpis.forEach((k) => { (groups[k.section] = groups[k.section] || []).push(k); });
    Object.entries(groups).forEach(([section, items]) => {
      const label = document.createElement("div");
      label.className = "group-label";
      label.textContent = section;
      label.dataset.grouplabel = section.toLowerCase();
      kpiPane.appendChild(label);
      items.forEach((k) => kpiPane.appendChild(kpiCard(k)));
    });
  }

  function render() {
    renderSeriesPane();
    renderKpiPane();
    applySearch();
  }

  /* ------------------------------ search ------------------------------ */
  function applySearch() {
    const q = searchBox.value.trim().toLowerCase();
    const pane = activeTab === "series" ? seriesPane : kpiPane;
    const cards = pane.querySelectorAll(".card");
    let visible = 0;
    cards.forEach((c) => {
      const match = !q || (c.dataset.search || "").includes(q);
      c.classList.toggle("hidden", !match);
      if (match) visible++;
    });
    // hide/show group labels in the KPI pane based on whether any child is visible
    if (activeTab === "kpis") {
      let lastLabel = null;
      Array.from(kpiPane.children).forEach((el) => {
        if (el.classList.contains("group-label")) { lastLabel = el; lastLabel.style.display = "none"; }
        else if (!el.classList.contains("hidden") && lastLabel) { lastLabel.style.display = ""; }
      });
    }
    searchCount.textContent = q ? `${visible} match${visible === 1 ? "" : "es"}` : "";
    emptyState.style.display = q && visible === 0 ? "" : "none";
  }
  searchBox.addEventListener("input", applySearch);

  /* ------------------------------ helpers ------------------------------ */
  function escapeHtml(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function hashCode(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h << 5) - h + str.charCodeAt(i) | 0; return h; }
  function formatValue(v, unit) {
    if (typeof v !== "number") return String(v);
    if (Math.abs(v) >= 1e9) return (v / 1e9).toFixed(2) + "B";
    if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(2) + "M";
    if (Math.abs(v) >= 1e3) return (v / 1e3).toFixed(1) + "K";
    return v.toLocaleString();
  }

  /* ------------------------------ PWA install prompt ------------------------------ */
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    document.getElementById("installBanner").classList.add("show");
  });
  document.getElementById("installBtn").addEventListener("click", async () => {
    document.getElementById("installBanner").classList.remove("show");
    if (deferredPrompt) { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; }
  });

  /* ------------------------------ service worker ------------------------------ */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("service-worker.js").catch(() => {});
    });
  }

  /* ------------------------------ periodic re-check while app is open ------------------------------ */
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForUpdates();
  });

  initialLoad();
})();
