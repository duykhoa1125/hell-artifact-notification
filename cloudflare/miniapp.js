/**
 * Clean, flat, border-minimal, bilingual (VI / EN) Telegram Mini App.
 * Zero nested boxes, zero pill clutter, full Vietnamese serif support (Newsreader + Inter),
 * single 41 KB WebP sprite, O(1) tap toggles, and 0ms optimistic state sync.
 */

import { PRESETS, REWARDS, TASKS } from "./catalog.js";
import { SPRITE_H, SPRITE_VERSION, SPRITE_W } from "./sprite.js";

let _CACHED_HTML = null;

export function renderMiniAppHtml(env = {}) {
  const botUsername = String(env.BOT_USERNAME || "hell_artifact_notification_bot").trim().replace(/^@/, "");
  if (_CACHED_HTML && _CACHED_HTML.key === botUsername) return _CACHED_HTML.html;

  const spriteUrl = `/sprite.webp?v=${SPRITE_VERSION}`;
  const bootCatalog = {
    tasks: TASKS.map((t) => ({ idx: t.idx, code: t.code, vi: t.vi, en: t.en })),
    rewards: REWARDS.map((r) => ({ idx: r.idx, code: r.code, vi: r.vi, en: r.en, group: r.group })),
    presets: PRESETS,
    botUsername,
  };

  const taskBgW = ((SPRITE_W / 80) * 100).toFixed(4);
  const taskBgH = ((SPRITE_H / 36) * 100).toFixed(4);
  const rewBgW = ((SPRITE_W / 53) * 100).toFixed(4);
  const rewBgH = ((SPRITE_H / 53) * 100).toFixed(4);

  const spriteCssRules = [];
  for (const t of TASKS) {
    const px = (((t.idx * 82) / (SPRITE_W - 80)) * 100).toFixed(4);
    spriteCssRules.push(`.sp-t-${t.idx}{background-position:${px}% 0%}`);
  }
  for (const r of REWARDS) {
    const col = r.idx % 10;
    const row = Math.floor(r.idx / 10);
    const px = (((col * 55) / (SPRITE_W - 53)) * 100).toFixed(4);
    const py = (((38 + row * 55) / (SPRITE_H - 53)) * 100).toFixed(4);
    spriteCssRules.push(`.sp-r-${r.idx}{background-position:${px}% ${py}%}`);
  }

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<title>Hell composer</title>
<link rel="preload" as="image" href="${spriteUrl}" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Newsreader:opsz,wght@6..72,400;6..72,500&display=swap" rel="stylesheet" />
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
  :root {
    --bg: #ffffff;
    --subtle: #f6f6f9;
    --line: #ededf2;
    --ink: #111115;
    --ink-2: #5c5c66;
    --muted: #93939f;
    --accent: #5b33d6;
    --accent-grad: linear-gradient(115deg, #27157f 0%, #6d44d8 52%, #eb6ec8 100%);
    --seg-1: linear-gradient(115deg, #231173 0%, #4431b5 100%);
    --seg-2: linear-gradient(115deg, #5c6be0 0%, #e771ca 100%);
    --seg-3: linear-gradient(115deg, #e1487a 0%, #f472b6 100%);
    --track: #f8eaf4;
    --violet-bg: #f4f0ff;
    --rose: #dc3a6b;
    --rose-bg: #fff1f5;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body {
    margin: 0;
    padding: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 13.5px;
    line-height: 1.38;
    -webkit-font-smoothing: antialiased;
    overflow-x: hidden;
  }
  body { padding-bottom: 84px; }

  .wrap { max-width: 600px; margin: 0 auto; }

  /* Flat Minimal Sticky Top Bar */
  .topbar {
    position: sticky;
    top: 0;
    z-index: 30;
    background: var(--bg);
    border-bottom: 1px solid var(--line);
    padding: 10px 14px 0;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 8px;
  }
  .brand {
    margin: 0;
    font-family: "Newsreader", Georgia, serif;
    font-size: 21px;
    font-weight: 500;
    letter-spacing: -0.02em;
    color: var(--ink);
  }
  .head-tools {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 12px;
  }
  .text-btn {
    border: none;
    background: transparent;
    color: var(--ink-2);
    font-family: inherit;
    font-size: 12px;
    font-weight: 500;
    padding: 3px 0;
    cursor: pointer;
  }
  .text-btn:active { color: var(--ink); }
  .lang-switch { display: inline-flex; align-items: center; gap: 6px; }
  .lang-switch button {
    border: none;
    background: transparent;
    color: var(--muted);
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 600;
    padding: 2px 0;
    cursor: pointer;
  }
  .lang-switch button.on { color: var(--ink); }
  .lang-sep { color: var(--line); user-select: none; }
  .paused-note { font-size: 11.5px; color: var(--rose); font-weight: 500; }

  /* Clean Underline Navigation Tabs (zero capsule/box clutter) */
  .nav-tabs {
    display: flex;
    gap: 20px;
  }
  .nav-tab {
    border: none;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--muted);
    font-family: inherit;
    font-size: 13px;
    font-weight: 500;
    padding: 6px 0 9px;
    cursor: pointer;
    transition: color 0.14s ease, border-color 0.14s ease;
  }
  .nav-tab.active {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }

  /* Open Borderless Sections separated by hairlines */
  .section {
    padding: 14px 14px 16px;
    border-bottom: 1px solid var(--line);
  }
  .section:last-child { border-bottom: none; }
  .section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .section-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--ink-2);
    letter-spacing: -0.01em;
  }
  .mode-links { display: inline-flex; align-items: center; gap: 10px; }
  .mode-links button {
    border: none;
    background: transparent;
    color: var(--muted);
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 500;
    padding: 2px 0;
    cursor: pointer;
    border-bottom: 1.5px solid transparent;
  }
  .mode-links button.inc-on { color: var(--accent); border-bottom-color: var(--accent); }
  .mode-links button.exc-on { color: var(--rose); border-bottom-color: var(--rose); }

  /* Single Edge-Cached WebP Sprite */
  .sp-t {
    background-image: url("${spriteUrl}");
    background-repeat: no-repeat;
    background-size: ${taskBgW}% ${taskBgH}%;
  }
  .sp-r {
    background-image: url("${spriteUrl}");
    background-repeat: no-repeat;
    background-size: ${rewBgW}% ${rewBgH}%;
  }
  ${spriteCssRules.join("\n  ")}

  /* Borderless Tactile Icon Tiles */
  .task-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: 8px;
  }
  .task-card {
    position: relative;
    background: var(--subtle);
    border-radius: 10px;
    padding: 6px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    user-select: none;
    box-shadow: inset 0 0 0 1.5px transparent;
    transition: transform 0.1s ease, background 0.12s ease, box-shadow 0.12s ease;
    contain: layout style paint;
  }
  .task-card:active { transform: scale(0.97); }
  .task-card .art {
    width: 100%;
    aspect-ratio: 80 / 36;
    border-radius: 6px;
  }
  .task-card .lbl {
    font-size: 11px;
    font-weight: 500;
    color: var(--ink);
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .icon-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
    gap: 7px;
  }
  .icon-card {
    position: relative;
    background: var(--subtle);
    border-radius: 10px;
    padding: 7px 4px 6px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    user-select: none;
    box-shadow: inset 0 0 0 1.5px transparent;
    transition: transform 0.1s ease, background 0.12s ease, box-shadow 0.12s ease;
    contain: layout style paint;
  }
  .icon-card:active { transform: scale(0.96); }
  .icon-card .art { width: 46px; height: 46px; border-radius: 7px; }
  .icon-card .lbl {
    font-size: 10px;
    font-weight: 500;
    color: var(--ink-2);
    text-align: center;
    line-height: 1.15;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .sel-inc { background: var(--violet-bg) !important; box-shadow: inset 0 0 0 1.5px var(--accent) !important; }
  .sel-inc .lbl { color: var(--ink); }
  .sel-exc { background: var(--rose-bg) !important; box-shadow: inset 0 0 0 1.5px var(--rose) !important; }
  .sel-exc .lbl { color: #9f1239; }
  .badge {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 16px;
    height: 16px;
    border-radius: 999px;
    font-size: 9.5px;
    font-weight: 700;
    display: none;
    align-items: center;
    justify-content: center;
  }
  .sel-inc .badge { display: flex; background: var(--accent-grad); color: #fff; }
  .sel-exc .badge { display: flex; background: var(--rose); color: #fff; }

  /* Clean Flat List Rows (hairline separators, zero box borders) */
  .flat-list { display: flex; flex-direction: column; }
  .rule-row {
    padding: 12px 0;
    border-bottom: 1px solid var(--line);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .rule-row:last-child { border-bottom: none; }
  .rule-row.disabled { opacity: 0.48; }
  .icon-tray {
    min-width: 36px;
    max-width: 72px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px;
    flex-shrink: 0;
  }
  .mini-t { width: 44px; height: 20px; border-radius: 4px; }
  .mini-r { width: 26px; height: 26px; border-radius: 5px; }
  .mini-exc { outline: 1.5px solid var(--rose); opacity: 0.7; }
  .row-body { min-width: 0; flex: 1; }
  .row-title { font-size: 13.5px; font-weight: 500; color: var(--ink); word-break: break-word; }
  .row-sub {
    font-size: 11px;
    color: var(--muted);
    margin-top: 2px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .row-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

  /* Signature Indigo-Violet-Pink Switch */
  .switch {
    position: relative;
    width: 38px;
    height: 21px;
    border-radius: 999px;
    background: #e3e3eb;
    border: none;
    cursor: pointer;
    padding: 0;
    transition: background 0.14s ease;
  }
  .switch.on { background: var(--accent-grad); }
  .switch::after {
    content: "";
    position: absolute;
    top: 2px;
    left: 2px;
    width: 17px;
    height: 17px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18);
    transition: transform 0.14s ease;
  }
  .switch.on::after { transform: translateX(17px); }

  .icon-btn {
    border: none;
    background: transparent;
    color: var(--muted);
    width: 26px;
    height: 26px;
    border-radius: 6px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
  }
  .icon-btn:active { color: var(--rose); }

  .preset-add {
    border: none;
    background: var(--subtle);
    color: var(--ink);
    border-radius: 8px;
    padding: 6px 12px;
    font-family: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    flex-shrink: 0;
  }
  .preset-add:active { background: var(--violet-bg); color: var(--accent); }

  /* Summary Row in Active Tab */
  .summary-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 8px;
  }
  .big-num {
    font-family: "Newsreader", Georgia, serif;
    font-size: 28px;
    font-weight: 500;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .big-num span { font-size: 16px; color: var(--muted); font-family: inherit; font-weight: 400; }
  .muted-meta { font-size: 11.5px; color: var(--muted); }
  .meter-bar {
    height: 6px;
    border-radius: 999px;
    background: var(--track);
    display: flex;
    overflow: hidden;
    gap: 2px;
  }
  .meter-seg { height: 100%; border-radius: 999px; transition: width 0.16s ease; }
  .meter-seg.t { background: var(--seg-1); }
  .meter-seg.r { background: var(--seg-2); }
  .meter-seg.x { background: var(--seg-3); }

  .share-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-top: 4px;
    font-size: 12px;
    color: var(--ink-2);
  }
  .share-link {
    border: none;
    background: transparent;
    color: var(--accent);
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    padding: 4px 0;
  }

  /* Compact Sticky Bottom Composer Bar */
  .bottom-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    background: var(--bg);
    border-top: 1px solid var(--line);
    padding: 8px 14px 12px;
  }
  .bottom-inner { max-width: 572px; margin: 0 auto; }
  .bottom-meter { margin-bottom: 8px; }
  .bottom-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .preview-box { min-width: 0; flex: 1; }
  .preview-meta { font-size: 10.5px; color: var(--muted); }
  .preview-text {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--ink);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bottom-actions { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
  .btn-primary {
    border: none;
    background: var(--ink);
    color: #ffffff;
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 500;
    padding: 9px 16px;
    border-radius: 9px;
    cursor: pointer;
    white-space: nowrap;
    transition: opacity 0.14s ease, transform 0.1s ease;
  }
  .btn-primary:active:not(:disabled) { transform: scale(0.97); }
  .btn-primary:disabled { background: #e8e8ef; color: var(--muted); cursor: not-allowed; }

  .toast {
    position: fixed;
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--ink);
    color: #ffffff;
    padding: 7px 14px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 500;
    z-index: 99;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.14s ease;
    max-width: 90%;
    text-align: center;
  }
  .toast.show { opacity: 1; }
  .empty-note { padding: 24px 0; text-align: center; color: var(--muted); font-size: 12.5px; }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 14px 16px;
    margin-bottom: 14px;
  }
  .kpi-val {
    font-family: "Newsreader", Georgia, serif;
    font-size: 28px;
    font-weight: 500;
    line-height: 1.05;
    font-variant-numeric: tabular-nums;
  }
  .kpi-lbl { font-size: 11.5px; color: var(--muted); margin-top: 2px; }
  .kpi-sub { font-size: 11px; color: var(--accent); margin-top: 2px; font-weight: 500; }
  .stat-row {
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 12.5px;
  }
  .stat-row:last-child { border-bottom: none; }
  .stat-code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .stat-num { font-weight: 600; color: var(--ink-2); flex-shrink: 0; font-variant-numeric: tabular-nums; }
  .hidden { display: none !important; }
</style>
</head>
<body>
  <div id="toast" class="toast"></div>

  <div class="wrap">
    <div class="topbar">
      <div class="head">
        <h1 class="brand">Hell composer</h1>
        <div class="head-tools">
          <span id="pausedTag" class="paused-note hidden"></span>
          <div class="lang-switch" role="group" aria-label="Language">
            <button id="langVi" class="on" onclick="setLang('vi')">VI</button>
            <span class="lang-sep">/</span>
            <button id="langEn" onclick="setLang('en')">EN</button>
          </div>
          <button class="text-btn" onclick="runTest()">Test</button>
        </div>
      </div>
      <div class="nav-tabs">
        <button id="tabBuild" class="nav-tab active" onclick="switchTab('build')"></button>
        <button id="tabList" class="nav-tab" onclick="switchTab('list')"></button>
        <button id="tabPresets" class="nav-tab" onclick="switchTab('presets')"></button>
        <button id="tabAdmin" class="nav-tab hidden" onclick="switchTab('admin')">Admin</button>
      </div>
    </div>

    <div id="errBox" class="empty-note hidden"></div>

    <div id="viewBuild">
      <div class="section">
        <div class="section-head">
          <span id="lblTasks" class="section-title"></span>
          <div class="mode-links">
            <button id="modeInc" class="inc-on" onclick="setTaskMode('inc')"></button>
            <button id="modeExc" onclick="setTaskMode('exc')"></button>
          </div>
        </div>
        <div id="taskGrid" class="task-grid"></div>
      </div>

      <div class="section">
        <div class="section-head">
          <span id="lblPriority" class="section-title"></span>
        </div>
        <div id="priorityGrid" class="icon-grid"></div>
      </div>

      <div class="section">
        <div class="section-head">
          <span id="lblChests" class="section-title"></span>
        </div>
        <div id="chestGrid" class="icon-grid"></div>
      </div>
    </div>

    <div id="viewList" class="hidden">
      <div class="section">
        <div class="section-head">
          <span id="lblActiveRules" class="section-title"></span>
          <button id="btnReset" class="text-btn" onclick="resetRules()"></button>
        </div>
        <div id="ruleList" class="flat-list">
          <div id="loadingBox" class="empty-note"></div>
        </div>
      </div>

      <div class="section">
        <div class="summary-row">
          <div class="big-num"><b id="activeRatio">0</b> <span id="totalRatio"></span></div>
          <span id="lastPostInfo" class="muted-meta"></span>
        </div>
        <div class="meter-bar" style="margin-bottom:14px">
          <div id="segActive" class="meter-seg t" style="width:0%"></div>
        </div>
        <div class="share-line">
          <span id="lblShareSub"></span>
          <button id="btnShare" class="share-link" onclick="shareBot()"></button>
        </div>
      </div>
    </div>

    <div id="viewPresets" class="hidden">
      <div class="section">
        <div class="section-head">
          <span id="lblPresets" class="section-title"></span>
        </div>
        <div id="presetList" class="flat-list"></div>
      </div>
    </div>

    <div id="viewAdmin" class="hidden">
      <div class="section">
        <div class="section-head">
          <span class="section-title" id="lblAdminOverview"></span>
          <button class="text-btn" onclick="loadAdminStats(true)" id="btnAdminRefresh"></button>
        </div>
        <div id="adminBody" class="empty-note">...</div>
      </div>
    </div>
  </div>

  <div id="bottomBar" class="bottom-bar">
    <div class="bottom-inner">
      <div class="meter-bar bottom-meter">
        <div id="segT" class="meter-seg t" style="width:0%"></div>
        <div id="segR" class="meter-seg r" style="width:0%"></div>
        <div id="segX" class="meter-seg x" style="width:0%"></div>
      </div>
      <div class="bottom-row">
        <div class="preview-box">
          <div class="preview-meta"><span id="meterPill"></span></div>
          <div id="previewLine" class="preview-text"></div>
        </div>
        <div class="bottom-actions">
          <button id="btnClear" class="text-btn hidden" onclick="clearDraft()"></button>
          <button id="btnSave" class="btn-primary" disabled onclick="saveDraft()"></button>
        </div>
      </div>
    </div>
  </div>

<script>
const CATALOG = ${JSON.stringify(bootCatalog)};
CATALOG.byCode = {};
CATALOG.tasks.forEach((t) => { t.kind = "t"; CATALOG.byCode[t.code] = t; });
CATALOG.rewards.forEach((r) => { r.kind = "r"; CATALOG.byCode[r.code] = r; });

const UI_TEXT = {
  vi: {
    paused: "Tạm dừng",
    tabBuild: "Tạo mới",
    tabList: "Đang cài",
    tabPresets: "Mẫu nhanh",
    tasksHead: "Nhiệm vụ · trống = tất cả",
    inc: "Nhận",
    exc: "Loại trừ",
    priorityHead: "Phần thưởng ưu tiên",
    chestsHead: "Rương quái",
    activeHead: "Bộ lọc đang áp dụng",
    reset: "Đặt lại mặc định",
    loading: "Đang tải bộ lọc...",
    lastPost: "Bài gần nhất #",
    notChecked: "Chưa kiểm tra",
    enabledSuffix: " đang bật",
    presetsHead: "Thêm nhanh 1 chạm",
    addBtn: "Thêm",
    clearBtn: "Xóa chọn",
    saveBtn: "Lưu bộ lọc",
    savingBtn: "Đang lưu...",
    selectedCount: (n) => n ? ("Đã chọn " + n + " mục") : "0 mục đã chọn",
    tapHint: "Chạm vào hình để bắt đầu chọn",
    anyEvent: "Mọi sự kiện",
    exclPrefix: " · trừ ",
    emptyRules: "Chưa có bộ lọc nào. Chuyển sang Tạo mới để chọn hình.",
    openFromTg: "Hãy mở giao diện này trực tiếp từ Telegram bot.",
    testingToast: "Đang gửi yêu cầu kiểm tra...",
    errPrefix: "Lỗi: ",
    shareSub: "Miễn phí cho cộng đồng Lords Mobile",
    shareBtn: "Chia sẻ cho Bang hội →",
    shareText: "Bot báo Hell Event Lords Mobile miễn phí (chọn trực tiếp bằng hình Watcher, Cổ vật, Chaos Dragon, Rương quái):",
    adminOverview: "Thống kê hệ thống (Chỉ Admin)",
    adminRefresh: "Làm mới",
    adminActiveUsers: "Người dùng hoạt động",
    adminTotalRules: "Bộ lọc đang bật",
    adminAlertsSent: "Tổng thông báo đã gửi",
    adminUnknowns: "Biểu tượng lạ đã gặp",
    adminLangSplit: "Tỉ lệ ngôn ngữ (VI / EN)",
    adminTopFilters: "Bộ lọc phổ biến nhất",
    adminRecentBc: "Phát sóng gần đây",
    adminRecentUsers: "Người dùng mới nhất",
    adminBlocked: "đã chặn",
    adminPaused: "tạm dừng",
  },
  en: {
    paused: "Paused",
    tabBuild: "Compose",
    tabList: "Active",
    tabPresets: "Presets",
    tasksHead: "Tasks · empty = any",
    inc: "Include",
    exc: "Exclude",
    priorityHead: "Priority rewards",
    chestsHead: "Monster chests",
    activeHead: "Active filters",
    reset: "Reset default",
    loading: "Loading filters...",
    lastPost: "Latest #",
    notChecked: "Not checked",
    enabledSuffix: " enabled",
    presetsHead: "One-tap presets",
    addBtn: "Add",
    clearBtn: "Clear",
    saveBtn: "Save filter",
    savingBtn: "Saving...",
    selectedCount: (n) => n ? (n + " selected") : "0 selected",
    tapHint: "Tap icons above to compose a filter",
    anyEvent: "Any event",
    exclPrefix: " · excl. ",
    emptyRules: "No filters yet. Switch to Compose to pick icons.",
    openFromTg: "Please open this Mini App directly from your Telegram bot.",
    testingToast: "Triggering live test...",
    errPrefix: "Error: ",
    shareSub: "Free & open source for Lords Mobile players",
    shareBtn: "Share with guild →",
    shareText: "Free Lords Mobile Hell Event alert bot with visual icon picker (Watcher, Artifact, Chaos Dragon, Monster Chests):",
    adminOverview: "System analytics (Admin only)",
    adminRefresh: "Refresh",
    adminActiveUsers: "Active users",
    adminTotalRules: "Enabled rules",
    adminAlertsSent: "Total alerts delivered",
    adminUnknowns: "Unknown icons logged",
    adminLangSplit: "Language split (VI / EN)",
    adminTopFilters: "Top active filters",
    adminRecentBc: "Recent broadcasts",
    adminRecentUsers: "Recent users",
    adminBlocked: "blocked",
    adminPaused: "paused",
  },
};

const TRASH_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>';

const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  try {
    tg.setHeaderColor("#ffffff");
    tg.setBackgroundColor("#ffffff");
  } catch {}
}

let LANG = "vi";
let STATE = null;
let IS_ADMIN = false;
let ADMIN_STATS = null;
let TASK_MODE = "inc";
let DRAFT = { incTasks: new Set(), excTasks: new Set(), incRewards: new Set() };
let CURRENT_TAB = new URLSearchParams(location.search).get("tab") === "list" ? "list" : "build";
let SAVING = false;

const CARD_ELS = new Map();
const BADGE_ELS = new Map();
const LBL_ELS = new Map();

function t(key) { return UI_TEXT[LANG][key]; }
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function nameOf(code) {
  const it = CATALOG.byCode[code];
  return it ? it[LANG] : code;
}

function haptic(type) {
  try {
    if (type === "selection") tg?.HapticFeedback?.selectionChanged();
    else tg?.HapticFeedback?.notificationOccurred(type);
  } catch {}
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
}

async function api(path, body = null) {
  const headers = { "X-Telegram-Init-Data": tg?.initData || "" };
  const opts = { method: body ? "POST" : "GET", headers };
  if (body) {
    headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const resp = await fetch(path, opts);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || data.ok === false) throw new Error(data.error || ("HTTP " + resp.status));
  return data;
}

function initStaticDom() {
  document.getElementById("taskGrid").innerHTML = CATALOG.tasks.map((item) =>
    '<div class="task-card" data-code="' + item.code + '" onclick="toggleTask(\\'' + item.code + '\\')">' +
      '<div class="badge">✓</div>' +
      '<div class="art sp-t sp-t-' + item.idx + '"></div>' +
      '<div class="lbl"></div>' +
    '</div>'
  ).join("");

  const mkIcon = (item) =>
    '<div class="icon-card" data-code="' + item.code + '" onclick="toggleReward(\\'' + item.code + '\\')">' +
      '<div class="badge">✓</div>' +
      '<div class="art sp-r sp-r-' + item.idx + '"></div>' +
      '<div class="lbl"></div>' +
    '</div>';

  document.getElementById("priorityGrid").innerHTML =
    CATALOG.rewards.filter((r) => r.group === "priority").map(mkIcon).join("");
  document.getElementById("chestGrid").innerHTML =
    CATALOG.rewards.filter((r) => r.group === "chest").map(mkIcon).join("");

  document.querySelectorAll("[data-code]").forEach((el) => {
    const code = el.getAttribute("data-code");
    CARD_ELS.set(code, el);
    BADGE_ELS.set(code, el.querySelector(".badge"));
    LBL_ELS.set(code, el.querySelector(".lbl"));
  });
}

function renderPresets() {
  document.getElementById("presetList").innerHTML = CATALOG.presets.map((p) => {
    const it = CATALOG.byCode[p.icon];
    const ico = it
      ? (it.kind === "t"
          ? '<span class="mini-t sp-t sp-t-' + it.idx + '"></span>'
          : '<span class="mini-r sp-r sp-r-' + it.idx + '"></span>')
      : "";
    return '<div class="rule-row">' +
      '<div class="icon-tray">' + ico + '</div>' +
      '<div class="row-body">' +
        '<div class="row-title">' + p[LANG] + '</div>' +
        '<div class="row-sub">' + p.expr + '</div>' +
      '</div>' +
      '<button class="preset-add" onclick="addPreset(\\'' + p.id + '\\')">' + t("addBtn") + '</button>' +
    '</div>';
  }).join("");
}

function applyLanguage() {
  document.documentElement.lang = LANG;
  document.getElementById("langVi").classList.toggle("on", LANG === "vi");
  document.getElementById("langEn").classList.toggle("on", LANG === "en");
  document.getElementById("pausedTag").textContent = t("paused");
  document.getElementById("tabBuild").textContent = t("tabBuild");
  document.getElementById("tabPresets").textContent = t("tabPresets");
  document.getElementById("lblTasks").textContent = t("tasksHead");
  document.getElementById("modeInc").textContent = t("inc");
  document.getElementById("modeExc").textContent = t("exc");
  document.getElementById("lblPriority").textContent = t("priorityHead");
  document.getElementById("lblChests").textContent = t("chestsHead");
  document.getElementById("lblActiveRules").textContent = t("activeHead");
  document.getElementById("btnReset").textContent = t("reset");
  document.getElementById("lblPresets").textContent = t("presetsHead");
  document.getElementById("btnClear").textContent = t("clearBtn");
  document.getElementById("lblShareSub").textContent = t("shareSub");
  document.getElementById("btnShare").textContent = t("shareBtn");
  document.getElementById("lblAdminOverview").textContent = t("adminOverview");
  document.getElementById("btnAdminRefresh").textContent = t("adminRefresh");
  if (ADMIN_STATS) renderAdminStats();

  const loadingBox = document.getElementById("loadingBox");
  if (loadingBox) loadingBox.textContent = t("loading");

  const countLabel = STATE ? String(STATE.rules.length) : "·";
  document.getElementById("tabList").textContent = t("tabList") + " (" + countLabel + ")";

  LBL_ELS.forEach((el, code) => { el.textContent = nameOf(code); });
  renderPresets();
  updatePreviewAndMeter();
  if (STATE) renderHeaderAndList();
}

function setLang(lang) {
  if (lang !== "vi" && lang !== "en") return;
  if (LANG === lang) return;
  LANG = lang;
  applyLanguage();
  if (STATE) {
    enqueueOptimistic(() => { STATE.lang = lang; }, { type: "set_lang", lang });
  }
}

function updateCardVisual(code) {
  const el = CARD_ELS.get(code);
  const badge = BADGE_ELS.get(code);
  if (!el || !badge) return;
  const isInc = DRAFT.incTasks.has(code) || DRAFT.incRewards.has(code);
  const isExc = DRAFT.excTasks.has(code);
  el.classList.toggle("sel-inc", isInc);
  el.classList.toggle("sel-exc", isExc);
  if (isExc) badge.textContent = "×";
  else if (isInc) badge.textContent = "✓";
}

function buildDraftExpr() {
  const incT = CATALOG.tasks.filter((item) => DRAFT.incTasks.has(item.code)).map((item) => item.code);
  const excT = CATALOG.tasks.filter((item) => DRAFT.excTasks.has(item.code)).map((item) => item.code);
  const incR = CATALOG.rewards.filter((item) => DRAFT.incRewards.has(item.code)).map((item) => item.code);
  const parts = [];
  if (incT.length) parts.push(incT.join("|"));
  if (incR.length) parts.push(incR.join("|"));
  if (!parts.length && excT.length) parts.push("*");
  if (!parts.length) return null;
  let expr = parts.join(" + ");
  if (excT.length) expr += " " + excT.map((c) => "-" + c).join(" ");
  return { expr, incT, excT, incR };
}

function updatePreviewAndMeter() {
  const nT = DRAFT.incTasks.size;
  const nR = DRAFT.incRewards.size;
  const nX = DRAFT.excTasks.size;
  const total = nT + nR + nX;

  document.getElementById("meterPill").textContent = UI_TEXT[LANG].selectedCount(total);
  document.getElementById("btnClear").classList.toggle("hidden", total === 0);

  const denom = Math.max(total, 6);
  document.getElementById("segT").style.width = (nT ? Math.max(10, (nT / denom) * 100) : 0) + "%";
  document.getElementById("segR").style.width = (nR ? Math.max(10, (nR / denom) * 100) : 0) + "%";
  document.getElementById("segX").style.width = (nX ? Math.max(10, (nX / denom) * 100) : 0) + "%";

  const built = buildDraftExpr();
  const prevEl = document.getElementById("previewLine");
  const btnSave = document.getElementById("btnSave");
  if (!built) {
    prevEl.textContent = t("tapHint");
    btnSave.disabled = true;
    btnSave.textContent = t("saveBtn");
  } else {
    const segs = [];
    if (built.incT.length) segs.push(built.incT.map(nameOf).join(" / "));
    if (built.incR.length) segs.push(built.incR.map(nameOf).join(" / "));
    let txt = segs.length ? segs.join(" + ") : t("anyEvent");
    if (built.excT.length) txt += t("exclPrefix") + built.excT.map(nameOf).join(", ");
    prevEl.textContent = txt;
    btnSave.disabled = SAVING;
    btnSave.textContent = SAVING ? t("savingBtn") : t("saveBtn");
  }
}

function switchTab(tab) {
  CURRENT_TAB = tab;
  document.getElementById("tabBuild").classList.toggle("active", tab === "build");
  document.getElementById("tabList").classList.toggle("active", tab === "list");
  document.getElementById("tabPresets").classList.toggle("active", tab === "presets");
  document.getElementById("tabAdmin").classList.toggle("active", tab === "admin");
  document.getElementById("viewBuild").classList.toggle("hidden", tab !== "build");
  document.getElementById("viewList").classList.toggle("hidden", tab !== "list");
  document.getElementById("viewPresets").classList.toggle("hidden", tab !== "presets");
  document.getElementById("viewAdmin").classList.toggle("hidden", tab !== "admin");
  document.getElementById("bottomBar").classList.toggle("hidden", tab !== "build");
  if (tab === "admin" && IS_ADMIN && !ADMIN_STATS) loadAdminStats(false);
  haptic("selection");
}

function fmtAgo(ts) {
  if (!ts) return "—";
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  if (diff < 60) return diff + "s";
  if (diff < 3600) return Math.floor(diff / 60) + "m";
  if (diff < 86400) return Math.floor(diff / 3600) + "h";
  return Math.floor(diff / 86400) + "d";
}

function renderAdminStats() {
  const s = ADMIN_STATS;
  const el = document.getElementById("adminBody");
  if (!s) return;
  const langTot = Math.max(1, s.users.vi + s.users.en);
  const viPct = Math.round((s.users.vi / langTot) * 100);
  const enPct = 100 - viPct;

  const topHtml = s.top_filters.length
    ? s.top_filters.map((f) => '<div class="stat-row"><span class="stat-code">' + esc(f.expr) + '</span><span class="stat-num">' + Number(f.count || 0) + '</span></div>').join("")
    : '<div class="muted-meta">—</div>';

  const bcHtml = s.broadcasts.recent.length
    ? s.broadcasts.recent.map((b) => '<div class="stat-row"><span class="stat-code">#' + Number(b.post_id || 0) + ' · ' + esc((b.tasks || []).join("+") || "hell") + '</span><span class="stat-num">' + Number(b.sent_count || 0) + '/' + Number(b.matched_count || 0) + ' · ' + fmtAgo(b.created_at) + '</span></div>').join("")
    : '<div class="muted-meta">—</div>';

  const userHtml = s.recent_users.length
    ? s.recent_users.map((u) => {
        const who = u.username ? ("@" + u.username) : ("#" + u.chat_id);
        const flag = !u.active ? (" · " + t("adminBlocked")) : u.paused ? (" · " + t("adminPaused")) : "";
        return '<div class="stat-row"><span class="stat-code">' + esc(who) + ' (' + esc(String(u.lang || "en").toUpperCase()) + esc(flag) + ')</span><span class="stat-num">' + Number(u.rule_count || 0) + ' rule · ' + fmtAgo(u.created_at) + '</span></div>';
      }).join("")
    : '<div class="muted-meta">—</div>';

  el.className = "";
  el.innerHTML =
    '<div class="kpi-grid">' +
      '<div><div class="kpi-val">' + Number(s.users.active || 0) + ' <span style="font-size:15px;color:var(--muted)">/ ' + Number(s.users.total || 0) + '</span></div><div class="kpi-lbl">' + esc(t("adminActiveUsers")) + '</div><div class="kpi-sub">+' + Number(s.users.new_24h || 0) + ' (24h) · +' + Number(s.users.new_7d || 0) + ' (7d)</div></div>' +
      '<div><div class="kpi-val">' + Number(s.rules.enabled || 0) + '</div><div class="kpi-lbl">' + esc(t("adminTotalRules")) + '</div><div class="kpi-sub">' + Number(s.users.blocked || 0) + ' ' + esc(t("adminBlocked")) + ' · ' + Number(s.users.paused || 0) + ' ' + esc(t("adminPaused")) + '</div></div>' +
      '<div><div class="kpi-val">' + Number(s.broadcasts.total_sent || 0) + '</div><div class="kpi-lbl">' + esc(t("adminAlertsSent")) + '</div><div class="kpi-sub">' + Number(s.broadcasts.total || 0) + ' #Hell</div></div>' +
      '<div><div class="kpi-val">' + Number(s.unknown_count || 0) + '</div><div class="kpi-lbl">' + esc(t("adminUnknowns")) + '</div><div class="kpi-sub">' + esc(s.mode) + '</div></div>' +
    '</div>' +
    '<div style="margin-bottom:16px">' +
      '<div class="summary-row" style="margin-bottom:5px"><span class="muted-meta">' + esc(t("adminLangSplit")) + '</span><span class="muted-meta">VI ' + Number(s.users.vi || 0) + ' (' + viPct + '%) · EN ' + Number(s.users.en || 0) + ' (' + enPct + '%)</span></div>' +
      '<div class="meter-bar"><div class="meter-seg t" style="width:' + viPct + '%"></div><div class="meter-seg r" style="width:' + enPct + '%"></div></div>' +
    '</div>' +
    '<div style="margin-bottom:16px"><div class="section-title" style="margin-bottom:6px">' + esc(t("adminTopFilters")) + '</div>' + topHtml + '</div>' +
    '<div style="margin-bottom:16px"><div class="section-title" style="margin-bottom:6px">' + esc(t("adminRecentBc")) + '</div>' + bcHtml + '</div>' +
    '<div><div class="section-title" style="margin-bottom:6px">' + esc(t("adminRecentUsers")) + '</div>' + userHtml + '</div>';
}

async function loadAdminStats(notify = false) {
  if (!IS_ADMIN) return;
  try {
    const res = await api("/api/admin/stats");
    ADMIN_STATS = res.stats;
    renderAdminStats();
    if (notify) showToast("OK");
  } catch (err) {
    document.getElementById("adminBody").textContent = t("errPrefix") + err.message;
  }
}

function setTaskMode(mode) {
  TASK_MODE = mode;
  document.getElementById("modeInc").className = mode === "inc" ? "inc-on" : "";
  document.getElementById("modeExc").className = mode === "exc" ? "exc-on" : "";
  haptic("selection");
}

function toggleTask(code) {
  if (TASK_MODE === "inc") {
    if (DRAFT.incTasks.has(code)) DRAFT.incTasks.delete(code);
    else { DRAFT.incTasks.add(code); DRAFT.excTasks.delete(code); }
  } else {
    if (DRAFT.excTasks.has(code)) DRAFT.excTasks.delete(code);
    else { DRAFT.excTasks.add(code); DRAFT.incTasks.delete(code); }
  }
  updateCardVisual(code);
  updatePreviewAndMeter();
  haptic("selection");
}

function toggleReward(code) {
  if (DRAFT.incRewards.has(code)) DRAFT.incRewards.delete(code);
  else DRAFT.incRewards.add(code);
  updateCardVisual(code);
  updatePreviewAndMeter();
  haptic("selection");
}

function clearDraft() {
  const touched = [...DRAFT.incTasks, ...DRAFT.excTasks, ...DRAFT.incRewards];
  DRAFT = { incTasks: new Set(), excTasks: new Set(), incRewards: new Set() };
  touched.forEach(updateCardVisual);
  updatePreviewAndMeter();
  haptic("selection");
}

function renderHeaderAndList() {
  if (!STATE) return;
  const totalCnt = STATE.rules.length;
  const enabledCnt = STATE.rules.filter((r) => r.enabled).length;
  document.getElementById("tabList").textContent = t("tabList") + " (" + totalCnt + ")";
  document.getElementById("activeRatio").textContent = String(enabledCnt);
  document.getElementById("totalRatio").textContent = "/ " + totalCnt + t("enabledSuffix");
  document.getElementById("segActive").style.width = (totalCnt ? (enabledCnt / totalCnt) * 100 : 0) + "%";
  document.getElementById("pausedTag").classList.toggle("hidden", !STATE.paused);

  const lastId = STATE.last_checked?.post_id;
  document.getElementById("lastPostInfo").textContent = lastId ? (t("lastPost") + lastId) : t("notChecked");

  const listEl = document.getElementById("ruleList");
  if (!totalCnt) {
    listEl.innerHTML = '<div class="empty-note">' + t("emptyRules") + '</div>';
    return;
  }

  listEl.innerHTML = STATE.rules.map((r) => {
    const iconBits = [];
    (r.include || []).forEach((grp) => {
      grp.forEach((code) => {
        const it = CATALOG.byCode[code];
        if (!it || iconBits.length >= 4) return;
        iconBits.push(it.kind === "t"
          ? '<span class="mini-t sp-t sp-t-' + it.idx + '"></span>'
          : '<span class="mini-r sp-r sp-r-' + it.idx + '"></span>');
      });
    });
    (r.exclude || []).forEach((code) => {
      const it = CATALOG.byCode[code];
      if (!it || iconBits.length >= 4) return;
      iconBits.push(it.kind === "t"
        ? '<span class="mini-t mini-exc sp-t sp-t-' + it.idx + '"></span>'
        : '<span class="mini-r mini-exc sp-r sp-r-' + it.idx + '"></span>');
    });

    const humanParts = (r.include || []).map((g) => g.includes("*") ? t("anyEvent") : g.map(nameOf).join(" / "));
    let title = humanParts.join(" + ");
    if (r.exclude && r.exclude.length) {
      title += t("exclPrefix") + r.exclude.map(nameOf).join(", ");
    }

    return '<div class="rule-row' + (r.enabled ? '' : ' disabled') + '">' +
      '<div class="icon-tray">' + (iconBits.join("") || '') + '</div>' +
      '<div class="row-body">' +
        '<div class="row-title">' + esc(title) + '</div>' +
        '<div class="row-sub">#' + Number(r.id) + ' · ' + esc(r.expr) + '</div>' +
      '</div>' +
      '<div class="row-right">' +
        '<button class="icon-btn" onclick="deleteRule(' + r.id + ')" aria-label="Delete">' + TRASH_SVG + '</button>' +
        '<button class="switch' + (r.enabled ? ' on' : '') + '" onclick="toggleRule(' + r.id + ')" aria-label="Toggle"></button>' +
      '</div>' +
    '</div>';
  }).join("");
}

let syncChain = Promise.resolve();
function enqueueOptimistic(optimisticFn, payload) {
  const prev = STATE ? JSON.parse(JSON.stringify(STATE)) : null;
  if (optimisticFn && STATE) {
    optimisticFn();
    renderHeaderAndList();
  }
  haptic("selection");

  syncChain = syncChain.then(async () => {
    try {
      const res = await api("/api/action", payload);
      if (res.state) STATE = res.state;
      renderHeaderAndList();
      if (res.message) showToast(res.message);
    } catch (err) {
      if (prev) {
        STATE = prev;
        LANG = STATE.lang || "vi";
        applyLanguage();
      }
      showToast(t("errPrefix") + err.message);
      haptic("error");
    }
  });
}

async function saveDraft() {
  const built = buildDraftExpr();
  if (!built || SAVING) return;
  SAVING = true;
  updatePreviewAndMeter();
  try {
    const res = await api("/api/action", { type: "add_rule", expr: built.expr });
    if (res.state) STATE = res.state;
    renderHeaderAndList();
    clearDraft();
    switchTab("list");
    if (res.message) showToast(res.message);
    haptic("success");
  } catch (err) {
    showToast(t("errPrefix") + err.message);
    haptic("error");
  } finally {
    SAVING = false;
    updatePreviewAndMeter();
  }
}

function addPreset(id) { enqueueOptimistic(null, { type: "add_preset", id }); }
function toggleRule(id) {
  enqueueOptimistic(() => {
    const r = STATE.rules.find((x) => x.id === id);
    if (r) r.enabled = !r.enabled;
  }, { type: "toggle_rule", id });
}
function deleteRule(id) {
  enqueueOptimistic(() => {
    STATE.rules = STATE.rules.filter((x) => x.id !== id);
  }, { type: "delete_rule", id });
}
function resetRules() { enqueueOptimistic(null, { type: "reset_rules" }); }
function runTest() {
  showToast(t("testingToast"));
  enqueueOptimistic(null, { type: "test_live" });
}
function shareBot() {
  const botUrl = "https://t.me/" + CATALOG.botUsername;
  const shareUrl = "https://t.me/share/url?url=" + encodeURIComponent(botUrl) + "&text=" + encodeURIComponent(t("shareText"));
  if (tg?.openTelegramLink) tg.openTelegramLink(shareUrl);
  else window.open(shareUrl, "_blank", "noopener");
}

initStaticDom();
applyLanguage();
switchTab(CURRENT_TAB);

api("/api/state")
  .then((data) => {
    STATE = data.state;
    IS_ADMIN = Boolean(data.is_admin);
    document.getElementById("tabAdmin").classList.toggle("hidden", !IS_ADMIN);
    LANG = STATE.lang === "en" ? "en" : "vi";
    applyLanguage();
  })
  .catch((err) => {
    const box = document.getElementById("errBox");
    box.classList.remove("hidden");
    box.innerHTML = "<b>" + esc(err.message) + "</b><br/><br/>" + esc(t("openFromTg"));
    document.getElementById("viewBuild").classList.add("hidden");
    document.getElementById("viewList").classList.add("hidden");
    document.getElementById("viewPresets").classList.add("hidden");
    document.getElementById("bottomBar").classList.add("hidden");
  });
</script>
</body>
</html>`;
  _CACHED_HTML = { key: botUsername, html };
  return html;
}
