(function () {
  "use strict";

  const engine = window.NCCUStaticEngine;
  if (!engine) return;

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showAlert(kind, text) {
    const container = document.getElementById("messages-container");
    if (!container) return;
    container.hidden = false;
    const alertEl = document.createElement("div");
    alertEl.className = `alert alert-${kind}`;
    alertEl.innerHTML = `<span>${escapeHtml(text)}</span><button type="button" class="alert-close" aria-label="關閉訊息">× CLOSE</button>`;
    alertEl.querySelector(".alert-close").addEventListener("click", () => {
      alertEl.remove();
      if (!container.children.length) container.hidden = true;
    });
    container.appendChild(alertEl);
  }

  function formatDateShort(isoStr) {
    if (!isoStr) return "";
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Taipei",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(d);
    const m = {};
    parts.forEach((p) => { m[p.type] = p.value; });
    return `${m.month}/${m.day} ${m.hour}:${m.minute}`;
  }

  function formatTimeShort(isoStr) {
    if (!isoStr) return "";
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Taipei",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(d);
    const m = {};
    parts.forEach((p) => { m[p.type] = p.value; });
    return `${m.hour}:${m.minute}`;
  }

  const params = new URLSearchParams(window.location.search);
  const defaults = engine.defaultDayAndPeriod();

  const navKmlLink = document.getElementById("nav-kml-link");
  if (navKmlLink) {
    navKmlLink.addEventListener("click", (ev) => {
      ev.preventDefault();
      engine.loadCampusData().then((dataset) => {
        const res = engine.query(dataset, { day: defaults.day, period: defaults.period });
        engine.downloadKml(res.buildings, defaults.day, defaults.period);
      });
    });
  }

  function renderReports(dataset, roomId) {
    const container = document.getElementById("room-reports-container");
    const byRoom = engine.getActiveReportsByRoom(dataset);
    const activeReports = byRoom[roomId] || [];

    if (!activeReports.length) {
      container.innerHTML =
        '<p style="color: var(--ink-soft); font-size: 0.88rem; margin: 0 0 1rem;">目前無有效回報，歡迎協助回報現場門鎖、冷氣或人潮狀況。</p>';
      return;
    }

    const itemsHtml = activeReports
      .map((rep) => {
        const commentHtml = rep.comment
          ? `<p style="margin: 0.45rem 0 0.25rem; font-size: 0.9rem;">${escapeHtml(rep.comment)}</p>`
          : "";
        return `
          <div class="report-item">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;">
              <span class="chip chip-inverted">${escapeHtml(rep.status_label)}</span>
              <small class="mono" style="color: var(--ink-soft);">${escapeHtml(formatDateShort(rep.created_at))}</small>
            </div>
            ${commentHtml}
            <small class="mono" style="color: var(--ink-soft);">BY ${escapeHtml(rep.reporter_name || "匿名同學")} · EXP ${escapeHtml(formatTimeShort(rep.expires_at))}</small>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `<div class="report-list" style="margin-bottom: 1rem;">${itemsHtml}</div>`;
  }

  engine.loadCampusData().then((dataset) => {
    const rooms = dataset.rooms || [];
    const buildings = dataset.buildings || [];
    const requestedId = parseInt(params.get("id"), 10);
    const room = rooms.find((r) => r.id === requestedId) || rooms[0];
    const building = room ? buildings.find((b) => b.id === room.building_id) : null;

    if (!room || !building) {
      document.getElementById("room-week-matrix-wrap").innerHTML =
        '<div class="empty-state">找不到教室資料。</div>';
      return;
    }

    document.title = `${building.name} ${room.room_number} — 政大空教室雷達`;
    const buildingHref = `building.html?id=${encodeURIComponent(building.id)}`;

    const crumbEl = document.getElementById("room-building-crumb");
    crumbEl.href = buildingHref;
    crumbEl.textContent = building.code;
    document.getElementById("room-number-crumb").textContent = room.room_number;
    document.getElementById("room-title").textContent = `${building.name} ${room.room_number}`;
    document.getElementById("room-matrix-label").textContent = `${building.code} ${room.room_number}`;

    const backBtn = document.getElementById("room-back-building-btn");
    backBtn.href = buildingHref;
    backBtn.innerHTML = `&larr; 返回 ${escapeHtml(building.name)} 課表`;

    const zoneChipClass = building.zone === "upper" ? "chip-dashed" : "chip-inverted";
    let badgesHtml = `
      <span class="chip ${zoneChipClass}">${escapeHtml(building.zone_label)}</span>
      <span class="chip chip-faint">${escapeHtml(room.floor)}F · ${escapeHtml(room.capacity)}P · ${escapeHtml(room.room_type_label)}</span>
    `;
    if (room.has_outlets) badgesHtml += '<span class="chip">[OUTLET] 有插座</span>';
    if (room.has_ac) badgesHtml += '<span class="chip">[AC] 有冷氣</span>';
    if (room.has_projector) badgesHtml += '<span class="chip chip-faint">[PROJ] 投影機</span>';
    document.getElementById("room-badges").innerHTML = badgesHtml;

    const occupied = Object.create(null);
    engine.getMergedSchedules(dataset).forEach((s) => {
      if (s[0] !== room.id) return;
      const codes = engine.codesBetween(s[2], s[3]);
      codes.forEach((code) => {
        occupied[`${s[1]}|${code}`] = {
          course_code: s[4],
          course_name: s[5],
          instructor: s[6] || ""
        };
      });
    });

    const dayHeaders = engine.DAYS.map((d) => `<th>${escapeHtml(d.label)}</th>`).join("");
    const rowsHtml = engine.SLOTS.map((slot) => {
      const cellsHtml = engine.DAYS.map((d) => {
        const sched = occupied[`${d.value}|${slot.code}`];
        if (!sched) {
          return `<td class="slot-free" title="${escapeHtml(d.label)} 第${escapeHtml(slot.code)}節：空教室">FREE</td>`;
        }
        const instr = sched.instructor ? `（${sched.instructor}）` : "";
        const tip = `${sched.course_code} ${sched.course_name}${instr}`;
        const instrHtml = sched.instructor
          ? `<small style="font-weight: 400; color: var(--ink-soft);">${escapeHtml(sched.instructor)}</small>`
          : "";
        return `<td class="slot-busy" title="${escapeHtml(tip)}"><div>${escapeHtml(sched.course_name)}</div>${instrHtml}</td>`;
      }).join("");

      return `
        <tr>
          <td class="room-cell">
            <strong class="mono">第 ${escapeHtml(slot.code)} 節</strong>
            <div class="mono" style="font-size: 0.7rem; font-weight: 400; color: var(--ink-soft);">
              ${escapeHtml(slot.start_str)}-${escapeHtml(slot.end_str)}
            </div>
          </td>
          ${cellsHtml}
        </tr>
      `;
    }).join("");

    document.getElementById("room-week-matrix-wrap").innerHTML = `
      <table class="schedule-table">
        <thead>
          <tr>
            <th style="min-width: 118px;">PERIOD / 星期</th>
            ${dayHeaders}
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    `;

    renderReports(dataset, room.id);

    const form = document.getElementById("room-report-form");
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const entry = engine.saveUserReport({
        classroom_id: room.id,
        reporter_name: document.getElementById("id_reporter_name").value,
        status_tag: document.getElementById("id_status_tag").value,
        duration_minutes: document.getElementById("id_duration_minutes").value,
        comment: document.getElementById("id_comment").value
      });
      document.getElementById("id_comment").value = "";
      renderReports(dataset, room.id);
      showAlert("success", `已成功回報 ${building.name} ${room.room_number} 狀態：${entry.status_label}。`);
    });
  }).catch((err) => {
    document.getElementById("room-week-matrix-wrap").innerHTML =
      `<div class="empty-state">資料載入失敗（${escapeHtml(err.message)}）</div>`;
  });
})();
