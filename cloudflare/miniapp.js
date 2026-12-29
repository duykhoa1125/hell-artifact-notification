/**
 * Compact, responsive, bilingual (VI / EN) Telegram Mini App renderer.
 * Uses a single edge-cached WebP sprite sheet and O(1) DOM class toggles for 60 FPS interaction.
 */

import { PRESETS, REWARDS, TASKS } from "./catalog.js";
import { SPRITE_H, SPRITE_VERSION, SPRITE_W } from "./sprite.js";

let _CACHED_HTML = null;

export function renderMiniAppHtml(env = {}) {
  const donateUrl = String(env.DONATE_URL || "").trim();
  const botUsername = String(env.BOT_USERNAME || "hell_artifact_notification_bot").trim().replace(/^@/, "");
  const cacheKey = `${donateUrl}|${botUsername}`;
  if (_CACHED_HTML && _CACHED_HTML.key === cacheKey) return _CACHED_HTML.html;

  const spriteUrl = `/sprite.webp?v=${SPRITE_VERSION}`;
  const bootCatalog = {
    tasks: TASKS.map((t) => ({ idx: t.idx, code: t.code, vi: t.vi, en: t.en })),
    rewards: REWARDS.map((r) => ({ idx: r.idx, code: r.code, vi: r.vi, en: r.en, group: r.group })),
    presets: PRESETS,
    donateUrl,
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
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
  :root {
    --outer: #f5f5f7;
    --surface: #ffffff;
    --group: #fafafa;
    --border: #ececf1;
    --border-strong: #dedee6;
    --ink: #141418;
    --ink-2: #5e5e68;
    --muted: #9494a0;
    --pill-bg: #f2f2f6;
    --accent-grad: linear-gradient(115deg, #27157f 0%, #6d44d8 52%, #eb6ec8 100%);
    --accent-seg-1: linear-gradient(115deg, #231173 0%, #4431b5 100%);
    --accent-seg-2: linear-gradient(115deg, #5c6be0 0%, #e771ca 100%);
    --accent-seg-3: linear-gradient(115deg, #e1487a 0%, #f472b6 100%);
    --blush-track: #fcecf7;
    --violet-ring: #6d44d8;
    --violet-soft: #f6f3ff;
    --rose-ring: #e1487a;
    --rose-soft: #fff2f6;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body {
    margin: 0;
    padding: 0;
    background: var(--surface);
    color: var(--ink);
    font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 13.5px;
    line-height: 1.35;
    -webkit-font-smoothing: antialiased;
    overflow-x: hidden;
  }
  body { padding-bottom: 84px; }

  @media (min-width: 580px) {
    html, body { background: var(--outer); }
    body { padding: 12px 12px 88px; }
    .sheet {
      max-width: 580px;
      margin: 0 auto;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      overflow: hidden;
      box-shadow: 0 2px 12px rgba(18, 18, 28, 0.03);
    }
  }

  .sticky-top {
    position: sticky;
    top: 0;
    z-index: 30;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    padding: 8px 12px;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 7px;
  }
  .serif-title {
    margin: 0;
    font-family: "Instrument Serif", Georgia, "Times New Roman", serif;
    font-size: 23px;
    font-weight: 400;
    line-height: 1;
    letter-spacing: -0.01em;
    color: var(--ink);
    white-space: nowrap;
  }
  .head-tools { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
  .chip-btn {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink-2);
    border-radius: 999px;
    padding: 4px 9px;
    font-size: 11.5px;
    font-weight: 500;
    font-family: inherit;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }
  .chip-btn:active { background: var(--pill-bg); }
  .lang-seg {
    display: inline-flex;
    background: var(--group);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 2px;
    gap: 1px;
  }
  .lang-seg button {
    border: none;
    background: transparent;
    color: var(--muted);
    font-family: inherit;
    font-size: 10.5px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 999px;
    cursor: pointer;
  }
  .lang-seg button.on {
    background: var(--surface);
    color: var(--ink);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
  }

  .seg-wrap {
    background: var(--group);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 3px;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 3px;
  }
  .seg-btn {
    border: 1px solid transparent;
    background: transparent;
    color: var(--ink-2);
    font-family: inherit;
    font-size: 12px;
    font-weight: 500;
    padding: 6px 4px;
    border-radius: 7px;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .seg-btn.active {
    background: var(--surface);
    color: var(--ink);
    border-color: var(--border);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  }

  .body-pad { padding: 10px 10px 4px; }

  .group {
    background: var(--group);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 9px;
    margin-bottom: 10px;
  }
  .group-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 7px;
    padding: 0 2px;
  }
  .group-label { font-size: 12px; font-weight: 500; color: var(--ink-2); }
  .link-btn {
    border: none;
    background: transparent;
    color: var(--muted);
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    padding: 2px 4px;
  }
  .link-btn:active { color: var(--ink); }

  .mini-seg {
    display: inline-flex;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 2px;
    gap: 2px;
  }
  .mini-seg button {
    border: none;
    background: transparent;
    color: var(--ink-2);
    font-family: inherit;
    font-size: 11px;
    font-weight: 500;
    padding: 2px 8px;
    border-radius: 5px;
    cursor: pointer;
  }
  .mini-seg button.inc-on { background: var(--violet-soft); color: var(--violet-ring); }
  .mini-seg button.exc-on { background: var(--rose-soft); color: var(--rose-ring); }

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

  .task-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(102px, 1fr));
    gap: 6px;
  }
  .task-card {
    position: relative;
    background: var(--surface);
    border: 1.5px solid var(--border);
    border-radius: 10px;
    padding: 5px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    user-select: none;
    contain: layout style paint;
  }
  .task-card .art {
    width: 100%;
    aspect-ratio: 80 / 36;
    border-radius: 6px;
    border: 1px solid rgba(20, 20, 28, 0.08);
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
    gap: 6px;
  }
  .icon-card {
    position: relative;
    background: var(--surface);
    border: 1.5px solid var(--border);
    border-radius: 10px;
    padding: 6px 3px 5px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    user-select: none;
    contain: layout style paint;
  }
  .icon-card .art {
    width: 44px;
    height: 44px;
    border-radius: 7px;
    border: 1px solid rgba(20, 20, 28, 0.08);
  }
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

  .sel-inc { border-color: var(--violet-ring) !important; background: var(--violet-soft) !important; }
  .sel-inc .lbl { color: var(--ink); }
  .sel-exc { border-color: var(--rose-ring) !important; background: var(--rose-soft) !important; }
  .sel-exc .lbl { color: #9f1239; }
  .badge {
    position: absolute;
    top: 3px;
    right: 3px;
    width: 16px;
    height: 16px;
    border-radius: 999px;
    font-size: 9.5px;
    font-weight: 600;
    display: none;
    align-items: center;
    justify-content: center;
  }
  .sel-inc .badge { display: flex; background: var(--accent-grad); color: #fff; }
  .sel-exc .badge { display: flex; background: var(--rose-ring); color: #fff; }

  .meter-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 12px;
    margin-bottom: 10px;
  }
  .meter-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }
  .meter-pill {
    font-size: 11px;
    font-weight: 500;
    color: var(--ink-2);
    background: var(--group);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 2px 8px;
  }
  .meter-num {
    font-family: "Instrument Serif", Georgia, serif;
    font-size: 26px;
    line-height: 1.05;
    color: var(--ink);
    font-variant-numeric: tabular-nums;
    margin-bottom: 8px;
  }
  .meter-num span { color: var(--muted); font-size: 18px; }
  .meter-bar {
    height: 14px;
    border-radius: 6px;
    background: var(--blush-track);
    display: flex;
    overflow: hidden;
    gap: 2px;
    padding: 2px;
  }
  .meter-seg { height: 100%; border-radius: 4px; transition: width 0.14s ease; }
  .meter-seg.t { background: var(--accent-seg-1); }
  .meter-seg.r { background: var(--accent-seg-2); }
  .meter-seg.x { background: var(--accent-seg-3); }

  .row-stack { display: flex; flex-direction: column; gap: 7px; }
  .rule-row {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 9px 10px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .rule-row.disabled { opacity: 0.54; }
  .icon-tray {
    min-width: 36px;
    min-height: 36px;
    max-width: 72px;
    background: var(--group);
    border: 1px solid var(--border);
    border-radius: 9px;
    padding: 3px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 2px;
    flex-shrink: 0;
  }
  .mini-t { width: 42px; height: 19px; border-radius: 4px; }
  .mini-r { width: 24px; height: 24px; border-radius: 5px; }
  .mini-exc { outline: 1.5px solid var(--rose-ring); opacity: 0.72; }
  .row-body { min-width: 0; flex: 1; }
  .row-title-line { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; }
  .row-title { font-size: 13px; font-weight: 500; color: var(--ink); word-break: break-word; }
  .tag-pill {
    font-size: 10px;
    font-weight: 500;
    color: var(--ink-2);
    background: var(--pill-bg);
    border-radius: 999px;
    padding: 1px 6px;
    white-space: nowrap;
  }
  .row-sub {
    font-size: 11px;
    color: var(--muted);
    margin-top: 2px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .row-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }

  .switch {
    position: relative;
    width: 38px;
    height: 21px;
    border-radius: 999px;
    background: #e2e2ea;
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
    border-radius: 7px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
  }
  .icon-btn:active { background: var(--rose-soft); color: var(--rose-ring); }

  .preset-add {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink);
    border-radius: 999px;
    padding: 4px 10px;
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    flex-shrink: 0;
  }
  .preset-add:active { background: var(--violet-soft); border-color: var(--violet-ring); color: var(--violet-ring); }

  .bottom-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    background: var(--surface);
    border-top: 1px solid var(--border);
    padding: 7px 12px 10px;
  }
  .bottom-inner { max-width: 556px; margin: 0 auto; }
  .mini-meter {
    height: 6px;
    border-radius: 999px;
    background: var(--blush-track);
    display: flex;
    overflow: hidden;
    gap: 2px;
    margin-bottom: 7px;
  }
  .mini-meter .meter-seg { border-radius: 999px; }
  .bottom-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .preview-box { min-width: 0; flex: 1; }
  .preview-meta { font-size: 10.5px; color: var(--muted); }
  .preview-text {
    font-size: 12px;
    font-weight: 500;
    color: var(--ink);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bottom-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .btn-clear {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink-2);
    font-family: inherit;
    font-size: 12px;
    font-weight: 500;
    padding: 8px 10px;
    border-radius: 9px;
    cursor: pointer;
  }
  .btn-primary {
    border: none;
    background: var(--accent-grad);
    color: #ffffff;
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 500;
    padding: 8px 14px;
    border-radius: 9px;
    cursor: pointer;
    white-space: nowrap;
  }
  .btn-primary:disabled { background: #e8e8ee; color: var(--muted); cursor: not-allowed; }

  .toast {
    position: fixed;
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--ink);
    color: #ffffff;
    padding: 7px 13px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 500;
    z-index: 99;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.14s ease;
    max-width: 90%;
    text-align: center;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.14);
  }
  .toast.show { opacity: 1; }
  .empty-box {
    text-align: center;
    padding: 20px 12px;
    color: var(--muted);
    background: var(--surface);
    border: 1px dashed var(--border-strong);
    border-radius: 12px;
    font-size: 12.5px;
  }
  .community-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 12px;
    margin-bottom: 10px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .community-text { min-width: 0; flex: 1; }
  .community-title { font-size: 12.5px; font-weight: 500; color: var(--ink); }
  .community-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
  .community-btns { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .soft-pill {
    border: 1px solid var(--border);
    background: var(--group);
    color: var(--ink);
    border-radius: 999px;
    padding: 5px 11px;
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
  }
  .soft-pill:active { background: var(--violet-soft); border-color: var(--violet-ring); color: var(--violet-ring); }
  .soft-pill.support { border-color: #eed6e8; background: #fdf5fb; color: #8b2f76; }
  .hidden { display: none !important; }
</style>
</head>
<body>
  <div id="toast" class="toast"></div>

  <div class="sheet">
    <div class="sticky-top">
      <div class="head">
        <h1 class="serif-title">Hell composer</h1>
        <div class="head-tools">
          <span id="pausedTag" class="meter-pill hidden"></span>
          <div class="lang-seg" role="group" aria-label="Language">
            <button id="langVi" class="on" onclick="setLang('vi')">VI</button>
            <button id="langEn" onclick="setLang('en')">EN</button>
          </div>
          <button class="chip-btn" onclick="runTest()">Test</button>
        </div>
      </div>
      <div class="seg-wrap">
        <button id="tabBuild" class="seg-btn active" onclick="switchTab('build')"></button>
        <button id="tabList" class="seg-btn" onclick="switchTab('list')"></button>
        <button id="tabPresets" class="seg-btn" onclick="switchTab('presets')"></button>
      </div>
    </div>

    <div class="body-pad">
      <div id="errBox" class="empty-box hidden"></div>

      <div id="viewBuild">
        <div class="group">
          <div class="group-head">
            <span id="lblTasks" class="group-label"></span>
            <div class="mini-seg">
              <button id="modeInc" class="inc-on" onclick="setTaskMode('inc')"></button>
              <button id="modeExc" onclick="setTaskMode('exc')"></button>
            </div>
          </div>
          <div id="taskGrid" class="task-grid"></div>
        </div>

        <div class="group">
          <div class="group-head">
            <span id="lblPriority" class="group-label"></span>
          </div>
          <div id="priorityGrid" class="icon-grid"></div>
        </div>

        <div class="group">
          <div class="group-head">
            <span id="lblChests" class="group-label"></span>
          </div>
          <div id="chestGrid" class="icon-grid"></div>
        </div>
      </div>

      <div id="viewList" class="hidden">
        <div class="group">
          <div class="group-head">
            <span id="lblActiveRules" class="group-label"></span>
            <button id="btnReset" class="link-btn" onclick="resetRules()"></button>
          </div>
          <div id="ruleList" class="row-stack">
            <div id="loadingBox" class="empty-box"></div>
          </div>
        </div>

        <div class="meter-card">
          <div class="meter-top">
            <span id="lblStatus" class="group-label"></span>
            <span id="lastPostInfo" class="meter-pill"></span>
          </div>
          <div class="meter-num"><b id="activeRatio">0</b> <span id="totalRatio"></span></div>
          <div class="meter-bar">
            <div id="segActive" class="meter-seg t" style="width:0%"></div>
          </div>
        </div>

        <div class="community-card">
          <div class="community-text">
            <div id="lblCommunityTitle" class="community-title"></div>
            <div id="lblCommunitySub" class="community-sub"></div>
          </div>
          <div class="community-btns">
            <button id="btnShare" class="soft-pill" onclick="shareBot()"></button>
            <button id="btnSupport" class="soft-pill support hidden" onclick="openSupport()"></button>
          </div>
        </div>
      </div>

      <div id="viewPresets" class="hidden">
        <div class="group">
          <div class="group-head">
            <span id="lblPresets" class="group-label"></span>
          </div>
          <div id="presetList" class="row-stack"></div>
        </div>
      </div>
    </div>
  </div>

  <div id="bottomBar" class="bottom-bar">
    <div class="bottom-inner">
      <div class="mini-meter">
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
          <button id="btnClear" class="btn-clear hidden" onclick="clearDraft()"></button>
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
    paused: "Đang tạm dừng",
    tabBuild: "Tạo mới",
    tabList: "Đang cài",
    tabPresets: "Mẫu nhanh",
    tasksHead: "Nhiệm vụ · trống = tất cả",
    inc: "Nhận",
    exc: "Loại trừ",
    priorityHead: "Phần thưởng ưu tiên",
    chestsHead: "Rương quái",
    activeHead: "Bộ lọc đang áp dụng",
    reset: "đặt lại mặc định",
    loading: "Đang tải bộ lọc...",
    statusHead: "Tình trạng bộ lọc",
    lastPost: "Bài gần nhất #",
    notChecked: "Chưa kiểm tra",
    enabledSuffix: " đang bật",
    presetsHead: "Thêm nhanh 1 chạm",
    addBtn: "Thêm",
    clearBtn: "Xóa",
    saveBtn: "Lưu bộ lọc",
    savingBtn: "Đang lưu...",
    selectedCount: (n) => n ? ("Đã chọn " + n + " mục") : "0 mục đã chọn",
    tapHint: "Chạm vào hình để bắt đầu chọn",
    anyEvent: "Mọi sự kiện",
    exclPrefix: " · trừ ",
    emptyRules: "Chưa có bộ lọc nào. Chuyển sang <b>Tạo mới</b> để chọn hình.",
    openFromTg: "Hãy mở giao diện này trực tiếp từ Telegram bot.",
    testingToast: "Đang gửi yêu cầu kiểm tra...",
    errPrefix: "Lỗi: ",
    communityTitle: "Miễn phí 100% cho cộng đồng",
    communitySub: "Chia sẻ cho Bang hội hoặc mời tác giả ly cà phê.",
    shareBtn: "Chia sẻ",
    supportBtn: "Ủng hộ",
    shareText: "Bot báo Hell Event Lords Mobile miễn phí (chọn trực tiếp bằng hình Watcher, Cổ vật, Chaos Dragon, Rương quái):",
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
    reset: "reset to default",
    loading: "Loading filters...",
    statusHead: "Filter summary",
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
    emptyRules: "No filters yet. Switch to <b>Compose</b> to pick icons.",
    openFromTg: "Please open this Mini App directly from your Telegram bot.",
    testingToast: "Triggering live test...",
    errPrefix: "Error: ",
    communityTitle: "100% free & open source",
    communitySub: "Share with your guild or buy the maker a coffee.",
    shareBtn: "Share",
    supportBtn: "Support",
    shareText: "Free Lords Mobile Hell Event alert bot with visual icon picker (Watcher, Artifact, Chaos Dragon, Monster Chests):",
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
let TASK_MODE = "inc";
let DRAFT = { incTasks: new Set(), excTasks: new Set(), incRewards: new Set() };
let CURRENT_TAB = new URLSearchParams(location.search).get("tab") === "list" ? "list" : "build";
let SAVING = false;

const CARD_ELS = new Map();
const BADGE_ELS = new Map();
const LBL_ELS = new Map();

function t(key) { return UI_TEXT[LANG][key]; }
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
  document.getElementById("lblStatus").textContent = t("statusHead");
  document.getElementById("lblPresets").textContent = t("presetsHead");
  document.getElementById("btnClear").textContent = t("clearBtn");
  document.getElementById("lblCommunityTitle").textContent = t("communityTitle");
  document.getElementById("lblCommunitySub").textContent = t("communitySub");
  document.getElementById("btnShare").textContent = t("shareBtn");
  const supBtn = document.getElementById("btnSupport");
  supBtn.textContent = t("supportBtn");
  supBtn.classList.toggle("hidden", !CATALOG.donateUrl);

  const loadingBox = document.getElementById("loadingBox");
  if (loadingBox) loadingBox.textContent = t("loading");

  const countLabel = STATE ? String(STATE.rules.length) : "...";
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
  document.getElementById("viewBuild").classList.toggle("hidden", tab !== "build");
  document.getElementById("viewList").classList.toggle("hidden", tab !== "list");
  document.getElementById("viewPresets").classList.toggle("hidden", tab !== "presets");
  document.getElementById("bottomBar").classList.toggle("hidden", tab !== "build");
  haptic("selection");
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
    listEl.innerHTML = '<div class="empty-box">' + t("emptyRules") + '</div>';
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
      '<div class="icon-tray">' + (iconBits.join("") || '<span class="tag-pill">All</span>') + '</div>' +
      '<div class="row-body">' +
        '<div class="row-title-line">' +
          '<span class="row-title">' + title + '</span>' +
          '<span class="tag-pill">#' + r.id + '</span>' +
        '</div>' +
        '<div class="row-sub">' + r.expr + '</div>' +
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

function openSupport() {
  if (!CATALOG.donateUrl) return;
  if (tg?.openLink) tg.openLink(CATALOG.donateUrl);
  else window.open(CATALOG.donateUrl, "_blank", "noopener");
}

initStaticDom();
applyLanguage();
switchTab(CURRENT_TAB);

api("/api/state")
  .then((data) => {
    STATE = data.state;
    LANG = STATE.lang === "en" ? "en" : "vi";
    applyLanguage();
  })
  .catch((err) => {
    const box = document.getElementById("errBox");
    box.classList.remove("hidden");
    box.innerHTML = "<b>" + err.message + "</b><br/><br/>" + t("openFromTg");
    document.getElementById("viewBuild").classList.add("hidden");
    document.getElementById("viewList").classList.add("hidden");
    document.getElementById("viewPresets").classList.add("hidden");
    document.getElementById("bottomBar").classList.add("hidden");
  });
</script>
</body>
</html>`;
  _CACHED_HTML = { key: cacheKey, html };
  return html;
}
