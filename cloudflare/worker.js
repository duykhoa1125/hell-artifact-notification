/**
 * Cloudflare Worker: Hell Event Scheduler + High-Performance Telegram Mini App + Inline Menu
 *
 * Deployed automatically via GitHub Actions (.github/workflows/deploy-worker.yml) using wrangler.toml.
 *
 * Required Secrets / Variables on Cloudflare Worker:
 *   - GITHUB_TOKEN or GH_TOKEN : GitHub PAT with Actions: Read & Write (for workflow_dispatch)
 *   - GITHUB_REPO              : "duykhoa1125/hell-artifact-notification" (or GITHUB_OWNER + GITHUB_REPO)
 *   - GIST_TOKEN               : GitHub PAT with Gists: Read & Write
 *   - GIST_ID                  : Secret Gist ID containing hell_bot_state.json
 *   - TELEGRAM_BOT_TOKEN       : Telegram Bot Token from @BotFather
 *   - TELEGRAM_CHAT_ID         : Your personal Telegram chat_id (numeric ID)
 *   - WEBHOOK_SECRET           : Random secret string (used for Telegram Webhook & /setup)
 */

import { SPRITE_H, SPRITE_VERSION, SPRITE_W, SPRITE_WEBP_B64 } from "./sprite.js";

const GIST_FILENAME = "hell_bot_state.json";
const MAX_RULES = 30;
const MAX_NOTIFIED_HISTORY = 100;
const WEBAPP_MAX_AGE_SECONDS = 86400; // 24 hours

const BOT_COMMANDS = [
  { command: "menu", description: "🎮 Mở bảng điều khiển & giao diện hình ảnh" },
  { command: "test", description: "🧪 Kiểm tra bài #Hell gần nhất trên kênh gốc" },
  { command: "filters", description: "📋 Xem nhanh danh sách bộ lọc đang cài" },
  { command: "pause", description: "⏸️ Tạm dừng toàn bộ thông báo Hell" },
  { command: "resume", description: "▶️ Bật lại thông báo Hell" },
  { command: "help", description: "❓ Hướng dẫn sử dụng nhanh" },
];

// Order MUST match catalog.json (and cloudflare/sprite.js built by scripts/build_sprite.py)
const TASKS = [
  { idx: 0, code: "research", short: "Nghiên cứu", name: "Nghiên cứu (Research)", aliases: ["nghiencuu", "nc", "res", "b01"] },
  { idx: 1, code: "merging", short: "Ghép Khế Ước", name: "Ghép Khế Ước (Merging Pacts)", aliases: ["pact", "pacts", "ghep", "tinhlinh", "merge", "b02"] },
  { idx: 2, code: "training", short: "Luyện lính", name: "Luyện lính (Training)", aliases: ["train", "linh", "luyenlinh", "luyen", "b03"] },
  { idx: 3, code: "labyrinth", short: "Mê cung", name: "Mê cung (Labyrinth)", aliases: ["lab", "mecung", "b04"] },
  { idx: 4, code: "tycoon", short: "Tycoon", name: "Trùm Vương Quốc (Tycoon)", aliases: ["trum", "tyc", "b05"] },
  { idx: 5, code: "artifact", short: "Cổ vật", name: "Cổ vật (Artifact)", aliases: ["covat", "art", "cv", "b06"] },
  { idx: 6, code: "hunt", short: "Săn quái", name: "Săn quái (Monster Hunt)", aliases: ["monster", "monster_hunt", "sanquai", "quai", "b07"] },
];

const REWARDS = [
  // Priority (indices 0..12)
  { idx: 0, code: "watcher", short: "Watcher", name: "Huy hiệu Watcher", group: "priority", hashtag: "#Watcher", aliases: ["nguoigiamho", "r11"] },
  { idx: 1, code: "chaos_dragon", short: "Chaos Dragon", name: "Huy hiệu Chaos Dragon", group: "priority", hashtag: "#ChaosDragon", aliases: ["chaos", "dragon", "rong", "r23"] },
  { idx: 2, code: "brilliant_orb", short: "Ngọc Rực Rỡ", name: "Ngọc Tài Năng Rực Rỡ", group: "priority", hashtag: "#BrilliantOrb", aliases: ["brilliant", "ngocvang", "borb", "r20"] },
  { idx: 3, code: "chaos_core", short: "Lõi Hỗn Mang", name: "Lõi Hỗn Mang (Chaos Core)", group: "priority", hashtag: "#ChaosCore", aliases: ["core", "loi", "r26"] },
  { idx: 4, code: "bright_orb", short: "Ngọc Sáng", name: "Ngọc Tài Năng Sáng", group: "priority", hashtag: null, aliases: ["bright", "ngocxanh", "r12"] },
  { idx: 5, code: "talent_orb", short: "Ngọc thường", name: "Ngọc Tài Năng thường", group: "priority", hashtag: null, aliases: ["orb", "ngocth", "r01"] },
  { idx: 6, code: "artifact_coin", short: "Xu Cổ Vật", name: "Xu Cổ Vật đỏ", group: "priority", hashtag: null, aliases: ["xucovat", "rcoin", "r14"] },
  { idx: 7, code: "artifact_book", short: "Sách Cổ Vật", name: "Sách Cổ Vật", group: "priority", hashtag: null, aliases: ["sachcovat", "abook", "r24"] },
  { idx: 8, code: "artifact_brush", short: "Chổi Cổ Vật", name: "Chổi Cổ Vật", group: "priority", hashtag: null, aliases: ["choi", "brush", "r25"] },
  { idx: 9, code: "lucky_token", short: "Xu May Mắn", name: "Xu May Mắn (Tycoon)", group: "priority", hashtag: null, aliases: ["token", "xumayman", "r07"] },
  { idx: 10, code: "holy_star", short: "Sao Thánh", name: "Sao Thánh (Mê cung)", group: "priority", hashtag: null, aliases: ["star", "saothanh", "r09"] },
  { idx: 11, code: "exp_elixir", short: "Bình EXP", name: "Bình EXP Tinh Linh", group: "priority", hashtag: null, aliases: ["exp", "elixir", "r06"] },
  { idx: 12, code: "jewel_chest", short: "Rương Ngọc", name: "Rương Ngọc (Jewel)", group: "priority", hashtag: null, aliases: ["jewel", "ruongngoc", "r22"] },
  // Monster chests (indices 13..25)
  { idx: 13, code: "chest_r02", short: "Rương R02", name: "Rương R02 (đầu lâu lửa)", group: "chest", hashtag: null, aliases: ["r02"] },
  { idx: 14, code: "chest_r03", short: "Rương R03", name: "Rương R03 (hộp quà)", group: "chest", hashtag: null, aliases: ["r03"] },
  { idx: 15, code: "gargantua_chest", short: "Gargantua", name: "Rương Gargantua", group: "chest", hashtag: null, aliases: ["gargantua", "chest_r04", "r04"] },
  { idx: 16, code: "gryphon_chest", short: "Gryphon", name: "Rương Gryphon", group: "chest", hashtag: null, aliases: ["gryphon", "chest_r05", "r05"] },
  { idx: 17, code: "chest_r08", short: "Rương R08", name: "Rương R08 (tím sừng cam)", group: "chest", hashtag: null, aliases: ["r08"] },
  { idx: 18, code: "chest_r10", short: "Rương R10", name: "Rương R10 (vỏ hồng)", group: "chest", hashtag: null, aliases: ["r10"] },
  { idx: 19, code: "chest_r13", short: "Rương R13", name: "Rương R13 (hoa lá)", group: "chest", hashtag: null, aliases: ["r13"] },
  { idx: 20, code: "chest_r15", short: "Rương R15", name: "Rương R15 (cầu vàng)", group: "chest", hashtag: null, aliases: ["r15"] },
  { idx: 21, code: "chest_r16", short: "Rương R16", name: "Rương R16 (gai xương)", group: "chest", hashtag: null, aliases: ["r16"] },
  { idx: 22, code: "jade_wyrm_chest", short: "Jade Wyrm", name: "Rương Jade Wyrm", group: "chest", hashtag: null, aliases: ["jade", "wyrm", "chest_r17", "r17"] },
  { idx: 23, code: "frostwing_chest", short: "Frostwing", name: "Rương Frostwing", group: "chest", hashtag: null, aliases: ["frostwing", "frost", "chest_r18", "r18"] },
  { idx: 24, code: "saberfang_chest", short: "Saberfang", name: "Rương Saberfang", group: "chest", hashtag: null, aliases: ["saberfang", "saber", "chest_r19", "r19"] },
  { idx: 25, code: "chest_r21", short: "Rương R21", name: "Rương R21 (xương bạc)", group: "chest", hashtag: null, aliases: ["r21"] },
];

