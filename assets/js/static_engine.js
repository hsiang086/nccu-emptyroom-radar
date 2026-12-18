(function (root) {
  "use strict";

  const STORAGE_REPORTS_KEY = "nccu_radar_user_reports_v1";
  const STORAGE_SCHEDULES_KEY = "nccu_radar_user_schedules_v1";

  const SLOTS = [
    { code: "A", index: 0, start_str: "06:10", end_str: "07:00", start_min: 370, end_min: 420, label: "第A節 06:10-07:00" },
    { code: "B", index: 1, start_str: "07:10", end_str: "08:00", start_min: 430, end_min: 480, label: "第B節 07:10-08:00" },
    { code: "1", index: 2, start_str: "08:10", end_str: "09:00", start_min: 490, end_min: 540, label: "第1節 08:10-09:00" },
    { code: "2", index: 3, start_str: "09:10", end_str: "10:00", start_min: 550, end_min: 600, label: "第2節 09:10-10:00" },
    { code: "3", index: 4, start_str: "10:10", end_str: "11:00", start_min: 610, end_min: 660, label: "第3節 10:10-11:00" },
    { code: "4", index: 5, start_str: "11:10", end_str: "12:00", start_min: 670, end_min: 720, label: "第4節 11:10-12:00" },
    { code: "C", index: 6, start_str: "12:10", end_str: "13:00", start_min: 730, end_min: 780, label: "第C節 12:10-13:00" },
    { code: "D", index: 7, start_str: "13:10", end_str: "14:00", start_min: 790, end_min: 840, label: "第D節 13:10-14:00" },
    { code: "5", index: 8, start_str: "14:10", end_str: "15:00", start_min: 850, end_min: 900, label: "第5節 14:10-15:00" },
    { code: "6", index: 9, start_str: "15:10", end_str: "16:00", start_min: 910, end_min: 960, label: "第6節 15:10-16:00" },
    { code: "7", index: 10, start_str: "16:10", end_str: "17:00", start_min: 970, end_min: 1020, label: "第7節 16:10-17:00" },
    { code: "8", index: 11, start_str: "17:10", end_str: "18:00", start_min: 1030, end_min: 1080, label: "第8節 17:10-18:00" },
    { code: "E", index: 12, start_str: "18:10", end_str: "19:00", start_min: 1090, end_min: 1140, label: "第E節 18:10-19:00" },
    { code: "F", index: 13, start_str: "19:10", end_str: "20:00", start_min: 1150, end_min: 1200, label: "第F節 19:10-20:00" },
    { code: "G", index: 14, start_str: "20:10", end_str: "21:00", start_min: 1210, end_min: 1260, label: "第G節 20:10-21:00" },
    { code: "H", index: 15, start_str: "21:10", end_str: "22:00", start_min: 1270, end_min: 1320, label: "第H節 21:10-22:00" }
  ];

  const SLOTS_BY_CODE = Object.create(null);
  SLOTS.forEach((s) => {
    SLOTS_BY_CODE[s.code] = s;
  });

  const DAYS = [
    { value: 1, label: "週一", short: "一" },
    { value: 2, label: "週二", short: "二" },
    { value: 3, label: "週三", short: "三" },
    { value: 4, label: "週四", short: "四" },
    { value: 5, label: "週五", short: "五" }
  ];

  const STATUS_LABELS = {
    open: "門已開可自習",
    locked: "教室已上鎖",
    crowded: "目前人多",
    noisy: "附近較吵雜",
    great_ac: "冷氣舒適"
  };

  const ICON_MAP = {
    good: "http://maps.google.com/mapfiles/kml/paddle/grn-circle.png",
    tight: "http://maps.google.com/mapfiles/kml/paddle/ylw-circle.png",
    full: "http://maps.google.com/mapfiles/kml/paddle/red-circle.png"
  };

  function slotForCode(code) {
    const norm = String(code ?? "").trim().toUpperCase();
    if (!Object.prototype.hasOwnProperty.call(SLOTS_BY_CODE, norm)) {
      throw new Error(`無效的政大節次代碼: ${code}`);
    }
    return SLOTS_BY_CODE[norm];
  }

  function slotForMinutes(totalMinutes) {
    for (let i = 0; i < SLOTS.length; i += 1) {
      if (totalMinutes <= SLOTS[i].end_min) {
        return SLOTS[i];
      }
    }
    return SLOTS[SLOTS.length - 1];
  }

  function defaultDayAndPeriod(dateObj) {
    const now = dateObj || new Date();
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Taipei",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(now);

    const map = {};
    parts.forEach((p) => {
      map[p.type] = p.value;
    });
    const weekdayMap = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
    const weekday = weekdayMap[map.weekday] || 3;
    if (weekday < 1 || weekday > 5) {
      return { day: 3, period: "5" };
    }
    const hour = parseInt(map.hour, 10) % 24;
    const minute = parseInt(map.minute, 10);
    const slot = slotForMinutes(hour * 60 + minute);
    if (["A", "B", "G", "H"].includes(slot.code)) {
      return { day: 3, period: "5" };
    }
    return { day: weekday, period: slot.code };
  }

  function codesBetween(startCode, endCode) {
    const startSlot = slotForCode(startCode);
    const endSlot = slotForCode(endCode);
    if (startSlot.index > endSlot.index) {
      throw new Error(`起始節次 ${startCode} 不可晚於結束節次 ${endCode}`);
    }
    return SLOTS.slice(startSlot.index, endSlot.index + 1).map((s) => s.code);
  }

  function parsePeriodString(raw) {
    const cleaned = String(raw ?? "").trim().toUpperCase();
    if (!cleaned) {
      throw new Error("節次字串不可為空");
    }
    const seps = ["-", "~"];
    for (let i = 0; i < seps.length; i += 1) {
      const sep = seps[i];
      if (cleaned.includes(sep)) {
        const parts = cleaned.split(sep).map((p) => p.trim());
        if (parts.length !== 2 || !parts[0] || !parts[1]) {
          throw new Error(`無效的節次區間格式: ${raw}`);
        }
        const sSlot = slotForCode(parts[0]);
        const eSlot = slotForCode(parts[1]);
        if (sSlot.index > eSlot.index) {
          throw new Error(`起始節次不可晚於結束節次: ${raw}`);
        }
        return SLOTS.slice(sSlot.index, eSlot.index + 1);
      }
    }
    const tokens = cleaned.replace(/,/g, "").replace(/ /g, "").split("");
    const slots = tokens.map((tok) => slotForCode(tok));
    const seen = new Set();
    let prev = -1;
    for (let i = 0; i < slots.length; i += 1) {
      const idx = slots[i].index;
      if (seen.has(idx) || idx <= prev) {
        throw new Error(`節次順序無效或有重複: ${raw}`);
      }
      seen.add(idx);
      prev = idx;
    }
    return slots;
  }

  function freeWindowFrom(occupiedSet, startCode) {
    const startSlot = slotForCode(startCode);
    if (occupiedSet.has(startSlot.code)) {
      return {
        is_free: false,
        free_periods_count: 0,
        free_minutes: 0,
        next_occupied_code: startSlot.code
      };
    }
    let freeCount = 0;
    let nextOccupied = null;
    for (let i = startSlot.index; i < SLOTS.length; i += 1) {
      const code = SLOTS[i].code;
      if (occupiedSet.has(code)) {
        nextOccupied = code;
        break;
      }
      freeCount += 1;
    }
    const freeMinutes = freeCount > 0 ? 60 * freeCount - 10 : 0;
    return {
      is_free: true,
      free_periods_count: freeCount,
      free_minutes: freeMinutes,
      next_occupied_code: nextOccupied
    };
  }

  function toRadians(deg) {
    return (deg * Math.PI) / 180.0;
  }

  function distanceMetersTo(a, b) {
    const R = 6371000.0;
    const lat1 = toRadians(a.lat);
    const lat2 = toRadians(b.lat);
    const dLat = toRadians(b.lat - a.lat);
    const dLon = toRadians(b.lng - a.lng);
    const h =
      Math.sin(dLat / 2.0) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2.0) ** 2;
    const c = 2.0 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0.0, 1.0 - h)));
    return R * c;
  }

  function isUphillFrom(building, origin) {
    if (!origin || origin.id === building.id) return false;
    const elevGain = building.elevation_m - origin.elevation_m;
    return (origin.zone === "lower" && building.zone === "upper") || elevGain > 15.0;
  }

  function walkingMinutesFrom(building, origin) {
    if (!origin || origin.id === building.id) return 0;
    const distM = distanceMetersTo(origin, building);
    const baseMinutes = Math.max(1.0, distM / 75.0);
    let penalty = 0.0;
    if (isUphillFrom(building, origin)) {
      const elevGain = Math.max(0.0, building.elevation_m - origin.elevation_m);
      penalty = 4.0 + elevGain / 25.0;
    }
    return Math.max(1, Math.round(baseMinutes + penalty));
  }

  function scoreRoom(sortKey, avail) {
    const key = String(sortKey || "longest").trim().toLowerCase();
    const room = avail.room;
    const reports = avail.active_reports;
    const hasLocked = reports.some((r) => r.status_tag === "locked");

    if (key === "nearest") {
      if (!avail.is_free) return -1000.0 - avail.walk_minutes;
      const uphillPenalty = avail.is_uphill ? 25.0 : 0.0;
      const lockedPenalty = hasLocked ? -300.0 : 0.0;
      return (
        500.0 -
        avail.walk_minutes * 18.0 -
        uphillPenalty +
        avail.free_minutes * 0.25 +
        lockedPenalty
      );
    }

    if (key === "amenity") {
      if (!avail.is_free) return -1000.0 - avail.walk_minutes;
      const amenityScore =
        (room.has_outlets ? 45.0 : 0.0) +
        (room.has_ac ? 35.0 : 0.0) +
        (room.has_projector ? 15.0 : 0.0) +
        Math.min(room.capacity, 120) * 0.15;
      let reportBonus = 0.0;
      for (let i = 0; i < reports.length; i += 1) {
        const tag = reports[i].status_tag;
        if (tag === "great_ac" || tag === "open") reportBonus += 20.0;
        else if (tag === "locked") reportBonus -= 300.0;
        else if (tag === "crowded" || tag === "noisy") reportBonus -= 25.0;
      }
      return amenityScore + reportBonus + avail.free_minutes * 0.35 - avail.walk_minutes;
    }

    // Default: "longest"
    if (!avail.is_free) return -1000.0 - avail.walk_minutes;
    const amenityBonus =
      (room.has_outlets ? 8.0 : 0.0) +
      (room.has_ac ? 5.0 : 0.0) +
      (room.has_projector ? 2.0 : 0.0);
    const lockedPenalty = hasLocked ? -300.0 : 0.0;
    return avail.free_minutes * 2.0 + amenityBonus - avail.walk_minutes * 1.5 + lockedPenalty;
  }

  function safeReadStorage(key, fallback) {
    try {
      if (typeof window === "undefined" || !window.localStorage) return fallback;
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function safeWriteStorage(key, value) {
    try {
      if (typeof window === "undefined" || !window.localStorage) return;
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (_err) {
      // Ignore storage quota or private mode failures
    }
  }

  function getUserReports() {
    return safeReadStorage(STORAGE_REPORTS_KEY, []);
  }

  function saveUserReport(reportInput) {
    const reports = getUserReports();
    const now = new Date();
    const durationMin = parseInt(reportInput.duration_minutes, 10) || 120;
    const expires = new Date(now.getTime() + durationMin * 60000);
    const tag = String(reportInput.status_tag || "open");
    const entry = {
      id: Date.now(),
      classroom_id: Number(reportInput.classroom_id),
      status_tag: tag,
      status_label: STATUS_LABELS[tag] || tag,
      reporter_name: String(reportInput.reporter_name || "").trim() || "政大同學",
      comment: String(reportInput.comment || "").trim(),
      created_at: now.toISOString(),
      expires_at: expires.toISOString(),
      is_seed: false
    };
    reports.unshift(entry);
    safeWriteStorage(STORAGE_REPORTS_KEY, reports);
    return entry;
  }

  function getUserSchedules() {
    return safeReadStorage(STORAGE_SCHEDULES_KEY, []);
  }

  function clearLocalOverrides() {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.removeItem(STORAGE_REPORTS_KEY);
        window.localStorage.removeItem(STORAGE_SCHEDULES_KEY);
      }
    } catch (_err) {
      // Ignore
    }
  }

  function getMergedSchedules(dataset) {
    const merged = new Map();
    const base = dataset.schedules || [];
    for (let i = 0; i < base.length; i += 1) {
      const s = base[i];
      const key = `${s[0]}|${s[1]}|${s[2]}|${s[3]}`;
      merged.set(key, s);
    }
    const user = getUserSchedules();
    for (let i = 0; i < user.length; i += 1) {
      const u = user[i];
      const key = `${u.classroom_id}|${u.day_of_week}|${u.start_period}|${u.end_period}`;
      merged.set(key, [
        u.classroom_id,
        u.day_of_week,
        u.start_period,
        u.end_period,
        u.course_code,
        u.course_name,
        u.instructor || ""
      ]);
    }
    return Array.from(merged.values());
  }

  function getActiveReportsByRoom(dataset, nowMs) {
    const checkNow = typeof nowMs === "number" ? nowMs : Date.now();
    const combined = [];
    const user = getUserReports();
    for (let i = 0; i < user.length; i += 1) {
      const rep = user[i];
      if (!rep.expires_at || Date.parse(rep.expires_at) > checkNow) {
        combined.push(rep);
      }
    }
    const seed = dataset.reports || [];
    for (let i = 0; i < seed.length; i += 1) {
      combined.push(seed[i]);
    }
    combined.sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0));

    const byRoom = Object.create(null);
    for (let i = 0; i < combined.length; i += 1) {
      const rep = combined[i];
      if (!byRoom[rep.classroom_id]) byRoom[rep.classroom_id] = [];
      byRoom[rep.classroom_id].push(rep);
    }
    return byRoom;
  }

  function resolveOrigin(buildings, originParam) {
    if (originParam === null || originParam === undefined || originParam === "" || originParam === "none") {
      return null;
    }
    const raw = String(originParam).trim();
    if (/^\d+$/.test(raw)) {
      const id = parseInt(raw, 10);
      return buildings.find((b) => b.id === id) || null;
    }
    const upper = raw.toUpperCase();
    return buildings.find((b) => b.code.toUpperCase() === upper) || null;
  }

  function query(dataset, options) {
    const opts = options || {};
    const targetSlot = slotForCode(opts.period || "5");
    const dayInt = parseInt(opts.day, 10);
    if (![1, 2, 3, 4, 5].includes(dayInt)) {
      throw new Error(`無效的星期: ${opts.day}`);
    }

    let zoneNorm = String(opts.zone || "all").trim().toLowerCase();
    if (!["all", "lower", "upper"].includes(zoneNorm)) {
      zoneNorm = "all";
    }

    const allBuildings = dataset.buildings || [];
    const origin = resolveOrigin(allBuildings, opts.origin);
    const minFree = Math.max(0, parseInt(opts.min_free || 0, 10) || 0);
    const outlets = Boolean(opts.outlets);
    const ac = Boolean(opts.ac);
    const sortKeyRaw = String(opts.sort || "longest").trim().toLowerCase();
    const sortKey = ["longest", "nearest", "amenity"].includes(sortKeyRaw) ? sortKeyRaw : "longest";

    const buildings =
      zoneNorm === "all"
        ? allBuildings.slice()
        : allBuildings.filter((b) => b.zone === zoneNorm);
    const buildingById = Object.create(null);
    const buildingTotals = Object.create(null);
    const buildingFreeCounts = Object.create(null);
    const walkCache = Object.create(null);

    buildings.forEach((b) => {
      buildingById[b.id] = b;
      buildingTotals[b.id] = 0;
      buildingFreeCounts[b.id] = 0;
      walkCache[b.id] = {
        walk_minutes: walkingMinutesFrom(b, origin),
        is_uphill: isUphillFrom(b, origin)
      };
    });

    const allRooms = (dataset.rooms || []).filter((r) => Boolean(buildingById[r.building_id]));
    const schedulesByRoom = Object.create(null);
    allRooms.forEach((r) => {
      schedulesByRoom[r.id] = Object.create(null);
    });

    const schedules = getMergedSchedules(dataset);
    for (let i = 0; i < schedules.length; i += 1) {
      const s = schedules[i];
      if (s[1] !== dayInt || !schedulesByRoom[s[0]]) continue;
      const codes = codesBetween(s[2], s[3]);
      const entry = {
        course_code: s[4],
        course_name: s[5],
        instructor: s[6] || ""
      };
      for (let j = 0; j < codes.length; j += 1) {
        schedulesByRoom[s[0]][codes[j]] = entry;
      }
    }

    const reportsByRoom = getActiveReportsByRoom(dataset, opts.nowMs);
    const availabilities = [];

    for (let i = 0; i < allRooms.length; i += 1) {
      const room = allRooms[i];
      const b = buildingById[room.building_id];
      buildingTotals[b.id] += 1;

      const occMap = schedulesByRoom[room.id];
      const occSet = new Set(Object.keys(occMap));
      const win = freeWindowFrom(occSet, targetSlot.code);

      let nextClass = null;
      if (win.next_occupied_code !== null) {
        const occSched = occMap[win.next_occupied_code];
        const occSlot = slotForCode(win.next_occupied_code);
        nextClass = {
          period: occSlot.code,
          start_time: occSlot.start_str,
          course_name: occSched.course_name
        };
      }

      const dayTimeline = SLOTS.map((slot) => ({
        code: slot.code,
        is_free: !Object.prototype.hasOwnProperty.call(occMap, slot.code),
        course_name: Object.prototype.hasOwnProperty.call(occMap, slot.code)
          ? occMap[slot.code].course_name
          : ""
      }));

      const matchesAmenities = (!outlets || room.has_outlets) && (!ac || room.has_ac);
      const matchesFree = win.free_minutes >= minFree;

      if (win.is_free && matchesAmenities && matchesFree) {
        buildingFreeCounts[b.id] += 1;
      }
      if (!matchesAmenities || (minFree > 0 && !matchesFree)) {
        continue;
      }

      const walkInfo = walkCache[b.id];
      const activeReports = reportsByRoom[room.id] || [];
      const avail = {
        room,
        building: b,
        is_free: win.is_free,
        free_minutes: win.free_minutes,
        free_periods_count: win.free_periods_count,
        next_class: nextClass,
        walk_minutes: walkInfo.walk_minutes,
        is_uphill: walkInfo.is_uphill,
        active_reports: activeReports,
        day_timeline: dayTimeline,
        score: 0.0
      };
      avail.score = Math.round(scoreRoom(sortKey, avail) * 100) / 100;
      availabilities.push(avail);
    }

    availabilities.sort((a, b) => {
      if (a.score !== b.score) return b.score - a.score;
      if (a.free_minutes !== b.free_minutes) return b.free_minutes - a.free_minutes;
      if (a.walk_minutes !== b.walk_minutes) return a.walk_minutes - b.walk_minutes;
      if (a.building.code !== b.building.code) return a.building.code < b.building.code ? -1 : 1;
      if (a.room.room_number !== b.room.room_number) {
        return a.room.room_number < b.room.room_number ? -1 : 1;
      }
      return 0;
    });

    let buildingsWithFree = 0;
    const buildingPayload = buildings.map((b) => {
      const total = buildingTotals[b.id];
      const freeCount = buildingFreeCounts[b.id];
      const freeRatio = total > 0 ? Math.round((freeCount / total) * 1000) / 1000 : 0.0;
      let statusLevel = "tight";
      if (freeCount === 0) statusLevel = "full";
      else if (freeRatio >= 0.5) statusLevel = "good";
      if (freeCount > 0) buildingsWithFree += 1;

      const walkInfo = walkCache[b.id];
      return {
        id: b.id,
        code: b.code,
        name: b.name,
        zone: b.zone,
        zone_label: b.zone_label,
        lat: b.lat,
        lng: b.lng,
        elevation_m: b.elevation_m,
        total_rooms: total,
        free_rooms: freeCount,
        free_ratio: freeRatio,
        status_level: statusLevel,
        walk_minutes: walkInfo.walk_minutes,
        is_uphill: walkInfo.is_uphill,
        detail_url: `building.html?id=${b.id}&day=${dayInt}`
      };
    });

    const roomsPayload = availabilities.map((a) => ({
      id: a.room.id,
      building_id: a.building.id,
      building_code: a.building.code,
      building_name: a.building.name,
      zone: a.building.zone,
      zone_label: a.building.zone_label,
      room_number: a.room.room_number,
      floor: a.room.floor,
      capacity: a.room.capacity,
      room_type: a.room.room_type,
      room_type_label: a.room.room_type_label,
      has_outlets: a.room.has_outlets,
      has_ac: a.room.has_ac,
      has_projector: a.room.has_projector,
      is_free: a.is_free,
      free_minutes: a.free_minutes,
      free_periods_count: a.free_periods_count,
      next_class: a.next_class,
      walk_minutes: a.walk_minutes,
      is_uphill: a.is_uphill,
      score: a.score,
      active_reports: a.active_reports,
      day_timeline: a.day_timeline,
      detail_url: `room.html?id=${a.room.id}`
    }));

    const totalFreeRooms = Object.values(buildingFreeCounts).reduce((acc, v) => acc + v, 0);

    return {
      query: {
        day: dayInt,
        period: targetSlot.code,
        zone: zoneNorm,
        origin: origin ? origin.code : "",
        min_free: minFree,
        outlets,
        ac,
        sort: sortKey
      },
      summary: {
        total_rooms: allRooms.length,
        free_rooms: totalFreeRooms,
        buildings_with_free: buildingsWithFree
      },
      buildings: buildingPayload,
      rooms: roomsPayload
    };
  }

  function xmlEscape(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function exportKml(buildings, day, periodCode) {
    const stylesXml = Object.entries(ICON_MAP)
      .map(
        ([key, href]) =>
          `    <Style id="radar-${xmlEscape(key)}">\n` +
          `      <IconStyle>\n` +
          `        <scale>1.1</scale>\n` +
          `        <Icon>\n` +
          `          <href>${xmlEscape(href)}</href>\n` +
          `        </Icon>\n` +
          `      </IconStyle>\n` +
          `    </Style>`
      )
      .join("\n");

    const placemarksXml = (buildings || [])
      .map((b) => {
        const statusLevel = String(b.status_level || "tight");
        const desc =
          `館別代碼: ${b.code}\n` +
          `校區: ${b.zone_label}\n` +
          `空餘教室: ${b.free_rooms} / ${b.total_rooms}\n` +
          `海拔: ${b.elevation_m} m`;
        return (
          `    <Placemark>\n` +
          `      <name>${xmlEscape(`${b.name} (${b.free_rooms}/${b.total_rooms} 空房)`)}</name>\n` +
          `      <styleUrl>#radar-${xmlEscape(statusLevel)}</styleUrl>\n` +
          `      <description>${xmlEscape(desc)}</description>\n` +
          `      <Point>\n` +
          `        <coordinates>${xmlEscape(`${b.lng},${b.lat},${b.elevation_m}`)}</coordinates>\n` +
          `      </Point>\n` +
          `    </Placemark>`
        );
      })
      .join("\n");

    return (
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<kml xmlns="http://www.opengis.net/kml/2.2">\n` +
      `  <Document>\n` +
      `    <name>${xmlEscape(`政大空教室雷達 (週${day} 第${periodCode}節)`)}</name>\n` +
      `    <description>${xmlEscape(`NCCU EmptyRoom Radar snapshot for day=${day}, period=${periodCode}`)}</description>\n` +
      `${stylesXml}\n` +
      `${placemarksXml}\n` +
      `  </Document>\n` +
      `</kml>\n`
    );
  }

  function downloadKml(buildings, day, periodCode) {
    const xmlText = exportKml(buildings, day, periodCode);
    const blob = new Blob([xmlText], {
      type: "application/vnd.google-earth.kml+xml;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nccu_radar_day${day}_${periodCode}.kml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function parseCsvRows(csvText) {
    const text = String(csvText ?? "").replace(/^\uFEFF/, "");
    const rows = [];
    let currentRow = [];
    let currentField = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < text.length && text[i + 1] === '"') {
            currentField += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          currentField += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        currentRow.push(currentField);
        currentField = "";
      } else if (ch === "\r") {
        if (i + 1 < text.length && text[i + 1] === "\n") i += 1;
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = "";
      } else if (ch === "\n") {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = "";
      } else {
        currentField += ch;
      }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
      currentRow.push(currentField);
      rows.push(currentRow);
    }

    return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
  }

  function importCsvText(dataset, csvText) {
    const summary = {
      total_rows: 0,
      created: 0,
      updated: 0,
      skipped: 0,
      errors: []
    };

    const parsedRows = parseCsvRows(csvText);
    if (!parsedRows.length) {
      summary.errors.push("CSV 檔案缺少標題列 (header)。");
      return summary;
    }

    const headers = parsedRows[0].map((h) => h.trim());
    const required = [
      "building_code",
      "room_number",
      "day_of_week",
      "periods",
      "course_code",
      "course_name",
      "instructor"
    ];
    const headerSet = new Set(headers.filter(Boolean));
    const missing = required.filter((col) => !headerSet.has(col)).sort();
    if (missing.length) {
      summary.errors.push(`缺少必要欄位: ${missing.join(", ")}`);
      return summary;
    }

    const buildingById = Object.create(null);
    (dataset.buildings || []).forEach((b) => {
      buildingById[b.id] = b;
    });
    const roomLookup = Object.create(null);
    (dataset.rooms || []).forEach((r) => {
      const b = buildingById[r.building_id];
      if (b) {
        roomLookup[`${b.code.toUpperCase()}|${r.room_number.toUpperCase()}`] = r;
      }
    });

    const existingKeys = new Set();
    (dataset.schedules || []).forEach((s) => {
      existingKeys.add(`${s[0]}|${s[1]}|${s[2]}|${s[3]}`);
    });
    const userSchedules = getUserSchedules();
    const userMap = new Map();
    userSchedules.forEach((u) => {
      const k = `${u.classroom_id}|${u.day_of_week}|${u.start_period}|${u.end_period}`;
      userMap.set(k, u);
      existingKeys.add(k);
    });

    for (let idx = 1; idx < parsedRows.length; idx += 1) {
      const rowNum = idx + 1;
      const cells = parsedRows[idx];
      summary.total_rows += 1;

      const row = {};
      headers.forEach((h, cIdx) => {
        if (h) {
          row[h] = (cells[cIdx] !== undefined ? cells[cIdx] : "").trim();
        }
      });

      const bCode = (row.building_code || "").toUpperCase();
      const rNum = (row.room_number || "").toUpperCase();
      const room = roomLookup[`${bCode}|${rNum}`];
      if (!room) {
        summary.skipped += 1;
        summary.errors.push(`第 ${rowNum} 列：找不到教室 ${bCode} ${row.room_number || ""}。`);
        continue;
      }

      if (!/^-?\d+$/.test(row.day_of_week || "")) {
        summary.skipped += 1;
        summary.errors.push(`第 ${rowNum} 列：星期格式錯誤 '${row.day_of_week || ""}'。`);
        continue;
      }
      const dayInt = parseInt(row.day_of_week, 10);
      if (![1, 2, 3, 4, 5].includes(dayInt)) {
        summary.skipped += 1;
        summary.errors.push(`第 ${rowNum} 列：星期必須為 1-5，收到 ${dayInt}。`);
        continue;
      }

      let slots;
      try {
        slots = parsePeriodString(row.periods || "");
      } catch (err) {
        summary.skipped += 1;
        summary.errors.push(`第 ${rowNum} 列：${err.message}`);
        continue;
      }

      const courseCode = row.course_code || "";
      const courseName = row.course_name || "";
      if (!courseCode || !courseName) {
        summary.skipped += 1;
        summary.errors.push(`第 ${rowNum} 列：科目代碼與課程名稱不可為空。`);
        continue;
      }

      const startPeriod = slots[0].code;
      const endPeriod = slots[slots.length - 1].code;
      const key = `${room.id}|${dayInt}|${startPeriod}|${endPeriod}`;
      const record = {
        classroom_id: room.id,
        day_of_week: dayInt,
        start_period: startPeriod,
        end_period: endPeriod,
        course_code: courseCode,
        course_name: courseName,
        instructor: row.instructor || "",
        semester: row.semester || "114-2"
      };

      if (existingKeys.has(key)) {
        summary.updated += 1;
      } else {
        summary.created += 1;
        existingKeys.add(key);
      }
      userMap.set(key, record);
    }

    safeWriteStorage(STORAGE_SCHEDULES_KEY, Array.from(userMap.values()));
    return summary;
  }

  let dataPromise = null;
  function loadCampusData() {
    if (!dataPromise) {
      dataPromise = fetch("data/campus_data.json", {
        headers: { Accept: "application/json" }
      }).then((resp) => {
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        return resp.json();
      });
    }
    return dataPromise;
  }

  const api = {
    SLOTS,
    DAYS,
    STATUS_LABELS,
    slotForCode,
    defaultDayAndPeriod,
    codesBetween,
    parsePeriodString,
    freeWindowFrom,
    distanceMetersTo,
    isUphillFrom,
    walkingMinutesFrom,
    query,
    exportKml,
    downloadKml,
    importCsvText,
    getUserReports,
    saveUserReport,
    getUserSchedules,
    getMergedSchedules,
    getActiveReportsByRoom,
    clearLocalOverrides,
    loadCampusData
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.NCCUStaticEngine = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
