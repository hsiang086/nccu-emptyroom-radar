(function () {
  "use strict";

  const STORAGE_KEY = "nccu_radar_tweaks_v4";
  const DEFAULTS = {
    mapStyle: "liberty",
    viewMode: "3d",
    signal: "riso",
    grid: "grid",
  };
  const VALID_MAP_STYLES = new Set(["liberty", "positron", "bright"]);
  const VALID_VIEW_MODES = new Set(["3d", "2d"]);

  function migrateMapStyle(val) {
    if (VALID_MAP_STYLES.has(val)) return val;
    return DEFAULTS.mapStyle;
  }

  function loadPrefs() {
    try {
      const raw =
        window.localStorage.getItem(STORAGE_KEY) ||
        window.localStorage.getItem("nccu_radar_tweaks_v3") ||
        window.localStorage.getItem("nccu_radar_tweaks_v2") ||
        window.localStorage.getItem("nccu_radar_tweaks_v1");
      if (!raw) return { ...DEFAULTS };
      const parsed = { ...DEFAULTS, ...JSON.parse(raw) };
      parsed.mapStyle = migrateMapStyle(parsed.mapStyle);
      if (!VALID_VIEW_MODES.has(parsed.viewMode)) {
        parsed.viewMode = DEFAULTS.viewMode;
      }
      return parsed;
    } catch (_err) {
      return { ...DEFAULTS };
    }
  }

  function savePrefs(prefs) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (_err) {
      // Ignore storage errors in restricted environments
    }
  }

  function applyPrefs(prefs) {
    document.body.dataset.mapStyle = prefs.mapStyle;
    document.body.dataset.viewMode = prefs.viewMode;
    document.body.dataset.signal = prefs.signal;
    document.body.dataset.grid = prefs.grid;

    document.querySelectorAll("[data-tweak-key]").forEach((btn) => {
      const key = btn.dataset.tweakKey;
      const val = btn.dataset.tweakValue;
      const isActive = prefs[key] === val;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });

    const viewToggleBtn = document.getElementById("map-view-toggle-btn");
    if (viewToggleBtn) {
      const is3d = prefs.viewMode !== "2d";
      viewToggleBtn.textContent = is3d ? "3D 立體" : "2D 平面";
      viewToggleBtn.setAttribute("aria-pressed", is3d ? "true" : "false");
    }

    window.dispatchEvent(new CustomEvent("nccu:tweak-change", { detail: { ...prefs } }));
  }

  const toggleBtn = document.getElementById("tweaks-toggle-btn");
  const panel = document.getElementById("tweaks-panel");
  const closeBtn = document.getElementById("tweaks-close-btn");

  let prefs = loadPrefs();
  applyPrefs(prefs);
  savePrefs(prefs);

  function setPanelOpen(open) {
    if (!panel || !toggleBtn) return;
    panel.hidden = !open;
    toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  if (toggleBtn && panel) {
    toggleBtn.addEventListener("click", () => {
      setPanelOpen(panel.hidden);
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      setPanelOpen(false);
    });
  }

  function setPreference(key, val) {
    prefs = { ...prefs, [key]: val };
    applyPrefs(prefs);
    savePrefs(prefs);
  }

  document.querySelectorAll("[data-tweak-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setPreference(btn.dataset.tweakKey, btn.dataset.tweakValue);
    });
  });

  window.addEventListener("nccu:set-view-mode", (ev) => {
    const mode = ev.detail && VALID_VIEW_MODES.has(ev.detail) ? ev.detail : "3d";
    setPreference("viewMode", mode);
  });
})();
