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

  function updateLocalStatus() {
    const el = document.getElementById("local-storage-status");
    if (!el) return;
    const schedCount = engine.getUserSchedules().length;
    const repCount = engine.getUserReports().length;
    el.textContent = `STATIC LOCAL STORAGE：目前已儲存 ${schedCount} 筆自訂匯入課表、${repCount} 筆現場狀態回報。`;
  }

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

  updateLocalStatus();

  const resetBtn = document.getElementById("reset-local-storage-btn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      engine.clearLocalOverrides();
      updateLocalStatus();
      const summaryPanel = document.getElementById("import-summary-panel");
      if (summaryPanel) summaryPanel.hidden = true;
      showAlert("success", "已清除本機瀏覽器儲存的匯入課表與回報資料，恢復為政大預設資料集。");
    });
  }

  const form = document.getElementById("csv-import-form");
  const fileInput = document.getElementById("id_csv_file");

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const file = fileInput.files && fileInput.files[0];
    if (!file) {
      showAlert("error", "請先選擇一個 CSV 檔案。");
      return;
    }

    try {
      const [dataset, csvText] = await Promise.all([
        engine.loadCampusData(),
        file.text()
      ]);
      const summary = engine.importCsvText(dataset, csvText);

      const summaryPanel = document.getElementById("import-summary-panel");
      const badgesEl = document.getElementById("import-summary-badges");
      const errorsEl = document.getElementById("import-summary-errors");

      summaryPanel.hidden = false;
      const errChipClass = summary.errors.length ? "chip-dashed" : "chip-faint";
      badgesEl.innerHTML = `
        <span class="chip">TOTAL ROWS: ${escapeHtml(summary.total_rows)}</span>
        <span class="chip chip-inverted">CREATED: ${escapeHtml(summary.created)}</span>
        <span class="chip">UPDATED: ${escapeHtml(summary.updated)}</span>
        <span class="chip ${errChipClass}">ERRORS: ${escapeHtml(summary.errors.length)}</span>
      `;

      if (summary.errors.length) {
        errorsEl.hidden = false;
        errorsEl.innerHTML = summary.errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("");
        showAlert(
          "warning",
          `匯入完成：新增 ${summary.created} 筆、更新 ${summary.updated} 筆，另有 ${summary.errors.length} 筆略過。`
        );
      } else {
        errorsEl.hidden = true;
        errorsEl.innerHTML = "";
        showAlert(
          "success",
          `課表匯入成功！新增 ${summary.created} 筆、更新 ${summary.updated} 筆（已儲存至本機瀏覽器）。`
        );
      }
      updateLocalStatus();
    } catch (err) {
      showAlert("error", `CSV 讀取或解析失敗：${err.message}`);
    }
  });
})();
