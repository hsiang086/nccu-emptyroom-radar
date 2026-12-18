(function () {
  "use strict";

  const configEl = document.getElementById("radar-config");
  const engine = window.NCCUStaticEngine;
  if (!configEl || !engine) return;

  const defaults = engine.defaultDayAndPeriod();

  const STYLE_URLS = {
    liberty: "https://tiles.openfreemap.org/styles/liberty",
    positron: "https://tiles.openfreemap.org/styles/positron",
    bright: "https://tiles.openfreemap.org/styles/bright"
  };

  const SHORT_NAMES = {
    GB: "綜北",
    GBS: "綜南",
    COM: "商院",
    LAW: "法院",
    RES: "研究",
    INF: "資訊",
    DY: "大勇",
    DR: "大仁",
    DZ: "大智",
    JT: "井塘",
    XS: "學思",
    YX: "逸仙",
    ZX: "志希",
    GF: "果夫",
    NEWS: "新聞",
    DHLIB: "達賢",
    SSIC: "社資",
    COMM: "傳院",
    DF: "道藩",
    BN: "百年",
    JTAO: "季陶",
    INTL: "國際",
    ARTS: "藝文"
  };

  const PAGE_SIZE = 40;

  const dayBtns = Array.from(document.querySelectorAll(".day-btn"));
  const periodBtns = Array.from(document.querySelectorAll(".period-btn"));
  const periodSlider = document.getElementById("period-slider");
  const readoutEl = document.getElementById("current-slot-readout");
  const playBtn = document.getElementById("play-sweep-btn");
  const playIcon = document.getElementById("play-sweep-icon");
  const playLabel = document.getElementById("play-sweep-label");
  const viewToggleBtn = document.getElementById("map-view-toggle-btn");

  const zoneSelect = document.getElementById("filter-zone");
  const originSelect = document.getElementById("filter-origin");
  const minFreeSelect = document.getElementById("filter-min-free");
  const sortSelect = document.getElementById("filter-sort");
  const outletsCheck = document.getElementById("filter-outlets");
  const acCheck = document.getElementById("filter-ac");
  const exportKmlBtn = document.getElementById("export-kml-btn");
  const navKmlLink = document.getElementById("nav-kml-link");

  const kpiTotalEl = document.getElementById("kpi-total-rooms");
  const kpiFreeEl = document.getElementById("kpi-free-rooms");
  const kpiBuildingsEl = document.getElementById("kpi-buildings-free");
  const roomsListEl = document.getElementById("rooms-list");

  const selectedText = document.getElementById("selected-building-text");
  const selectedActions = document.getElementById("selected-building-actions");
  const selectedDetailLink = document.getElementById("selected-building-detail-link");
  const clearBuildingBtn = document.getElementById("clear-building-btn");

  const mapContainer = document.getElementById("campus-map");
  const offlineFallback = document.getElementById("map-offline-fallback");
  const offlineChips = document.getElementById("offline-building-chips");

  const state = {
    day: defaults.day,
    period: defaults.period,
    selectedBuildingId: null,
    sweepTimer: null,
    lastData: null,
    lastFittedZone: null,
    visibleLimit: PAGE_SIZE,
    currentMapStyle: document.body.dataset.mapStyle || "liberty",
    currentViewMode: document.body.dataset.viewMode || "3d"
  };

  let map = null;
  let activeMarkers = [];
  let activePopup = null;

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function shortBuildingName(building) {
    const code = String(building.code || "").toUpperCase();
    if (SHORT_NAMES[code]) return SHORT_NAMES[code];
    return String(building.name || code).slice(0, 2);
  }

  function getDayLabel(dayNum) {
    const btn = dayBtns.find((b) => parseInt(b.dataset.day, 10) === dayNum);
    return btn ? btn.textContent.trim() : `週${dayNum}`;
  }

  function getPeriodInfo(periodCode) {
    const idx = periodBtns.findIndex((b) => b.dataset.period === periodCode);
    if (idx === -1) return { index: 0, label: `第${periodCode}節` };
    return {
      index: idx,
      label: periodBtns[idx].dataset.label || `第${periodCode}節`
    };
  }

  function syncScrubberUI() {
    dayBtns.forEach((btn) => {
      const active = parseInt(btn.dataset.day, 10) === state.day;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });

    const pInfo = getPeriodInfo(state.period);
    periodBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.period === state.period);
    });
    if (periodSlider) {
      periodSlider.value = String(pInfo.index);
    }
    if (readoutEl) {
      readoutEl.textContent = `${getDayLabel(state.day)} // ${pInfo.label}`;
    }
  }

  function handleKmlDownload(ev) {
    ev.preventDefault();
    if (state.lastData && state.lastData.buildings) {
      engine.downloadKml(state.lastData.buildings, state.day, state.period);
      return;
    }
    engine.loadCampusData().then((dataset) => {
      const zone = zoneSelect ? zoneSelect.value : "all";
      const data = engine.query(dataset, {
        day: state.day,
        period: state.period,
        zone
      });
      engine.downloadKml(data.buildings, state.day, state.period);
    });
  }

  if (exportKmlBtn) exportKmlBtn.addEventListener("click", handleKmlDownload);
  if (navKmlLink) navKmlLink.addEventListener("click", handleKmlDownload);

  function applyTweakChanges(detail) {
    if (!map) return;
    const nextStyle = (detail && detail.mapStyle) || document.body.dataset.mapStyle || "liberty";
    const nextView = (detail && detail.viewMode) || document.body.dataset.viewMode || "3d";

    if (STYLE_URLS[nextStyle] && nextStyle !== state.currentMapStyle) {
      state.currentMapStyle = nextStyle;
      map.setStyle(STYLE_URLS[nextStyle]);
    }

    if (nextView !== state.currentViewMode) {
      state.currentViewMode = nextView;
      map.easeTo({
        pitch: nextView === "2d" ? 0 : 32,
        bearing: nextView === "2d" ? 0 : -8,
        duration: 450
      });
    }
  }

  function initMap() {
    if (typeof window.maplibregl === "undefined" || !mapContainer) {
      if (mapContainer) mapContainer.style.display = "none";
      if (offlineFallback) offlineFallback.hidden = false;
      return;
    }

    const initialStyle = STYLE_URLS[state.currentMapStyle] || STYLE_URLS.liberty;
    const is2d = state.currentViewMode === "2d";

    try {
      map = new window.maplibregl.Map({
        container: "campus-map",
        style: initialStyle,
        center: [121.5752, 24.9850],
        zoom: 16.0,
        pitch: is2d ? 0 : 32,
        bearing: is2d ? 0 : -8,
        minZoom: 14.5,
        maxZoom: 19,
        antialias: true,
        preserveDrawingBuffer: true
      });

      map.addControl(
        new window.maplibregl.NavigationControl({
          showCompass: true,
          visualizePitch: true
        }),
        "top-left"
      );

      map.on("error", function (ev) {
        if (ev && ev.error && /style|Failed to fetch/i.test(String(ev.error.message || ""))) {
          if (offlineFallback) offlineFallback.hidden = false;
        }
      });
    } catch (_err) {
      if (offlineFallback) offlineFallback.hidden = false;
    }
  }

  function buildQueryOptions() {
    return {
      day: state.day,
      period: state.period,
      zone: zoneSelect ? zoneSelect.value : "all",
      origin: originSelect ? originSelect.value : "",
      min_free: minFreeSelect ? parseInt(minFreeSelect.value, 10) : 0,
      outlets: Boolean(outletsCheck && outletsCheck.checked),
      ac: Boolean(acCheck && acCheck.checked),
      sort: sortSelect ? sortSelect.value : "longest"
    };
  }

  async function fetchAndRender() {
    state.visibleLimit = PAGE_SIZE;
    syncScrubberUI();
    try {
      const dataset = await engine.loadCampusData();
      const data = engine.query(dataset, buildQueryOptions());
      state.lastData = data;
      renderAll(data);
    } catch (err) {
      roomsListEl.innerHTML = `<div class="empty-state">資料載入失敗（${escapeHtml(err.message)}），請稍後再試。</div>`;
    }
  }

  function openBuildingPopup(building) {
    if (!map || typeof window.maplibregl === "undefined") return;
    if (activePopup) {
      activePopup.remove();
      activePopup = null;
    }

    const uphillTag = building.is_uphill ? " [UPHILL]" : "";
    const detailHref = `building.html?id=${encodeURIComponent(building.id)}&day=${encodeURIComponent(state.day)}`;
    const popupHtml = `
      <div style="min-width:195px;font-family:var(--font-sans);">
        <div style="font-family:var(--font-mono);font-size:11px;color:#5560E5;">[${escapeHtml(building.code)}] ${escapeHtml(building.zone_label)} · ${escapeHtml(building.elevation_m)}m</div>
        <strong style="font-family:var(--font-display);font-size:16px;color:#1F2BE0;">${escapeHtml(building.name)}</strong>
        <div style="font-family:var(--font-mono);font-size:12px;color:#141B8F;margin:6px 0;border-top:1px solid rgba(31,43,224,0.18);padding-top:6px;">
          FREE: <strong>${escapeHtml(building.free_rooms)} / ${escapeHtml(building.total_rooms)}</strong><br>
          WALK: ${escapeHtml(building.walk_minutes)} min${escapeHtml(uphillTag)}
        </div>
        <a href="${escapeHtml(detailHref)}" style="font-family:var(--font-mono);font-size:12px;font-weight:500;color:#1F2BE0;">查看整棟課表 &rarr;</a>
      </div>
    `;

    activePopup = new window.maplibregl.Popup({ offset: 14, maxWidth: "240px" })
      .setLngLat([building.lng, building.lat])
      .setHTML(popupHtml)
      .addTo(map);
  }

  function fitAllBuildings(buildings, animate) {
    if (!map || !buildings || !buildings.length) return;
    let minLng = Infinity;
    let minLat = Infinity;
    let maxLng = -Infinity;
    let maxLat = -Infinity;
    buildings.forEach((b) => {
      if (b.lng < minLng) minLng = b.lng;
      if (b.lng > maxLng) maxLng = b.lng;
      if (b.lat < minLat) minLat = b.lat;
      if (b.lat > maxLat) maxLat = b.lat;
    });
    const is2d = state.currentViewMode === "2d";
    map.fitBounds(
      [
        [minLng, minLat],
        [maxLng, maxLat]
      ],
      {
        padding: { top: 48, bottom: 48, left: 56, right: 56 },
        maxZoom: 16.6,
        pitch: is2d ? 0 : 32,
        bearing: is2d ? 0 : -8,
        duration: animate ? 450 : 0
      }
    );
  }

  function selectBuilding(building, shouldOpenPopup) {
    const nextSelected =
      state.selectedBuildingId === building.id ? null : building.id;
    state.selectedBuildingId = nextSelected;
    state.visibleLimit = PAGE_SIZE;

    if (activePopup && !nextSelected) {
      activePopup.remove();
      activePopup = null;
    }

    if (state.lastData) {
      renderAll(state.lastData);
    }
    if (nextSelected && map) {
      map.flyTo({
        center: [building.lng, building.lat],
        zoom: 17.6,
        duration: 450
      });
      if (shouldOpenPopup) {
        openBuildingPopup(building);
      }
    } else if (!nextSelected && state.lastData) {
      fitAllBuildings(state.lastData.buildings || [], true);
    }
  }

  function renderMapBuildings(buildings) {
    if (offlineChips) {
      offlineChips.innerHTML = "";
      buildings.forEach((b) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `btn btn-sm ${state.selectedBuildingId === b.id ? "btn-primary" : ""}`;
        btn.textContent = `${shortBuildingName(b)} ${b.free_rooms}/${b.total_rooms}`;
        btn.title = `${b.name}（${b.code}）`;
        btn.addEventListener("click", () => selectBuilding(b, false));
        offlineChips.appendChild(btn);
      });
    }

    if (!map || typeof window.maplibregl === "undefined") return;

    activeMarkers.forEach((m) => m.remove());
    activeMarkers = [];

    buildings.forEach((b) => {
      const isSelected = state.selectedBuildingId === b.id;
      const level = b.status_level || "full";
      const shortName = shortBuildingName(b);

      const wrapper = document.createElement("div");
      wrapper.className = `nccu-marker-wrapper${isSelected ? " is-selected" : ""}`;
      wrapper.title = `${b.name}（${b.code}）· ${b.zone_label} · 空教室 ${b.free_rooms}/${b.total_rooms} · 步行約 ${b.walk_minutes} 分`;

      const badge = document.createElement("div");
      badge.className = `building-bubble ${level}${isSelected ? " selected is-selected" : ""}`;
      badge.innerHTML = `
        <span class="bubble-short">${escapeHtml(shortName)}</span>
        <span class="bubble-ratio">${escapeHtml(b.free_rooms)}/${escapeHtml(b.total_rooms)}</span>
      `;
      wrapper.appendChild(badge);

      wrapper.addEventListener("click", (ev) => {
        ev.stopPropagation();
        selectBuilding(b, true);
      });

      const marker = new window.maplibregl.Marker({
        element: wrapper,
        anchor: "center"
      })
        .setLngLat([b.lng, b.lat])
        .addTo(map);

      activeMarkers.push(marker);
    });

    const currentZone = zoneSelect ? zoneSelect.value : "all";
    if (buildings.length > 0 && state.lastFittedZone !== currentZone) {
      fitAllBuildings(buildings, false);
      state.lastFittedZone = currentZone;
    }
  }

  function renderScopeBanner(buildings, filteredCount) {
    if (!selectedText || !selectedActions) return;

    const selected = state.selectedBuildingId
      ? buildings.find((item) => item.id === state.selectedBuildingId)
      : null;

    if (selected) {
      selectedText.textContent = `${selected.name}（${selected.code}）· 空教室 ${selected.free_rooms} / ${selected.total_rooms} 間`;
      selectedActions.hidden = false;
      if (selectedDetailLink) {
        selectedDetailLink.href = `building.html?id=${encodeURIComponent(selected.id)}&day=${encodeURIComponent(state.day)}`;
      }
      return;
    }

    state.selectedBuildingId = null;
    selectedActions.hidden = true;
    const zoneVal = zoneSelect ? zoneSelect.value : "all";
    const scopeName =
      zoneVal === "lower"
        ? "山下校區推薦空教室"
        : zoneVal === "upper"
          ? "山上校區推薦空教室"
          : "全校推薦空教室";
    selectedText.textContent = `${scopeName} · ${getDayLabel(state.day)} 第 ${state.period} 節（共 ${filteredCount} 間）`;
  }

  function renderRoomsList(rooms) {
    const filtered = state.selectedBuildingId
      ? rooms.filter((r) => r.building_id === state.selectedBuildingId)
      : rooms;

    if (!filtered.length) {
      roomsListEl.innerHTML = `
        <div class="empty-state">
          NO MATCHING ROOMS — 目前條件下沒有符合的空教室，請調整最少空堂、校區或節次篩選。
        </div>
      `;
      return 0;
    }

    const shownRooms = filtered.slice(0, state.visibleLimit);
    const html = shownRooms
      .map((r) => {
        const freeLabel = r.is_free
          ? `FREE ${escapeHtml(r.free_minutes)} MIN (${escapeHtml(r.free_periods_count)}P)`
          : "OCCUPIED";
        const freeClass = r.is_free ? "" : "occupied";

        const nextClassText = r.next_class
          ? `NEXT: 第${escapeHtml(r.next_class.period)}節 ${escapeHtml(r.next_class.start_time)}《${escapeHtml(r.next_class.course_name)}》`
          : "NEXT: 今日後續無課";

        const timelineHtml = (r.day_timeline || [])
          .map((slot) => {
            const isCurrent = slot.code === state.period ? "current" : "";
            const isFree = slot.is_free ? "free" : "";
            const tip = slot.is_free
              ? `第 ${slot.code} 節：空教室`
              : `第 ${slot.code} 節：${slot.course_name || "上課中"}`;
            return `<div class="mini-slot ${isFree} ${isCurrent}" title="${escapeHtml(tip)}"></div>`;
          })
          .join("");

        const amenityChips = [];
        if (r.has_outlets) amenityChips.push('<span class="chip">[OUTLET] 有插座</span>');
        if (r.has_ac) amenityChips.push('<span class="chip">[AC] 有冷氣</span>');
        if (r.has_projector) amenityChips.push('<span class="chip chip-faint">[PROJ] 投影機</span>');
        if (r.is_uphill) amenityChips.push('<span class="chip chip-dashed">↑ [UPHILL] 需爬坡</span>');

        const reportsHtml = (r.active_reports || [])
          .map((rep) => {
            const comment = rep.comment ? `：${escapeHtml(rep.comment)}` : "";
            return `<span class="chip chip-report" title="${escapeHtml(rep.reporter_name)} 回報">[REPORT · ${escapeHtml(rep.status_label)}]${comment}</span>`;
          })
          .join("");

        return `
          <article class="room-card">
            <div class="room-card-head">
              <div>
                <div class="room-title">
                  <h3>${escapeHtml(r.building_name)} ${escapeHtml(r.room_number)}</h3>
                  <span class="chip chip-faint">${escapeHtml(r.room_type_label)} · ${escapeHtml(r.capacity)}P</span>
                </div>
                <div class="room-meta">
                  <span>${escapeHtml(r.zone_label)} · ${escapeHtml(r.floor)}F</span>
                  <span>WALK ${escapeHtml(r.walk_minutes)} MIN</span>
                  <span>${nextClassText}</span>
                </div>
              </div>
              <span class="free-duration-pill ${freeClass}">${freeLabel}</span>
            </div>

            <div class="mini-timeline" aria-label="當日16節空堂時間軸">
              ${timelineHtml}
            </div>

            <div class="room-card-foot">
              <div class="badge-row">
                ${amenityChips.join("")}
                ${reportsHtml}
              </div>
              <a href="${escapeHtml(r.detail_url)}" class="btn btn-sm">週課表 / 回報 &rarr;</a>
            </div>
          </article>
        `;
      })
      .join("");

    let paginationHtml = "";
    if (filtered.length > shownRooms.length) {
      paginationHtml = `
        <div class="rooms-pagination-bar">
          <button type="button" id="load-more-rooms-btn" class="btn btn-sm">[載入更多教室 · 已顯示 ${shownRooms.length} / ${filtered.length}]</button>
          <button type="button" id="show-all-rooms-btn" class="btn btn-sm btn-primary">[顯示全部 (${filtered.length})]</button>
        </div>
      `;
    }

    roomsListEl.innerHTML = html + paginationHtml;

    const loadMoreBtn = document.getElementById("load-more-rooms-btn");
    if (loadMoreBtn) {
      loadMoreBtn.addEventListener("click", () => {
        state.visibleLimit += PAGE_SIZE;
        if (state.lastData) {
          const count = renderRoomsList(state.lastData.rooms || []);
          renderScopeBanner(state.lastData.buildings || [], count);
        }
      });
    }

    const showAllBtn = document.getElementById("show-all-rooms-btn");
    if (showAllBtn) {
      showAllBtn.addEventListener("click", () => {
        state.visibleLimit = filtered.length;
        if (state.lastData) {
          const count = renderRoomsList(state.lastData.rooms || []);
          renderScopeBanner(state.lastData.buildings || [], count);
        }
      });
    }

    return filtered.length;
  }

  function renderAll(data) {
    const summary = data.summary || {};
    if (kpiTotalEl) kpiTotalEl.textContent = summary.total_rooms ?? 0;
    if (kpiFreeEl) kpiFreeEl.textContent = summary.free_rooms ?? 0;
    if (kpiBuildingsEl) kpiBuildingsEl.textContent = summary.buildings_with_free ?? 0;

    const buildings = data.buildings || [];
    const rooms = data.rooms || [];

    renderMapBuildings(buildings);
    const filteredCount = renderRoomsList(rooms);
    renderScopeBanner(buildings, filteredCount);
  }

  function stopSweep() {
    if (state.sweepTimer) {
      clearInterval(state.sweepTimer);
      state.sweepTimer = null;
    }
    if (playIcon) playIcon.textContent = "[PLAY]";
    if (playLabel) playLabel.textContent = "時光掃描";
  }

  function toggleSweep() {
    if (state.sweepTimer) {
      stopSweep();
      return;
    }
    if (playIcon) playIcon.textContent = "[PAUSE]";
    if (playLabel) playLabel.textContent = "暫停掃描";

    state.sweepTimer = setInterval(() => {
      const currentIdx = periodBtns.findIndex((b) => b.dataset.period === state.period);
      const nextIdx = (currentIdx + 1) % periodBtns.length;
      state.period = periodBtns[nextIdx].dataset.period;
      fetchAndRender();
    }, 1400);
  }

  dayBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      stopSweep();
      state.day = parseInt(btn.dataset.day, 10);
      fetchAndRender();
    });
  });

  periodBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      stopSweep();
      state.period = btn.dataset.period;
      fetchAndRender();
    });
  });

  if (periodSlider) {
    periodSlider.addEventListener("input", () => {
      stopSweep();
      const idx = parseInt(periodSlider.value, 10);
      if (periodBtns[idx]) {
        state.period = periodBtns[idx].dataset.period;
        fetchAndRender();
      }
    });
  }

  if (playBtn) {
    playBtn.addEventListener("click", toggleSweep);
  }

  if (viewToggleBtn) {
    viewToggleBtn.addEventListener("click", () => {
      const nextMode = state.currentViewMode === "2d" ? "3d" : "2d";
      window.dispatchEvent(new CustomEvent("nccu:set-view-mode", { detail: nextMode }));
    });
  }

  [zoneSelect, originSelect, minFreeSelect, sortSelect, outletsCheck, acCheck].forEach((el) => {
    if (el) {
      el.addEventListener("change", fetchAndRender);
    }
  });

  if (clearBuildingBtn) {
    clearBuildingBtn.addEventListener("click", () => {
      state.selectedBuildingId = null;
      state.visibleLimit = PAGE_SIZE;
      if (activePopup) {
        activePopup.remove();
        activePopup = null;
      }
      if (state.lastData) {
        renderAll(state.lastData);
        fitAllBuildings(state.lastData.buildings || [], true);
      }
    });
  }

  window.addEventListener("nccu:tweak-change", (ev) => {
    applyTweakChanges(ev.detail);
  });

  initMap();
  fetchAndRender();
})();