const PRESETS = [
  { id: "p0", label: "Cổ vật", icon: "artifact", expr: "artifact" },
  { id: "p1", label: "Watcher", icon: "watcher", expr: "watcher" },
  { id: "p2", label: "Watcher (-Mê cung/Quái)", icon: "watcher", expr: "watcher -labyrinth -hunt" },
  { id: "p3", label: "Nghiên cứu/Ghép + Watcher", icon: "research", expr: "research|merging + watcher" },
  { id: "p4", label: "Chaos Dragon", icon: "chaos_dragon", expr: "chaos_dragon" },
  { id: "p5", label: "Ngọc Rực Rỡ", icon: "brilliant_orb", expr: "brilliant_orb" },
  { id: "p6", label: "Lõi Hỗn Mang", icon: "chaos_core", expr: "chaos_core" },
  { id: "p7", label: "Tycoon + Tướng", icon: "tycoon", expr: "tycoon + watcher|chaos_dragon" },
];

const ITEM_BY_CODE = new Map([...TASKS, ...REWARDS].map((x) => [x.code, x]));

const ALIAS_MAP = (() => {
  const m = new Map([
    ["*", "*"],
    ["all", "*"],
    ["tatca", "*"],
  ]);
  for (const item of [...TASKS, ...REWARDS]) {
    m.set(item.code.toLowerCase(), item.code);
    for (const a of item.aliases || []) m.set(a.toLowerCase(), item.code);
    if (item.hashtag) {
      m.set(item.hashtag.toLowerCase(), item.code);
      m.set(item.hashtag.replace(/^#/, "").toLowerCase(), item.code);
    }
  }
  return m;
})();

let _SPRITE_BYTES = null;
function getSpriteBytes() {
  if (!_SPRITE_BYTES) {
    const bin = atob(SPRITE_WEBP_B64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    _SPRITE_BYTES = out;
  }
  return _SPRITE_BYTES;
}

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function resolveToken(raw) {
  const key = (raw || "").trim().toLowerCase();
  if (!key) return null;
  return ALIAS_MAP.get(key) || ALIAS_MAP.get(key.replace(/^#/, "")) || null;
}

function shortName(code) {
  if (code === "*") return "Mọi sự kiện";
  return ITEM_BY_CODE.get(code)?.short || code;
}

function describeRuleHuman(rule) {
  const parts = [];
  for (const group of rule.include || []) {
    if (group.includes("*")) parts.push("Mọi sự kiện");
    else parts.push(group.map(shortName).join(" hoặc "));
  }
  let text = parts.join(" + ");
  if (rule.exclude && rule.exclude.length) {
    text += ` (trừ ${rule.exclude.map(shortName).join(", ")})`;
  }
  return text || rule.expr;
}

// ---------------------------------------------------------------------------
// State & Rule Engine
// ---------------------------------------------------------------------------

function defaultState() {
  return {
    version: 2,
    commands_version: 2,
    paused: false,
    last_update_id: 0,
    notified_ids: [],
    last_checked: { post_id: 0, rules_hash: "" },
    rules: [
      { id: 1, expr: "artifact", include: [["artifact"]], exclude: [], enabled: true },
    ],
  };
}

function normalizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  const state = {
    version: 2,
    commands_version: Number(raw.commands_version || 2),
    paused: Boolean(raw.paused),
    last_update_id: Number(raw.last_update_id || 0),
    notified_ids: Array.isArray(raw.notified_ids)
      ? raw.notified_ids.map(Number).filter(Number.isFinite).slice(-MAX_NOTIFIED_HISTORY)
      : [],
    last_checked: raw.last_checked && typeof raw.last_checked === "object"
      ? raw.last_checked
      : { post_id: 0, rules_hash: "" },
    rules: [],
  };
  if (Array.isArray(raw.rules)) {
    let nextId = 1;
    for (const r of raw.rules.slice(0, MAX_RULES)) {
      if (!r || !Array.isArray(r.include) || !r.include.length || !r.expr) continue;
      const rid = Number(r.id || nextId);
      nextId = Math.max(nextId, rid + 1);
      state.rules.push({
        id: rid,
        expr: String(r.expr).trim(),
        include: r.include,
        exclude: Array.isArray(r.exclude) ? r.exclude : [],
        enabled: r.enabled !== false,
      });
    }
  } else {
    state.rules = base.rules;
  }
  return state;
}

function parseRuleExpr(expr) {
  const cleaned = (expr || "").trim();
  if (!cleaned) throw new Error("Biểu thức bộ lọc đang trống.");
  const normalized = cleaned
    .replace(/\s*\+\s*/g, " ")
    .replace(/\s*([|/])\s*/g, "|");
  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (!tokens.length) throw new Error("Biểu thức bộ lọc đang trống.");

  const include = [];
  const exclude = [];
  const invalid = [];

  for (const tok of tokens) {
    if (tok.startsWith("-")) {
      const negRaw = tok.slice(1);
      if (!negRaw) {
        invalid.push(tok);
        continue;
      }
      for (const part of negRaw.split("|")) {
        const code = resolveToken(part);
        if (!code || code === "*") invalid.push(`-${part}`);
        else if (!exclude.includes(code)) exclude.push(code);
      }
    } else {
      const group = [];
      for (const part of tok.split("|")) {
        const code = resolveToken(part);
        if (!code) invalid.push(part);
        else if (!group.includes(code)) group.push(code);
      }
      if (group.length) {
        const finalGroup = group.includes("*") ? ["*"] : group;
        const key = JSON.stringify(finalGroup);
        if (!include.some((g) => JSON.stringify(g) === key)) include.push(finalGroup);
      }
    }
  }

  if (invalid.length) throw new Error(`Mã không hợp lệ: ${invalid.join(", ")}.`);
  if (!include.length && exclude.length) include.push(["*"]);
  if (!include.length) throw new Error("Cần ít nhất 1 điều kiện lọc.");

  let canonical = include.map((g) => g.join("|")).join(" + ");
  if (exclude.length) canonical += " " + exclude.map((c) => `-${c}`).join(" ");
  return { expr: canonical, include, exclude };
}

function addRuleToState(state, parsed) {
  if (state.rules.length >= MAX_RULES) {
    return { added: false, mutated: false, toast: `⚠️ Đã đạt tối đa ${MAX_RULES} bộ lọc.` };
  }
  const existing = state.rules.find((r) => r.expr === parsed.expr);
  if (existing) {
    if (!existing.enabled) {
      existing.enabled = true;
      return { added: true, mutated: true, toast: `✅ Đã bật lại bộ lọc #${existing.id}` };
    }
    return { added: false, mutated: false, toast: `ℹ️ Bộ lọc #${existing.id} đã có sẵn rồi` };
  }
  const nextId = state.rules.reduce((m, r) => Math.max(m, r.id), 0) + 1;
  state.rules.push({ id: nextId, ...parsed, enabled: true });
  return { added: true, mutated: true, toast: `✅ Đã thêm bộ lọc #${nextId}` };
}

// ---------------------------------------------------------------------------
// Security: Telegram Mini App initData HMAC-SHA256 Verification
// ---------------------------------------------------------------------------

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacSha256(keyBytes, message) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
  return new Uint8Array(sig);
}

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyWebAppInitData(initData, env) {
  if (!initData || typeof initData !== "string") return { ok: false, reason: "Thiếu xác thực Telegram" };
  const params = new URLSearchParams(initData);
  const hash = params.get("hash") || "";
  if (!/^[0-9a-f]{64}$/i.test(hash)) return { ok: false, reason: "Chữ ký không hợp lệ" };

  const pairs = [];
  for (const [k, v] of params.entries()) {
    if (k !== "hash") pairs.push([k, v]);
  }
  pairs.sort((a, b) => a[0].localeCompare(b[0]));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join("\n");

  const secretKey = await hmacSha256(new TextEncoder().encode("WebAppData"), env.TELEGRAM_BOT_TOKEN);
  const computed = toHex(await hmacSha256(secretKey, dataCheckString));
  if (!timingSafeEqual(computed, hash.toLowerCase())) {
    return { ok: false, reason: "Xác thực chữ ký thất bại" };
  }

  const authDate = Number(params.get("auth_date") || 0);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!authDate || Math.abs(nowSec - authDate) > WEBAPP_MAX_AGE_SECONDS) {
    return { ok: false, reason: "Phiên đã hết hạn, hãy mở lại từ Telegram" };
  }

  let user;
  try {
    user = JSON.parse(params.get("user") || "{}");
  } catch {
    return { ok: false, reason: "Không đọc được thông tin user" };
  }
  if (String(user.id || "") !== String(env.TELEGRAM_CHAT_ID)) {
    return { ok: false, reason: "Không có quyền truy cập" };
  }
  return { ok: true, user };
}

// ---------------------------------------------------------------------------
// Chat Inline Keyboard Views
// ---------------------------------------------------------------------------

function renderHomeView(state, origin) {
  const enabledCnt = state.rules.filter((r) => r.enabled).length;
  const statusBadge = state.paused ? "⏸️ <b>Đang tạm dừng</b>" : "🟢 <b>Đang hoạt động</b>";
  const lastPost = state.last_checked?.post_id ? `#${state.last_checked.post_id}` : "chưa có";

  const lines = [
    "🎮 <b>BẢNG ĐIỀU KHIỂN HELL EVENT</b>",
    "━━━━━━━━━━━━━━━━━━━━",
    `📡 Trạng thái: ${statusBadge}`,
    `🎯 Bộ lọc đang bật: <b>${enabledCnt}/${state.rules.length}</b>`,
    `🔎 Bài #Hell gần nhất: <code>${lastPost}</code>`,
    "",
    "📋 <b>Danh sách bộ lọc hiện tại:</b>",
  ];

  if (!state.rules.length) {
    lines.push("<i>(Chưa có bộ lọc nào)</i>");
  } else {
    for (const r of state.rules) {
      const icon = r.enabled ? "✅" : "⬜";
      lines.push(`${icon} <b>#${r.id}.</b> ${escHtml(describeRuleHuman(r))}`);
    }
  }

  const pauseBtn = state.paused
    ? { text: "▶️ Bật lại bot", callback_data: "m:pause" }
    : { text: "⏸️ Tạm dừng bot", callback_data: "m:pause" };

  const keyboard = [];
  if (origin) {
    keyboard.push([
      { text: "🎨 Chọn bộ lọc bằng HÌNH ẢNH", web_app: { url: `${origin}/app?tab=build` } },
    ]);
    keyboard.push([
      { text: "📋 Quản lý bộ lọc (Hình ảnh)", web_app: { url: `${origin}/app?tab=list` } },
    ]);
  }
  keyboard.push([
    { text: "🧪 Test #Hell gần nhất", callback_data: "m:test" },
    pauseBtn,
  ]);
  keyboard.push([
    { text: "🔄 Làm mới", callback_data: "m:home" },
    { text: "❓ Hướng dẫn", callback_data: "m:help" },
  ]);

  return { text: lines.join("\n"), reply_markup: { inline_keyboard: keyboard } };
}

function renderHelpView(origin) {
  const text = [
    "❓ <b>HƯỚNG DẪN SỬ DỤNG NHANH</b>",
    "━━━━━━━━━━━━━━━━━━━━",
    "1️⃣ Bấm nút <b>🎨 Bộ lọc</b> (góc dưới bên trái) hoặc <b>🎨 Chọn bộ lọc bằng HÌNH ẢNH</b> để mở giao diện icon game.",
    "2️⃣ Chạm thẳng vào hình <b>Nhiệm vụ</b>, <b>Phần thưởng</b> hoặc <b>Rương quái</b> muốn săn → bấm <b>💾 Lưu bộ lọc</b>.",
    "3️⃣ Bot tự động kiểm tra kênh <code>t.me/LMEvents</code> mỗi 15 phút. Khớp bất kỳ bộ lọc nào đang bật (✅) → gửi nguyên ảnh sự kiện ngay!",
    "",
    "💡 <b>Quy tắc khớp trong 1 bộ lọc:</b>",
    "• Chọn nhiều hình trong <b>cùng nhóm</b> = <b>HOẶC</b>.",
    "• Chọn ở <b>cả Nhiệm vụ và Phần thưởng</b> = <b>VÀ</b>.",
    "• Chuyển sang chế độ <b>🚫 Loại trừ</b> ở mục Nhiệm vụ để bỏ qua nhiệm vụ không thích.",
  ].join("\n");

  const kb = [];
  if (origin) {
    kb.push([{ text: "🎨 Mở giao diện hình ảnh", web_app: { url: `${origin}/app?tab=build` } }]);
  }
  kb.push([{ text: "⬅️ Quay lại bảng điều khiển", callback_data: "m:home" }]);

  return { text, reply_markup: { inline_keyboard: kb } };
}

// ---------------------------------------------------------------------------
// High-Performance Visual Telegram Mini App (60 FPS, Single Edge Sprite, Zero DOM Rebuild)
// ---------------------------------------------------------------------------

let _MINI_APP_HTML = null;

function renderMiniAppHtml() {
  if (_MINI_APP_HTML) return _MINI_APP_HTML;

  const spriteUrl = `/sprite.webp?v=${SPRITE_VERSION}`;
  const bootCatalog = {
    tasks: TASKS.map((t) => ({ idx: t.idx, code: t.code, short: t.short })),
    rewards: REWARDS.map((r) => ({ idx: r.idx, code: r.code, short: r.short, group: r.group })),
    presets: PRESETS,
  };

  // Precompute CSS percentage sprite coordinates (works cleanly at any rendered size)
  // Tasks: 80x36 at x = idx * 82, y = 0 inside 572x201
  // Rewards: 53x53 at x = (idx % 10) * 55, y = 38 + floor(idx / 10) * 55 inside 572x201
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

  _MINI_APP_HTML = `<!DOCTYPE html>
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
    --muted: #9898a3;
    --pill-bg: #f3f3f6;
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
    background: var(--outer);
    color: var(--ink);
    font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 14px;
    line-height: 1.4;
    -webkit-font-smoothing: antialiased;
  }
  body { padding: 10px 10px 110px; }

  .sheet {
    max-width: 560px;
    margin: 0 auto;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 20px;
    padding: 20px 16px 18px;
    box-shadow: 0 2px 14px rgba(18, 18, 28, 0.03);
  }

  /* Editorial Header */
  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }
  .serif-title {
    margin: 0;
    font-family: "Instrument Serif", Georgia, "Times New Roman", serif;
    font-size: 32px;
    font-weight: 400;
    line-height: 1.05;
    letter-spacing: -0.01em;
    color: var(--ink);
  }
  .subtitle {
    margin: 5px 0 0;
    font-size: 13px;
    color: var(--ink-2);
    font-weight: 400;
  }
  .head-tools {
    display: flex;
    align-items: center;
    gap: 6px;
    padding-top: 4px;
    flex-shrink: 0;
  }
  .chip-btn {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink-2);
    border-radius: 999px;
    padding: 5px 10px;
    font-size: 12px;
    font-weight: 500;
    font-family: inherit;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .chip-btn:active { background: var(--pill-bg); }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #6d44d8;
    display: inline-block;
  }
  .dot.paused { background: #c4c4ce; }

  /* Segmented Navigation (Apply context to style) */
  .seg-wrap {
    background: var(--group);
    border: 1px solid var(--border);
    border-radius: 13px;
    padding: 4px;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
    margin-bottom: 14px;
  }
  .seg-btn {
    border: 1px solid transparent;
    background: transparent;
    color: var(--ink-2);
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 500;
    padding: 8px 6px;
    border-radius: 9px;
    cursor: pointer;
    transition: background 0.12s ease, color 0.12s ease;
  }
  .seg-btn.active {
    background: var(--surface);
    color: var(--ink);
    border-color: var(--border);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  }

  /* Group Containers */
  .group {
    background: var(--group);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 12px;
    margin-bottom: 12px;
  }
  .group-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
    padding: 0 2px;
  }
  .group-label {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--ink-2);
  }
  .link-btn {
    border: none;
    background: transparent;
    color: var(--muted);
    font-family: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    padding: 2px 4px;
  }
  .link-btn:active { color: var(--ink); }

  /* Inline Mode Switch (Include / Exclude) */
  .mini-seg {
    display: inline-flex;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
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
    padding: 3px 9px;
    border-radius: 6px;
    cursor: pointer;
  }
  .mini-seg button.inc-on { background: var(--violet-soft); color: var(--violet-ring); }
  .mini-seg button.exc-on { background: var(--rose-soft); color: var(--rose-ring); }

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

  /* Task Banner Grid */
  .task-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }
  .task-card {
    position: relative;
    background: var(--surface);
    border: 1.5px solid var(--border);
    border-radius: 12px;
    padding: 7px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    user-select: none;
    contain: layout style paint;
  }
  .task-card .art {
    width: 100%;
    max-width: 152px;
    aspect-ratio: 80 / 36;
    border-radius: 7px;
    border: 1px solid rgba(20, 20, 28, 0.08);
  }
  .task-card .lbl {
    font-size: 12px;
    font-weight: 500;
    color: var(--ink);
    text-align: center;
  }

  /* Reward & Chest Icon Grid */
  .icon-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 7px;
  }
  @media (min-width: 480px) {
    .icon-grid { grid-template-columns: repeat(5, 1fr); }
  }
  .icon-card {
    position: relative;
    background: var(--surface);
    border: 1.5px solid var(--border);
    border-radius: 12px;
    padding: 7px 4px 6px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    user-select: none;
    contain: layout style paint;
  }
  .icon-card .art {
    width: 48px;
    height: 48px;
    border-radius: 8px;
    border: 1px solid rgba(20, 20, 28, 0.08);
  }
  .icon-card .lbl {
    font-size: 10.5px;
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

  /* Selected States */
  .sel-inc { border-color: var(--violet-ring) !important; background: var(--violet-soft) !important; }
  .sel-inc .lbl { color: var(--ink); }
  .sel-exc { border-color: var(--rose-ring) !important; background: var(--rose-soft) !important; }
  .sel-exc .lbl { color: #9f1239; }
  .badge {
    position: absolute;
    top: 5px;
    right: 5px;
    width: 18px;
    height: 18px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 600;
    display: none;
    align-items: center;
    justify-content: center;
  }
  .sel-inc .badge { display: flex; background: var(--accent-grad); color: #fff; }
  .sel-exc .badge { display: flex; background: var(--rose-ring); color: #fff; }

  /* Selection Meter Card (Memory selection style) */
  .meter-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 14px;
    margin-bottom: 12px;
  }
  .meter-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }
  .meter-pill {
    font-size: 11px;
    font-weight: 500;
    color: var(--ink-2);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 3px 9px;
  }
  .meter-num {
    font-family: "Instrument Serif", Georgia, serif;
    font-size: 32px;
    line-height: 1.05;
    color: var(--ink);
    font-variant-numeric: tabular-nums;
    margin-bottom: 10px;
  }
  .meter-num span { color: var(--muted); font-size: 22px; }
  .meter-bar {
    height: 22px;
    border-radius: 8px;
    background: var(--blush-track);
    display: flex;
    overflow: hidden;
    gap: 2px;
    padding: 2px;
    margin-bottom: 10px;
  }
  .meter-seg {
    height: 100%;
    border-radius: 6px;
    transition: width 0.16s ease;
  }
  .meter-seg.t { background: var(--accent-seg-1); }
  .meter-seg.r { background: var(--accent-seg-2); }
  .meter-seg.x { background: var(--accent-seg-3); }
  .meter-legend {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .legend-pill {
    font-size: 11px;
    color: var(--ink-2);
    background: var(--pill-bg);
    border-radius: 999px;
    padding: 3px 9px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .ldot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; }
  .ldot.t { background: #36229c; }
  .ldot.r { background: #c567d4; }
  .ldot.x { background: #e1487a; }
  .ldot.e { background: #e5b7d5; }

  /* Rule Rows (Recommended for this task style) */
  .row-stack { display: flex; flex-direction: column; gap: 8px; }
  .rule-row {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 13px;
    padding: 11px 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .rule-row.disabled { opacity: 0.56; }
  .icon-tray {
    min-width: 40px;
    min-height: 40px;
    max-width: 96px;
    background: var(--group);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 4px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 3px;
    flex-shrink: 0;
  }
  .mini-t { width: 46px; height: 21px; border-radius: 4px; }
  .mini-r { width: 26px; height: 26px; border-radius: 5px; }
  .mini-exc { outline: 1.5px solid var(--rose-ring); opacity: 0.72; }
  .row-body { min-width: 0; flex: 1; }
  .row-title-line {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }
  .row-title {
    font-size: 13.5px;
    font-weight: 500;
    color: var(--ink);
  }
  .tag-pill {
    font-size: 10.5px;
    font-weight: 500;
    color: var(--ink-2);
    background: var(--pill-bg);
    border-radius: 999px;
    padding: 2px 7px;
  }
  .row-sub {
    font-size: 11.5px;
    color: var(--muted);
    margin-top: 2px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .row-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

  /* Signature Indigo-Violet-Pink Gradient Switch */
  .switch {
    position: relative;
    width: 40px;
    height: 22px;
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
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
    transition: transform 0.14s ease;
  }
  .switch.on::after { transform: translateX(18px); }

  .icon-btn {
    border: 1px solid transparent;
    background: transparent;
    color: var(--muted);
    width: 28px;
    height: 28px;
    border-radius: 8px;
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
    padding: 5px 11px;
    font-family: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    flex-shrink: 0;
  }
  .preset-add:active { background: var(--violet-soft); border-color: var(--violet-ring); color: var(--violet-ring); }

  /* Sticky Clean Bottom Composer Bar */
  .bottom-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    background: var(--surface);
    border-top: 1px solid var(--border);
    padding: 10px 14px 14px;
  }
  .bottom-inner {
    max-width: 540px;
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .preview-box { min-width: 0; flex: 1; }
  .preview-kicker { font-size: 11px; color: var(--muted); }
  .preview-text {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--ink);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .btn-primary {
    border: none;
    background: var(--accent-grad);
    color: #ffffff;
    font-family: inherit;
    font-size: 13px;
    font-weight: 500;
    padding: 10px 18px;
    border-radius: 11px;
    cursor: pointer;
    flex-shrink: 0;
  }
  .btn-primary:disabled { background: #e8e8ee; color: var(--muted); cursor: not-allowed; }

  .toast {
    position: fixed;
    top: 14px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--ink);
    color: #ffffff;
    padding: 8px 14px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 500;
    z-index: 99;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.14s ease;
    max-width: 90%;
    text-align: center;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.14);
  }
  .toast.show { opacity: 1; }
  .empty-box {
    text-align: center;
    padding: 24px 12px;
    color: var(--muted);
    background: var(--surface);
    border: 1px dashed var(--border-strong);
    border-radius: 12px;
    font-size: 13px;
  }
  .hidden { display: none !important; }
</style>
</head>
<body>
  <div id="toast" class="toast"></div>

  <div class="sheet">
    <div class="head">
      <div>
        <h1 class="serif-title">Hell composer</h1>
        <p class="subtitle">Chọn nhiệm vụ và vật phẩm muốn nhận thông báo.</p>
      </div>
      <div class="head-tools">
        <button id="btnPause" class="chip-btn" onclick="togglePause()">
          <span id="statusDot" class="dot"></span>
          <span id="statusText">Đang chạy</span>
        </button>
        <button class="chip-btn" onclick="runTest()">Test</button>
      </div>
    </div>

    <div class="seg-wrap">
      <button id="tabBuild" class="seg-btn active" onclick="switchTab('build')">Tạo bộ lọc</button>
      <button id="tabList" class="seg-btn" onclick="switchTab('list')">Đang cài (<span id="ruleCount">...</span>)</button>
      <button id="tabPresets" class="seg-btn" onclick="switchTab('presets')">Mẫu nhanh</button>
    </div>

    <div id="errBox" class="empty-box hidden"></div>

    <!-- TAB 1: VISUAL COMPOSER -->
    <div id="viewBuild">
      <div class="meter-card">
        <div class="meter-top">
          <span class="group-label">Lựa chọn hiện tại</span>
          <span id="meterPill" class="meter-pill">0 / 33 mục</span>
        </div>
        <div class="meter-num"><b id="meterCount">0</b> <span>/ 33 mục</span></div>
        <div class="meter-bar">
          <div id="segT" class="meter-seg t" style="width:0%"></div>
          <div id="segR" class="meter-seg r" style="width:0%"></div>
          <div id="segX" class="meter-seg x" style="width:0%"></div>
        </div>
        <div class="meter-legend">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <span class="legend-pill"><span class="ldot t"></span>Nhiệm vụ</span>
            <span class="legend-pill"><span class="ldot r"></span>Thưởng</span>
            <span class="legend-pill"><span class="ldot x"></span>Loại trừ</span>
          </div>
          <button class="link-btn" onclick="clearDraft()">Xóa chọn</button>
        </div>
      </div>

      <div class="group">
        <div class="group-head">
          <span class="group-label">Nhiệm vụ (để trống = tất cả)</span>
          <div class="mini-seg">
            <button id="modeInc" class="inc-on" onclick="setTaskMode('inc')">Nhận</button>
            <button id="modeExc" onclick="setTaskMode('exc')">Loại trừ</button>
          </div>
        </div>
        <div id="taskGrid" class="task-grid"></div>
      </div>

      <div class="group">
        <div class="group-head">
          <span class="group-label">Phần thưởng ưu tiên (13)</span>
        </div>
        <div id="priorityGrid" class="icon-grid"></div>
      </div>

      <div class="group">
        <div class="group-head">
          <span class="group-label">Rương quái (13)</span>
        </div>
        <div id="chestGrid" class="icon-grid"></div>
      </div>
    </div>

    <!-- TAB 2: ACTIVE RULES -->
    <div id="viewList" class="hidden">
      <div class="group">
        <div class="group-head">
          <span class="group-label">Bộ lọc đang áp dụng</span>
          <button class="link-btn" onclick="resetRules()">đặt lại mặc định</button>
        </div>
        <div id="ruleList" class="row-stack">
          <div class="empty-box">Đang tải bộ lọc...</div>
        </div>
      </div>

      <div class="meter-card">
        <div class="meter-top">
          <span class="group-label">Tình trạng bộ lọc</span>
          <span id="lastPostInfo" class="meter-pill">Bài gần nhất: —</span>
        </div>
        <div class="meter-num"><b id="activeRatio">0</b> <span id="totalRatio">/ 0 bộ lọc bật</span></div>
        <div class="meter-bar">
          <div id="segActive" class="meter-seg t" style="width:0%"></div>
        </div>
        <div class="meter-legend">
          <span class="legend-pill"><span class="ldot t"></span>Đang bật</span>
          <span class="legend-pill"><span class="ldot e"></span>Đang tắt</span>
        </div>
      </div>
    </div>

    <!-- TAB 3: PRESETS -->
    <div id="viewPresets" class="hidden">
      <div class="group">
        <div class="group-head">
          <span class="group-label">Mẫu gợi ý thêm nhanh 1 chạm</span>
        </div>
        <div id="presetList" class="row-stack"></div>
      </div>
    </div>
  </div>

  <!-- STICKY COMPOSER SAVE BAR -->
  <div id="bottomBar" class="bottom-bar">
    <div class="bottom-inner">
      <div class="preview-box">
        <div class="preview-kicker">Quy tắc sẽ lưu</div>
        <div id="previewLine" class="preview-text">Chạm vào hình để bắt đầu chọn</div>
      </div>
      <button id="btnSave" class="btn-primary" disabled onclick="saveDraft()">Lưu bộ lọc</button>
    </div>
  </div>

<script>
const CATALOG = ${JSON.stringify(bootCatalog)};
CATALOG.byCode = {};
CATALOG.tasks.forEach((t) => { t.kind = "t"; CATALOG.byCode[t.code] = t; });
CATALOG.rewards.forEach((r) => { r.kind = "r"; CATALOG.byCode[r.code] = r; });

const TRASH_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>';

const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  try {
    tg.setHeaderColor("#f5f5f7");
    tg.setBackgroundColor("#f5f5f7");
  } catch {}
}

let STATE = null;
let TASK_MODE = "inc";
let DRAFT = { incTasks: new Set(), excTasks: new Set(), incRewards: new Set() };
let CURRENT_TAB = new URLSearchParams(location.search).get("tab") === "list" ? "list" : "build";
let SAVING = false;

const CARD_ELS = new Map();
const BADGE_ELS = new Map();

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
  document.getElementById("taskGrid").innerHTML = CATALOG.tasks.map((t) =>
    '<div class="task-card" data-code="' + t.code + '" onclick="toggleTask(\\'' + t.code + '\\')">' +
      '<div class="badge">✓</div>' +
      '<div class="art sp-t sp-t-' + t.idx + '"></div>' +
      '<div class="lbl">' + t.short + '</div>' +
    '</div>'
  ).join("");

  const mkIcon = (r) =>
    '<div class="icon-card" data-code="' + r.code + '" onclick="toggleReward(\\'' + r.code + '\\')">' +
      '<div class="badge">✓</div>' +
      '<div class="art sp-r sp-r-' + r.idx + '"></div>' +
      '<div class="lbl">' + r.short + '</div>' +
    '</div>';

  document.getElementById("priorityGrid").innerHTML =
    CATALOG.rewards.filter((r) => r.group === "priority").map(mkIcon).join("");
  document.getElementById("chestGrid").innerHTML =
    CATALOG.rewards.filter((r) => r.group === "chest").map(mkIcon).join("");

  document.querySelectorAll("[data-code]").forEach((el) => {
    const code = el.getAttribute("data-code");
    CARD_ELS.set(code, el);
    BADGE_ELS.set(code, el.querySelector(".badge"));
  });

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
        '<div class="row-title">' + p.label + '</div>' +
        '<div class="row-sub">' + p.expr + '</div>' +
      '</div>' +
      '<button class="preset-add" onclick="addPreset(\\'' + p.id + '\\')">Thêm</button>' +
    '</div>';
  }).join("");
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
  const incT = CATALOG.tasks.filter((t) => DRAFT.incTasks.has(t.code)).map((t) => t.code);
  const excT = CATALOG.tasks.filter((t) => DRAFT.excTasks.has(t.code)).map((t) => t.code);
  const incR = CATALOG.rewards.filter((r) => DRAFT.incRewards.has(r.code)).map((r) => r.code);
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

  document.getElementById("meterCount").textContent = String(total);
  document.getElementById("meterPill").textContent = total + " / 33 mục";
  // Give visible proportional segments scaled cleanly against 12 items max visual fill
  const denom = Math.max(total, 8);
  document.getElementById("segT").style.width = (nT ? Math.max(8, (nT / denom) * 100) : 0) + "%";
  document.getElementById("segR").style.width = (nR ? Math.max(8, (nR / denom) * 100) : 0) + "%";
  document.getElementById("segX").style.width = (nX ? Math.max(8, (nX / denom) * 100) : 0) + "%";

  const built = buildDraftExpr();
  const prevEl = document.getElementById("previewLine");
  const btnSave = document.getElementById("btnSave");
  if (!built) {
    prevEl.textContent = "Chạm vào hình để bắt đầu chọn";
    btnSave.disabled = true;
    btnSave.textContent = "Lưu bộ lọc";
  } else {
    const segs = [];
    if (built.incT.length) segs.push(built.incT.map((c) => CATALOG.byCode[c].short).join(" / "));
    if (built.incR.length) segs.push(built.incR.map((c) => CATALOG.byCode[c].short).join(" / "));
    let txt = segs.length ? segs.join(" + ") : "Mọi sự kiện";
    if (built.excT.length) txt += " · trừ " + built.excT.map((c) => CATALOG.byCode[c].short).join(", ");
    prevEl.textContent = txt;
    btnSave.disabled = SAVING;
    btnSave.textContent = SAVING ? "Đang lưu..." : "Lưu bộ lọc";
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
  document.getElementById("ruleCount").textContent = String(totalCnt);
  document.getElementById("activeRatio").textContent = String(enabledCnt);
  document.getElementById("totalRatio").textContent = "/ " + totalCnt + " bộ lọc bật";
  document.getElementById("segActive").style.width = (totalCnt ? (enabledCnt / totalCnt) * 100 : 0) + "%";

  document.getElementById("statusDot").className = "dot" + (STATE.paused ? " paused" : "");
  document.getElementById("statusText").textContent = STATE.paused ? "Tạm dừng" : "Đang chạy";

  const lastId = STATE.last_checked?.post_id;
  document.getElementById("lastPostInfo").textContent = lastId ? ("Bài gần nhất #" + lastId) : "Chưa kiểm tra";

  const listEl = document.getElementById("ruleList");
  if (!totalCnt) {
    listEl.innerHTML = '<div class="empty-box">Chưa có bộ lọc nào. Chuyển sang <b>Tạo bộ lọc</b> để chọn hình.</div>';
    return;
  }

  listEl.innerHTML = STATE.rules.map((r) => {
    const iconBits = [];
    let itemCount = 0;
    (r.include || []).forEach((grp) => {
      grp.forEach((code) => {
        const it = CATALOG.byCode[code];
        if (!it) return;
        itemCount++;
        if (iconBits.length < 4) {
          iconBits.push(it.kind === "t"
            ? '<span class="mini-t sp-t sp-t-' + it.idx + '"></span>'
            : '<span class="mini-r sp-r sp-r-' + it.idx + '"></span>');
        }
      });
    });
    if (r.exclude && r.exclude.length) {
      r.exclude.forEach((code) => {
        const it = CATALOG.byCode[code];
        if (!it) return;
        itemCount++;
        if (iconBits.length < 4) {
          iconBits.push(it.kind === "t"
            ? '<span class="mini-t mini-exc sp-t sp-t-' + it.idx + '"></span>'
            : '<span class="mini-r mini-exc sp-r sp-r-' + it.idx + '"></span>');
        }
      });
    }

    const humanParts = (r.include || []).map((g) => g.includes("*") ? "Mọi sự kiện" : g.map((c) => CATALOG.byCode[c]?.short || c).join(" / "));
    let title = humanParts.join(" + ");
    if (r.exclude && r.exclude.length) {
      title += " · trừ " + r.exclude.map((c) => CATALOG.byCode[c]?.short || c).join(", ");
    }

    return '<div class="rule-row' + (r.enabled ? '' : ' disabled') + '">' +
      '<div class="icon-tray">' + (iconBits.join("") || '<span class="tag-pill">All</span>') + '</div>' +
      '<div class="row-body">' +
        '<div class="row-title-line">' +
          '<span class="row-title">' + title + '</span>' +
          '<span class="tag-pill">#' + r.id + ' · ' + itemCount + ' mục</span>' +
        '</div>' +
        '<div class="row-sub">' + r.expr + '</div>' +
      '</div>' +
      '<div class="row-right">' +
        '<button class="icon-btn" onclick="deleteRule(' + r.id + ')" aria-label="Xóa">' + TRASH_SVG + '</button>' +
        '<button class="switch' + (r.enabled ? ' on' : '') + '" onclick="toggleRule(' + r.id + ')" aria-label="Bật tắt"></button>' +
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
        renderHeaderAndList();
      }
      showToast("Lỗi: " + err.message);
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
    showToast("Lỗi: " + err.message);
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
function togglePause() {
  enqueueOptimistic(() => { STATE.paused = !STATE.paused; }, { type: "toggle_pause" });
}
function runTest() {
  showToast("Đang gửi yêu cầu kiểm tra...");
  enqueueOptimistic(null, { type: "test_live" });
}

initStaticDom();
switchTab(CURRENT_TAB);
updatePreviewAndMeter();

api("/api/state")
  .then((data) => {
    STATE = data.state;
    renderHeaderAndList();
  })
  .catch((err) => {
    const box = document.getElementById("errBox");
    box.classList.remove("hidden");
    box.innerHTML = "<b>" + err.message + "</b><br/><br/>Hãy mở giao diện này trực tiếp từ Telegram bot.";
    document.getElementById("viewBuild").classList.add("hidden");
    document.getElementById("viewList").classList.add("hidden");
    document.getElementById("viewPresets").classList.add("hidden");
    document.getElementById("bottomBar").classList.add("hidden");
  });
</script>
</body>
</html>`;
  return _MINI_APP_HTML;
}

// ---------------------------------------------------------------------------
// External API Helpers (GitHub Gist, GitHub Actions, Telegram Bot API)
// ---------------------------------------------------------------------------

async function gistLoad(env) {
  const resp = await fetch(`https://api.github.com/gists/${env.GIST_ID}`, {
    headers: {
      Authorization: `Bearer ${env.GIST_TOKEN}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "hell-event-worker/3.1",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!resp.ok) throw new Error(`Gist read failed: HTTP ${resp.status}`);
  const data = await resp.json();
  const content = data?.files?.[GIST_FILENAME]?.content;
  if (!content || !content.trim()) return defaultState();
  try {
    return normalizeState(JSON.parse(content));
  } catch {
    return defaultState();
  }
}

async function gistSave(env, state) {
  const resp = await fetch(`https://api.github.com/gists/${env.GIST_ID}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${env.GIST_TOKEN}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "hell-event-worker/3.1",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({
      files: { [GIST_FILENAME]: { content: JSON.stringify(state, null, 2) + "\n" } },
    }),
  });
  if (!resp.ok) throw new Error(`Gist write failed: HTTP ${resp.status}`);
}

async function tgCall(env, method, body) {
  const resp = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.ok) {
    if (data?.description && data.description.includes("message is not modified")) {
      return data;
    }
    throw new Error(`Telegram ${method} failed (HTTP ${resp.status})`);
  }
  return data;
}

