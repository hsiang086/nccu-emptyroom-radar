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

  const params = new URLSearchParams(window.location.search);
  const defaults = engine.defaultDayAndPeriod();
  const rawDay = parseInt(params.get("day"), 10);
  const day = [1, 2, 3, 4, 5].includes(rawDay) ? rawDay : defaults.day;

  const navKmlLink = document.getElementById("nav-kml-link");
  if (navKmlLink) {
    navKmlLink.addEventListener("click", (ev) => {
      ev.preventDefault();
      engine.loadCampusData().then((dataset) => {
        const res = engine.query(dataset, { day, period: defaults.period });
        engine.downloadKml(res.buildings, day, defaults.period);
      });
    });
  }

  engine.loadCampusData().then((dataset) => {
    const buildings = dataset.buildings || [];
    const requestedId = parseInt(params.get("id"), 10);
    const building = buildings.find((b) => b.id === requestedId) || buildings[0];

    if (!building) {
      document.getElementById("building-floors-container").innerHTML =
        '<div class="panel empty-state">找不到大樓資料。</div>';
      return;
    }

    document.title = `${building.name}（${building.code}）課表矩陣 — 政大空教室雷達`;
    document.getElementById("building-crumb").textContent = `BUILDING // ${building.code}`;
    document.getElementById("building-title").textContent = `${building.name}（${building.code}）全棟空教室矩陣`;

    const zoneChipClass = building.zone === "upper" ? "chip-dashed" : "chip-inverted";
    let badgesHtml = `
      <span class="chip ${zoneChipClass}">[ZONE] ${escapeHtml(building.zone_label)}</span>
      <span class="chip">[ELEV] ${escapeHtml(building.elevation_m)} m</span>
    `;
    if (building.notes) {
      badgesHtml += `<span class="chip chip-faint">${escapeHtml(building.notes)}</span>`;
    }
    document.getElementById("building-badges").innerHTML = badgesHtml;

    const dayPillsHtml = engine.DAYS.map((d) => {
      const active = d.value === day ? "active" : "";
      return `<a href="building.html?id=${encodeURIComponent(building.id)}&day=${d.value}" class="day-btn ${active}" style="text-decoration: none;">${escapeHtml(d.label)}（${escapeHtml(d.short)}）</a>`;
    }).join("");
    document.getElementById("building-day-pills").innerHTML = dayPillsHtml;

    const rooms = (dataset.rooms || [])
      .filter((r) => r.building_id === building.id)
      .sort((a, b) => (a.floor - b.floor) || (a.room_number < b.room_number ? -1 : a.room_number > b.room_number ? 1 : 0));

    if (!rooms.length) {
      document.getElementById("building-floors-container").innerHTML =
        '<div class="panel empty-state">NO CLASSROOMS RECORDED — 此大樓目前尚未建置教室資料。</div>';
      return;
    }

    const roomIds = new Set(rooms.map((r) => r.id));
    const occByRoom = Object.create(null);
    const schedules = engine.getMergedSchedules(dataset);
    schedules.forEach((s) => {
      if (s[1] !== day || !roomIds.has(s[0])) return;
      if (!occByRoom[s[0]]) occByRoom[s[0]] = Object.create(null);
      const codes = engine.codesBetween(s[2], s[3]);
      codes.forEach((code) => {
        occByRoom[s[0]][code] = {
          course_code: s[4],
          course_name: s[5],
          instructor: s[6] || ""
        };
      });
    });

    const floorsMap = new Map();
    rooms.forEach((room) => {
      if (!floorsMap.has(room.floor)) floorsMap.set(room.floor, []);
      floorsMap.get(room.floor).push(room);
    });

    const sortedFloors = Array.from(floorsMap.keys()).sort((a, b) => a - b);
    const headerCells = engine.SLOTS.map(
      (p) =>
        `<th title="${escapeHtml(p.label)}"><div>${escapeHtml(p.code)}</div><small style="font-weight: 400; color: var(--ink-soft); font-size: 0.68rem;">${escapeHtml(p.start_str)}</small></th>`
    ).join("");

    const floorsHtml = sortedFloors
      .map((floor) => {
        const floorLabel = floor > 0 ? `${floor}F` : `B${Math.abs(floor) + 1}`;
        const floorRooms = floorsMap.get(floor);
        const rowsHtml = floorRooms
          .map((room) => {
            const occMap = occByRoom[room.id] || {};
            const slotCells = engine.SLOTS.map((slot) => {
              const sched = occMap[slot.code];
              if (!sched) {
                return `<td class="slot-free" title="第 ${escapeHtml(slot.code)} 節：空房">空</td>`;
              }
              const instr = sched.instructor ? `（${sched.instructor}）` : "";
              const tip = `第 ${slot.code} 節：${sched.course_code} ${sched.course_name}${instr}`;
              return `<td class="slot-busy" title="${escapeHtml(tip)}">${escapeHtml(sched.course_name || "上課")}</td>`;
            }).join("");

            return `
              <tr>
                <td class="room-cell">
                  <a href="room.html?id=${encodeURIComponent(room.id)}">${escapeHtml(room.room_number)}</a>
                  <div class="mono" style="font-size: 0.7rem; font-weight: 400; color: var(--ink-soft);">
                    ${escapeHtml(room.capacity)}P · ${escapeHtml(room.room_type_label)}
                  </div>
                </td>
                ${slotCells}
              </tr>
            `;
          })
          .join("");

        return `
          <section class="panel floor-section">
            <div class="section-bar">
              <span class="section-bar-label">FLOOR // ${escapeHtml(floorLabel)} 樓層教室排課矩陣</span>
              <span class="section-bar-label">${floorRooms.length} ROOMS</span>
            </div>
            <div class="matrix-wrap">
              <table class="schedule-table">
                <thead>
                  <tr>
                    <th style="min-width: 118px;">ROOM / 節次</th>
                    ${headerCells}
                  </tr>
                </thead>
                <tbody>
                  ${rowsHtml}
                </tbody>
              </table>
            </div>
          </section>
        `;
      })
      .join("");

    document.getElementById("building-floors-container").innerHTML = floorsHtml;
  }).catch((err) => {
    document.getElementById("building-floors-container").innerHTML =
      `<div class="panel empty-state">資料載入失敗（${escapeHtml(err.message)}）</div>`;
  });
})();
