# 政大空教室雷達 NCCU EmptyRoom Radar（靜態展示版）

本倉庫為 **NCCU EmptyRoom Radar** 的純前端靜態展示版，部署於 GitHub Pages：

- 互動雷達地圖首頁：`https://hsiang086.github.io/nccu-emptyroom-radar/`
- 課程專題簡報（8 頁 HTML）：`https://hsiang086.github.io/nccu-emptyroom-radar/presentation/`

## 靜態版內建功能

- **23 棟政大大樓 × 620 間教室 × 6,188 筆課表時段**（預先由 SQLite 匯出至 `data/campus_data.json`）。
- **MapLibre GL 3D 向量校園地圖**（OpenFreeMap `Liberty` / `Positron` / `Bright`、2D/3D 視角、Tweaks 面板）。
- **16 官方節次時間軸**（`A, B, 1..4, C, D, 5..8, E..H`）、時光掃描動畫、40 筆分批渲染。
- **三大推薦排序策略**（空最久優先、離我最近含上下山坡度懲罰、設備最佳）。
- **整棟樓層課表矩陣**（`building.html`）、**單間教室週課表與現場回報**（`room.html`，儲存於 `localStorage`）。
- **瀏覽器端 CSV 課表匯入**（`import.html`）與 **KML 2.2 即時匯出**。