async function tgSendView(env, view) {
  return tgCall(env, "sendMessage", {
    chat_id: env.TELEGRAM_CHAT_ID,
    text: view.text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: view.reply_markup,
  });
}

async function tgEditView(env, messageId, view) {
  return tgCall(env, "editMessageText", {
    chat_id: env.TELEGRAM_CHAT_ID,
    message_id: messageId,
    text: view.text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: view.reply_markup,
  });
}

async function tgAnswerCallback(env, callbackQueryId, text = "") {
  const body = { callback_query_id: callbackQueryId };
  if (text) body.text = text.slice(0, 190);
  return tgCall(env, "answerCallbackQuery", body).catch(() => {});
}

function resolveRepoPath(env) {
  const repo = (env.GITHUB_REPO || "").trim();
  const owner = (env.GITHUB_OWNER || "").trim();
  if (repo.includes("/")) return repo;
  if (owner && repo) return `${owner}/${repo}`;
  throw new Error("Missing GITHUB_REPO (expected 'owner/repo')");
}

async function triggerGitHubWorkflow(env, mode = "live") {
  const ghToken = (env.GITHUB_TOKEN || env.GH_TOKEN || "").trim();
  if (!ghToken) throw new Error("Missing GITHUB_TOKEN / GH_TOKEN");
  const repoPath = resolveRepoPath(env);
  const workflow = (env.GITHUB_WORKFLOW || "hell.yml").trim();
  const ref = (env.GITHUB_REF || "main").trim();
  const resp = await fetch(
    `https://api.github.com/repos/${repoPath}/actions/workflows/${workflow}/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ghToken}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "hell-event-worker/3.1",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({ ref, inputs: { mode } }),
    }
  );
  if (!resp.ok) throw new Error(`GitHub workflow dispatch failed (HTTP ${resp.status})`);
}

// ---------------------------------------------------------------------------
// Handlers: Slash Commands, Inline Callbacks & Mini App API
// ---------------------------------------------------------------------------

async function handleTextCommand(env, text, origin) {
  const trimmed = (text || "").trim();
  if (!trimmed.startsWith("/")) return;

  const firstSpace = trimmed.search(/\s/);
  const rawCmd = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
  const cmd = rawCmd.split("@")[0].toLowerCase();
  const arg = firstSpace === -1 ? "" : trimmed.slice(firstSpace + 1).trim();

  if (cmd === "/menu" || cmd === "/start" || cmd === "/filters" || cmd === "/list" || cmd === "/status" || cmd === "/catalog") {
    const state = await gistLoad(env);
    await tgSendView(env, renderHomeView(state, origin));
    return;
  }

  if (cmd === "/help") {
    await tgSendView(env, renderHelpView(origin));
    return;
  }

  if (cmd === "/test") {
    await tgCall(env, "sendMessage", {
      chat_id: env.TELEGRAM_CHAT_ID,
      text: "🧪 Đang kiểm tra bài #Hell gần nhất (~20–30 giây)...",
    });
    await triggerGitHubWorkflow(env, "test-live");
    return;
  }

  const state = await gistLoad(env);
  let mutated = false;
  let notice = "";

  if (cmd === "/add") {
    try {
      const parsed = parseRuleExpr(arg);
      const res = addRuleToState(state, parsed);
      mutated = Boolean(res.mutated);
      notice = res.toast;
    } catch (err) {
      await tgCall(env, "sendMessage", { chat_id: env.TELEGRAM_CHAT_ID, text: `❌ ${err.message}` });
      return;
    }
  } else if (cmd === "/del" || cmd === "/remove") {
    if (/^\d+$/.test(arg)) {
      const target = Number(arg);
      const before = state.rules.length;
      state.rules = state.rules.filter((r) => r.id !== target);
      mutated = state.rules.length !== before;
      notice = mutated ? `🗑️ Đã xóa bộ lọc #${target}` : `❌ Không tìm thấy bộ lọc #${target}`;
    }
  } else if (cmd === "/on" || cmd === "/off") {
    if (/^\d+$/.test(arg)) {
      const rule = state.rules.find((r) => r.id === Number(arg));
      if (rule) {
        rule.enabled = cmd === "/on";
        mutated = true;
        notice = `✅ Đã ${rule.enabled ? "bật" : "tắt"} bộ lọc #${rule.id}`;
      }
    }
  } else if (cmd === "/pause") {
    state.paused = true;
    mutated = true;
    notice = "⏸️ Đã tạm dừng thông báo";
  } else if (cmd === "/resume") {
    state.paused = false;
    mutated = true;
    notice = "▶️ Đã bật lại thông báo";
  } else if (cmd === "/reset") {
    state.rules = defaultState().rules;
    state.paused = false;
    mutated = true;
    notice = "🔄 Đã khôi phục mặc định";
  }

  if (mutated) await gistSave(env, state);
  const view = renderHomeView(state, origin);
  if (notice) view.text = `${escHtml(notice)}\n\n${view.text}`;
  await tgSendView(env, view);
}

async function handleCallback(env, cb, origin) {
  const cbId = cb.id;
  const msgId = cb.message?.message_id;
  const data = cb.data || "";

  if (!msgId) {
    await tgAnswerCallback(env, cbId);
    return;
  }
  if (data === "m:home") {
    const state = await gistLoad(env);
    await tgAnswerCallback(env, cbId, "Đã làm mới");
    await tgEditView(env, msgId, renderHomeView(state, origin));
    return;
  }
  if (data === "m:help") {
    await tgAnswerCallback(env, cbId);
    await tgEditView(env, msgId, renderHelpView(origin));
    return;
  }
  if (data === "m:pause") {
    const state = await gistLoad(env);
    state.paused = !state.paused;
    await gistSave(env, state);
    await tgAnswerCallback(env, cbId, state.paused ? "⏸️ Đã tạm dừng bot" : "▶️ Đã bật lại bot");
    await tgEditView(env, msgId, renderHomeView(state, origin));
    return;
  }
  if (data === "m:test") {
    await tgAnswerCallback(env, cbId, "🧪 Đang kiểm tra #Hell gần nhất (~25s)...");
    await triggerGitHubWorkflow(env, "test-live");
    return;
  }
  await tgAnswerCallback(env, cbId);
}

async function handleApiAction(env, body) {
  const type = body?.type;
  if (type === "test_live") {
    await triggerGitHubWorkflow(env, "test-live");
    return { ok: true, message: "🧪 Đã gửi test — ảnh sẽ về chat sau ~25s!" };
  }

  const state = await gistLoad(env);
  let mutated = false;
  let message = "";

  if (type === "add_rule") {
    const parsed = parseRuleExpr(body.expr || "");
    const res = addRuleToState(state, parsed);
    mutated = Boolean(res.mutated);
    message = res.toast;
  } else if (type === "add_preset") {
    const preset = PRESETS.find((p) => p.id === body.id);
    if (!preset) throw new Error("Mẫu không tồn tại");
    const parsed = parseRuleExpr(preset.expr);
    const res = addRuleToState(state, parsed);
    mutated = Boolean(res.mutated);
    message = res.toast;
  } else if (type === "toggle_rule") {
    const rule = state.rules.find((r) => r.id === Number(body.id));
    if (!rule) throw new Error("Không tìm thấy bộ lọc");
    rule.enabled = !rule.enabled;
    mutated = true;
    message = rule.enabled ? `✅ Đã bật #${rule.id}` : `⬜ Đã tắt #${rule.id}`;
  } else if (type === "delete_rule") {
    const target = Number(body.id);
    const before = state.rules.length;
    state.rules = state.rules.filter((r) => r.id !== target);
    if (state.rules.length === before) throw new Error("Không tìm thấy bộ lọc");
    mutated = true;
    message = `🗑️ Đã xóa #${target}`;
  } else if (type === "reset_rules") {
    state.rules = defaultState().rules;
    state.paused = false;
    mutated = true;
    message = "🔄 Đã khôi phục mặc định (Cổ vật)";
  } else if (type === "toggle_pause") {
    state.paused = !state.paused;
    mutated = true;
    message = state.paused ? "⏸️ Đã tạm dừng bot" : "🟢 Đã bật lại bot";
  } else {
    throw new Error("Thao tác không hợp lệ");
  }

  if (mutated) await gistSave(env, state);
  return { ok: true, state, message };
}

// ---------------------------------------------------------------------------
// Cloudflare Worker Entrypoint
// ---------------------------------------------------------------------------

export default {
  async scheduled(event, env, ctx) {
    await triggerGitHubWorkflow(env, "live");
    console.log("GitHub workflow triggered successfully");
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // 1. Edge-cached WebP sprite sheet for all 33 game icons (1 tiny request, cached 1 year)
    if (url.pathname === "/sprite.webp" && request.method === "GET") {
      return new Response(getSpriteBytes(), {
        status: 200,
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }

    // 2. Visual Telegram Mini App UI (cacheable 5 min, zero secrets in HTML)
    if (url.pathname === "/app" && request.method === "GET") {
      return new Response(renderMiniAppHtml(), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    // 3. Authenticated Mini App APIs
    if (url.pathname === "/api/state" && request.method === "GET") {
      const auth = await verifyWebAppInitData(request.headers.get("X-Telegram-Init-Data"), env);
      if (!auth.ok) return Response.json({ ok: false, error: auth.reason }, { status: 403 });
      const state = await gistLoad(env);
      return Response.json(
        { ok: true, state },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (url.pathname === "/api/action" && request.method === "POST") {
      const auth = await verifyWebAppInitData(request.headers.get("X-Telegram-Init-Data"), env);
      if (!auth.ok) return Response.json({ ok: false, error: auth.reason }, { status: 403 });
      try {
        const body = await request.json();
        const result = await handleApiAction(env, body);
        return Response.json(result, { headers: { "Cache-Control": "no-store" } });
      } catch (err) {
        return Response.json({ ok: false, error: err.message }, { status: 400 });
      }
    }

    // 4. One-time setup: Webhook + Commands + Direct Mini App Menu Button
    if (url.pathname === "/setup" && request.method === "POST") {
      const provided = request.headers.get("X-Setup-Secret") || "";
      if (!env.WEBHOOK_SECRET || !timingSafeEqual(provided, env.WEBHOOK_SECRET)) {
        return new Response("Forbidden", { status: 403 });
      }
      const webhookUrl = `${url.origin}/webhook`;
      const appUrl = `${url.origin}/app?tab=build`;
      await tgCall(env, "setWebhook", {
        url: webhookUrl,
        secret_token: env.WEBHOOK_SECRET,
        allowed_updates: ["message", "callback_query"],
        drop_pending_updates: false,
      });
      await tgCall(env, "setMyCommands", { commands: BOT_COMMANDS });
      await tgCall(env, "setChatMenuButton", {
        chat_id: Number(env.TELEGRAM_CHAT_ID),
        menu_button: {
          type: "web_app",
          text: "🎨 Bộ lọc",
          web_app: { url: appUrl },
        },
      });
      return Response.json({
        ok: true,
        webhook: webhookUrl,
        mini_app: appUrl,
        commands: BOT_COMMANDS.length,
        menu_button: "🎨 Bộ lọc (Mini App)",
      });
    }

    // 5. Telegram Webhook
    if (url.pathname === "/webhook" && request.method === "POST") {
      const secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
      if (!env.WEBHOOK_SECRET || !timingSafeEqual(secret, env.WEBHOOK_SECRET)) {
        return new Response("Forbidden", { status: 403 });
      }
      let update;
      try {
        update = await request.json();
      } catch {
        return new Response("Bad Request", { status: 400 });
      }

      const cb = update?.callback_query;
      if (cb) {
        const chatId = cb.message?.chat?.id ?? cb.from?.id;
        if (String(chatId) === String(env.TELEGRAM_CHAT_ID)) {
          ctx.waitUntil(
            handleCallback(env, cb, url.origin).catch((err) => {
              console.error("Callback error:", err.message);
              return tgAnswerCallback(env, cb.id, `⚠️ Lỗi: ${err.message}`);
            })
          );
        }
        return new Response("ok", { status: 200 });
      }

      const msg = update?.message;
      if (msg && String(msg.chat?.id) === String(env.TELEGRAM_CHAT_ID) && typeof msg.text === "string") {
        ctx.waitUntil(
          handleTextCommand(env, msg.text, url.origin).catch((err) => {
            console.error("Command error:", err.message);
            return tgCall(env, "sendMessage", {
              chat_id: env.TELEGRAM_CHAT_ID,
              text: `⚠️ Lỗi xử lý lệnh: ${err.message}`,
            }).catch(() => {});
          })
        );
      }
      return new Response("ok", { status: 200 });
    }

    return new Response("OK", { status: 200 });
  },
};
