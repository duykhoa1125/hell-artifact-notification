/**
 * Cloudflare Worker: Hell Event Scheduler + Telegram Mini App (Visual Icon Picker) + Inline Menu
 *
 * Copy-paste this file into Cloudflare Dashboard -> Workers & Pages ->
 * hell-artifact-scheduler -> Edit code -> Deploy.
 *
 * Required Secrets / Variables (Settings -> Variables and Secrets):
 *   - GITHUB_TOKEN or GH_TOKEN : GitHub PAT with Actions: Read & Write (for workflow_dispatch)
 *   - GITHUB_REPO              : "duykhoa1125/hell-artifact-notification" (or GITHUB_OWNER + GITHUB_REPO)
 *   - GIST_TOKEN               : GitHub PAT with Gists: Read & Write
 *   - GIST_ID                  : Secret Gist ID containing hell_bot_state.json
 *   - TELEGRAM_BOT_TOKEN       : Telegram Bot Token from @BotFather
 *   - TELEGRAM_CHAT_ID         : Your personal Telegram chat_id (numeric ID)
 *   - WEBHOOK_SECRET           : Random secret string (used for Telegram Webhook & /setup)
 */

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

const TASKS = [
  { code: "research", short: "Nghiên cứu", name: "Nghiên cứu (Research)", img: "templates/tasks/research.png", aliases: ["nghiencuu", "nc", "res", "b01"] },
  { code: "merging", short: "Ghép Khế Ước", name: "Ghép Khế Ước (Merging Pacts)", img: "templates/tasks/merging.png", aliases: ["pact", "pacts", "ghep", "tinhlinh", "merge", "b02"] },
  { code: "training", short: "Luyện lính", name: "Luyện lính (Training)", img: "templates/tasks/training.png", aliases: ["train", "linh", "luyenlinh", "luyen", "b03"] },
  { code: "labyrinth", short: "Mê cung", name: "Mê cung (Labyrinth)", img: "templates/tasks/labyrinth.png", aliases: ["lab", "mecung", "b04"] },
  { code: "tycoon", short: "Tycoon", name: "Trùm Vương Quốc (Tycoon)", img: "templates/tasks/tycoon.png", aliases: ["trum", "tyc", "b05"] },
  { code: "artifact", short: "Cổ vật", name: "Cổ vật (Artifact)", img: "templates/tasks/artifact.png", aliases: ["covat", "art", "cv", "b06"] },
  { code: "hunt", short: "Săn quái", name: "Săn quái (Monster Hunt)", img: "templates/tasks/hunt.png", aliases: ["monster", "monster_hunt", "sanquai", "quai", "b07"] },
];

const REWARDS = [
  // Priority (indices 0..12)
  { code: "watcher", short: "Watcher", name: "Huy hiệu Watcher", group: "priority", hashtag: "#Watcher", img: "templates/rewards/watcher.png", aliases: ["nguoigiamho", "r11"] },
  { code: "chaos_dragon", short: "Chaos Dragon", name: "Huy hiệu Chaos Dragon", group: "priority", hashtag: "#ChaosDragon", img: "templates/rewards/chaos_dragon.png", aliases: ["chaos", "dragon", "rong", "r23"] },
  { code: "brilliant_orb", short: "Ngọc Rực Rỡ", name: "Ngọc Tài Năng Rực Rỡ", group: "priority", hashtag: "#BrilliantOrb", img: "templates/rewards/brilliant_orb.png", aliases: ["brilliant", "ngocvang", "borb", "r20"] },
  { code: "chaos_core", short: "Lõi Hỗn Mang", name: "Lõi Hỗn Mang (Chaos Core)", group: "priority", hashtag: "#ChaosCore", img: "templates/rewards/chaos_core.png", aliases: ["core", "loi", "r26"] },
  { code: "bright_orb", short: "Ngọc Sáng", name: "Ngọc Tài Năng Sáng", group: "priority", hashtag: null, img: "templates/rewards/bright_orb.png", aliases: ["bright", "ngocxanh", "r12"] },
  { code: "talent_orb", short: "Ngọc thường", name: "Ngọc Tài Năng thường", group: "priority", hashtag: null, img: "templates/rewards/talent_orb.png", aliases: ["orb", "ngocth", "r01"] },
  { code: "artifact_coin", short: "Xu Cổ Vật", name: "Xu Cổ Vật đỏ", group: "priority", hashtag: null, img: "templates/rewards/artifact_coin.png", aliases: ["xucovat", "rcoin", "r14"] },
  { code: "artifact_book", short: "Sách Cổ Vật", name: "Sách Cổ Vật", group: "priority", hashtag: null, img: "templates/rewards/artifact_book.png", aliases: ["sachcovat", "abook", "r24"] },
  { code: "artifact_brush", short: "Chổi Cổ Vật", name: "Chổi Cổ Vật", group: "priority", hashtag: null, img: "templates/rewards/artifact_brush.png", aliases: ["choi", "brush", "r25"] },
  { code: "lucky_token", short: "Xu May Mắn", name: "Xu May Mắn (Tycoon)", group: "priority", hashtag: null, img: "templates/rewards/lucky_token.png", aliases: ["token", "xumayman", "r07"] },
  { code: "holy_star", short: "Sao Thánh", name: "Sao Thánh (Mê cung)", group: "priority", hashtag: null, img: "templates/rewards/holy_star.png", aliases: ["star", "saothanh", "r09"] },
  { code: "exp_elixir", short: "Bình EXP", name: "Bình EXP Tinh Linh", group: "priority", hashtag: null, img: "templates/rewards/exp_elixir.png", aliases: ["exp", "elixir", "r06"] },
  { code: "jewel_chest", short: "Rương Ngọc", name: "Rương Ngọc (Jewel)", group: "priority", hashtag: null, img: "templates/rewards/jewel_chest.png", aliases: ["jewel", "ruongngoc", "r22"] },
  // Monster chests (indices 13..25)
  { code: "chest_r02", short: "Rương R02", name: "Rương R02 (đầu lâu lửa)", group: "chest", hashtag: null, img: "templates/rewards/chest_r02.png", aliases: ["r02"] },
  { code: "chest_r03", short: "Rương R03", name: "Rương R03 (hộp quà)", group: "chest", hashtag: null, img: "templates/rewards/chest_r03.png", aliases: ["r03"] },
  { code: "gargantua_chest", short: "Gargantua", name: "Rương Gargantua", group: "chest", hashtag: null, img: "templates/rewards/gargantua_chest.png", aliases: ["gargantua", "chest_r04", "r04"] },
  { code: "gryphon_chest", short: "Gryphon", name: "Rương Gryphon", group: "chest", hashtag: null, img: "templates/rewards/gryphon_chest.png", aliases: ["gryphon", "chest_r05", "r05"] },
  { code: "chest_r08", short: "Rương R08", name: "Rương R08 (tím sừng cam)", group: "chest", hashtag: null, img: "templates/rewards/chest_r08.png", aliases: ["r08"] },
  { code: "chest_r10", short: "Rương R10", name: "Rương R10 (vỏ hồng)", group: "chest", hashtag: null, img: "templates/rewards/chest_r10.png", aliases: ["r10"] },
  { code: "chest_r13", short: "Rương R13", name: "Rương R13 (hoa lá)", group: "chest", hashtag: null, img: "templates/rewards/chest_r13.png", aliases: ["r13"] },
  { code: "chest_r15", short: "Rương R15", name: "Rương R15 (cầu vàng)", group: "chest", hashtag: null, img: "templates/rewards/chest_r15.png", aliases: ["r15"] },
  { code: "chest_r16", short: "Rương R16", name: "Rương R16 (gai xương)", group: "chest", hashtag: null, img: "templates/rewards/chest_r16.png", aliases: ["r16"] },
  { code: "jade_wyrm_chest", short: "Jade Wyrm", name: "Rương Jade Wyrm", group: "chest", hashtag: null, img: "templates/rewards/jade_wyrm_chest.png", aliases: ["jade", "wyrm", "chest_r17", "r17"] },
  { code: "frostwing_chest", short: "Frostwing", name: "Rương Frostwing", group: "chest", hashtag: null, img: "templates/rewards/frostwing_chest.png", aliases: ["frostwing", "frost", "chest_r18", "r18"] },
  { code: "saberfang_chest", short: "Saberfang", name: "Rương Saberfang", group: "chest", hashtag: null, img: "templates/rewards/saberfang_chest.png", aliases: ["saberfang", "saber", "chest_r19", "r19"] },
  { code: "chest_r21", short: "Rương R21", name: "Rương R21 (xương bạc)", group: "chest", hashtag: null, img: "templates/rewards/chest_r21.png", aliases: ["r21"] },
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
// Bitmask Encoding for Chat Fallback Builder
// ---------------------------------------------------------------------------

function encodeDraft(tInc, tExc, rInc) {
  return (
    (tInc & 0x7f).toString(16).padStart(2, "0") +
    (tExc & 0x7f).toString(16).padStart(2, "0") +
    (rInc & 0x3ffffff).toString(16).padStart(7, "0")
  );
}

function decodeDraft(hex) {
  if (!/^[0-9a-f]{11}$/i.test(hex || "")) return { tInc: 0, tExc: 0, rInc: 0 };
  return {
    tInc: parseInt(hex.slice(0, 2), 16) & 0x7f,
    tExc: parseInt(hex.slice(2, 4), 16) & 0x7f,
    rInc: parseInt(hex.slice(4, 11), 16) & 0x3ffffff,
  };
}

function draftToRule(draft) {
  const incTasks = TASKS.filter((_, i) => (draft.tInc >> i) & 1).map((t) => t.code);
  const excTasks = TASKS.filter((_, i) => (draft.tExc >> i) & 1).map((t) => t.code);
  const incRewards = REWARDS.filter((_, i) => (draft.rInc >> i) & 1).map((r) => r.code);

  const include = [];
  if (incTasks.length) include.push(incTasks);
  if (incRewards.length) include.push(incRewards);
  if (!include.length && excTasks.length) include.push(["*"]);
  if (!include.length) return null;

  let expr = include.map((g) => g.join("|")).join(" + ");
  if (excTasks.length) expr += " " + excTasks.map((c) => `-${c}`).join(" ");
  return { expr, include, exclude: excTasks };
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

  if (invalid.length) {
    throw new Error(`Mã không hợp lệ: ${invalid.join(", ")}.`);
  }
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

function chunkButtons(buttons, perRow = 2) {
  const rows = [];
  for (let i = 0; i < buttons.length; i += perRow) rows.push(buttons.slice(i, i + perRow));
  return rows;
}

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
    "1️⃣ Bấm nút <b>🎨 Bộ lọc</b> (góc dưới bên trái) hoặc <b>🎨 Chọn bộ lọc bằng HÌNH ẢNH</b> để mở giao diện chọn trực tiếp bằng icon game thật.",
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
// Visual Telegram Mini App HTML (served directly by Cloudflare Worker at /app)
// ---------------------------------------------------------------------------

function renderMiniAppHtml(env) {
  const repoPath = resolveRepoPath(env);
  const ref = (env.GITHUB_REF || "main").trim();
  const cdnBase = `https://raw.githubusercontent.com/${repoPath}/${ref}/`;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<title>Hell Event Filter</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
  :root {
    --bg: #0e141b;
    --panel: #161f2b;
    --card: #1d2837;
    --card-hover: #243245;
    --border: #2a394e;
    --text: #eef3f8;
    --muted: #8ea0b5;
    --gold: #f5b841;
    --green: #22c55e;
    --green-bg: rgba(34, 197, 94, 0.16);
    --red: #ef4444;
    --red-bg: rgba(239, 68, 68, 0.16);
    --blue: #38bdf8;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body {
    margin: 0;
    padding: 0 0 112px 0;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 14px;
    line-height: 1.35;
  }
  .topbar {
    position: sticky;
    top: 0;
    z-index: 30;
    background: rgba(14, 20, 27, 0.94);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--border);
    padding: 10px 12px 8px;
  }
  .header-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .title {
    font-weight: 700;
    font-size: 16px;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .header-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .pill-btn {
    border: 1px solid var(--border);
    background: var(--card);
    color: var(--text);
    border-radius: 999px;
    padding: 5px 10px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .pill-btn.active-run { border-color: rgba(34,197,94,0.5); color: #86efac; background: rgba(34,197,94,0.12); }
  .pill-btn.paused { border-color: rgba(245,184,65,0.5); color: #fde68a; background: rgba(245,184,65,0.12); }
  .tabs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    background: var(--panel);
    padding: 4px;
    border-radius: 10px;
    border: 1px solid var(--border);
  }
  .tab {
    border: none;
    background: transparent;
    color: var(--muted);
    padding: 8px 6px;
    border-radius: 7px;
    font-weight: 600;
    font-size: 13px;
    cursor: pointer;
  }
  .tab.active {
    background: #253346;
    color: #fff;
    box-shadow: 0 1px 4px rgba(0,0,0,0.3);
  }
  .container { padding: 12px; max-width: 680px; margin: 0 auto; }
  .section { margin-bottom: 18px; }
  .section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }
  .section-title {
    font-weight: 700;
    font-size: 13px;
    color: var(--gold);
    letter-spacing: 0.2px;
  }
  .section-sub { font-size: 11px; color: var(--muted); }
  .mode-switch {
    display: inline-flex;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 2px;
    gap: 2px;
  }
  .mode-btn {
    border: none;
    background: transparent;
    color: var(--muted);
    font-size: 11px;
    font-weight: 600;
    padding: 4px 8px;
    border-radius: 6px;
    cursor: pointer;
  }
  .mode-btn.inc-on { background: var(--green-bg); color: #86efac; }
  .mode-btn.exc-on { background: var(--red-bg); color: #fca5a5; }

  /* 7 Task Banners Grid */
  .task-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }
  .task-card {
    position: relative;
    background: var(--card);
    border: 2px solid var(--border);
    border-radius: 10px;
    padding: 6px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    transition: transform 0.08s ease, border-color 0.12s ease, background 0.12s ease;
    user-select: none;
  }
  .task-card:active { transform: scale(0.97); }
  .task-card img {
    width: 100%;
    max-width: 150px;
    aspect-ratio: 80 / 36;
    object-fit: cover;
    border-radius: 6px;
    border: 1px solid rgba(0,0,0,0.45);
    display: block;
  }
  .task-card .lbl { font-size: 12px; font-weight: 600; text-align: center; }

  /* 26 Reward & Chest Icons Grid */
  .icon-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 7px;
  }
  @media (min-width: 500px) {
    .icon-grid { grid-template-columns: repeat(5, 1fr); }
  }
  .icon-card {
    position: relative;
    background: var(--card);
    border: 2px solid var(--border);
    border-radius: 10px;
    padding: 6px 4px 5px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    transition: transform 0.08s ease, border-color 0.12s ease, background 0.12s ease;
    user-select: none;
  }
  .icon-card:active { transform: scale(0.95); }
  .icon-card img {
    width: 52px;
    height: 52px;
    border-radius: 7px;
    display: block;
  }
  .icon-card .lbl {
    font-size: 10.5px;
    font-weight: 600;
    text-align: center;
    color: #dbe4ef;
    line-height: 1.15;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  /* Selected States */
  .sel-inc {
    border-color: var(--green) !important;
    background: var(--green-bg) !important;
    box-shadow: 0 0 0 1px rgba(34,197,94,0.25);
  }
  .sel-exc {
    border-color: var(--red) !important;
    background: var(--red-bg) !important;
    box-shadow: 0 0 0 1px rgba(239,68,68,0.25);
  }
  .badge {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 20px;
    height: 20px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 1px 4px rgba(0,0,0,0.45);
  }
  .badge.inc { background: var(--green); color: #052e16; }
  .badge.exc { background: var(--red); color: #fff; }

  /* Rule List Cards */
  .preset-strip {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    padding-bottom: 6px;
    scrollbar-width: none;
  }
  .preset-strip::-webkit-scrollbar { display: none; }
  .preset-chip {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: var(--card);
    border: 1px solid var(--border);
    color: var(--text);
    border-radius: 10px;
    padding: 5px 10px 5px 6px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .preset-chip img { width: 24px; height: 24px; border-radius: 4px; object-fit: cover; }

  .rule-list { display: flex; flex-direction: column; gap: 10px; }
  .rule-card {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .rule-card.disabled { opacity: 0.55; }
  .rule-left { min-width: 0; flex: 1; }
  .rule-icons {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
    margin-bottom: 6px;
  }
  .mini-img {
    height: 28px;
    border-radius: 5px;
    border: 1px solid rgba(255,255,255,0.18);
    display: block;
  }
  .mini-img.exc { border-color: var(--red); opacity: 0.7; filter: grayscale(35%); }
  .mini-sep { color: var(--muted); font-size: 11px; font-weight: 700; padding: 0 2px; }
  .rule-desc { font-size: 12.5px; font-weight: 600; color: var(--text); }
  .rule-code { font-size: 11px; color: var(--muted); font-family: ui-monospace, monospace; margin-top: 2px; }
  .rule-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

  /* iOS Switch */
  .switch {
    position: relative;
    width: 42px;
    height: 24px;
    border-radius: 999px;
    background: #334155;
    border: none;
    cursor: pointer;
    transition: background 0.15s;
    padding: 0;
  }
  .switch.on { background: var(--green); }
  .switch::after {
    content: "";
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.15s;
  }
  .switch.on::after { transform: translateX(18px); }
  .del-btn {
    border: 1px solid rgba(239,68,68,0.35);
    background: rgba(239,68,68,0.12);
    color: #fca5a5;
    border-radius: 8px;
    width: 32px;
    height: 32px;
    cursor: pointer;
    font-size: 14px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  /* Sticky Bottom Save Bar */
  .bottom-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    background: rgba(16, 23, 32, 0.97);
    backdrop-filter: blur(10px);
    border-top: 1px solid var(--border);
    padding: 8px 12px 12px;
  }
  .bottom-inner { max-width: 680px; margin: 0 auto; }
  .preview-line {
    font-size: 12px;
    color: #cbd5e1;
    margin-bottom: 8px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .preview-line b { color: var(--gold); }
  .bottom-btns { display: grid; grid-template-columns: 105px 1fr; gap: 8px; }
  .btn-clear {
    border: 1px solid var(--border);
    background: var(--card);
    color: var(--text);
    border-radius: 10px;
    padding: 10px;
    font-weight: 600;
    font-size: 13px;
    cursor: pointer;
  }
  .btn-save {
    border: none;
    background: linear-gradient(135deg, #22c55e, #16a34a);
    color: #052e16;
    border-radius: 10px;
    padding: 10px;
    font-weight: 700;
    font-size: 14px;
    cursor: pointer;
  }
  .btn-save:disabled {
    background: #263244;
    color: #64748b;
    cursor: not-allowed;
  }

  .toast {
    position: fixed;
    top: 62px;
    left: 50%;
    transform: translateX(-50%) translateY(-10px);
    background: #1e293b;
    border: 1px solid var(--gold);
    color: #fff;
    padding: 8px 14px;
    border-radius: 999px;
    font-size: 12.5px;
    font-weight: 600;
    z-index: 99;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s, transform 0.2s;
    box-shadow: 0 6px 20px rgba(0,0,0,0.45);
    max-width: 90%;
    text-align: center;
  }
  .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
  .empty-box {
    text-align: center;
    padding: 28px 14px;
    color: var(--muted);
    background: var(--panel);
    border: 1px dashed var(--border);
    border-radius: 12px;
  }
  .hidden { display: none !important; }
  .reset-wrap { margin-top: 14px; text-align: center; }
  .btn-ghost {
    border: 1px solid var(--border);
    background: transparent;
    color: var(--muted);
    padding: 7px 14px;
    border-radius: 8px;
    font-size: 12px;
    cursor: pointer;
  }
</style>
</head>
<body>
  <div class="topbar">
    <div class="header-row">
      <div class="title">🎮 Hell Event Filter</div>
      <div class="header-actions">
        <button id="btnPause" class="pill-btn active-run" onclick="togglePause()">🟢 Đang chạy</button>
        <button class="pill-btn" onclick="runTest()">🧪 Test</button>
      </div>
    </div>
    <div class="tabs">
      <button id="tabBuild" class="tab active" onclick="switchTab('build')">➕ Chọn bằng hình</button>
      <button id="tabList" class="tab" onclick="switchTab('list')">📋 Đang cài (<span id="ruleCount">0</span>)</button>
    </div>
  </div>

  <div id="toast" class="toast"></div>

  <div class="container">
    <div id="errBox" class="empty-box hidden"></div>

    <!-- TAB 1: VISUAL PICKER -->
    <div id="viewBuild">
      <div class="section">
        <div class="section-head">
          <div>
            <div class="section-title">🎯 NHIỆM VỤ (7 loại)</div>
            <div class="section-sub">Để trống = mọi nhiệm vụ · Chạm vào hình để chọn</div>
          </div>
          <div class="mode-switch">
            <button id="modeInc" class="mode-btn inc-on" onclick="setTaskMode('inc')">✅ Nhận</button>
            <button id="modeExc" class="mode-btn" onclick="setTaskMode('exc')">🚫 Loại trừ</button>
          </div>
        </div>
        <div id="taskGrid" class="task-grid"></div>
      </div>

      <div class="section">
        <div class="section-head">
          <div>
            <div class="section-title">🎁 PHẦN THƯỞNG ƯU TIÊN (13 loại)</div>
            <div class="section-sub">Để trống = mọi phần thưởng</div>
          </div>
        </div>
        <div id="priorityGrid" class="icon-grid"></div>
      </div>

      <div class="section">
        <div class="section-head">
          <div>
            <div class="section-title">📦 RƯƠNG QUÁI (13 loại)</div>
            <div class="section-sub">Nhìn thẳng icon rương để chọn</div>
          </div>
        </div>
        <div id="chestGrid" class="icon-grid"></div>
      </div>
    </div>

    <!-- TAB 2: ACTIVE RULES -->
    <div id="viewList" class="hidden">
      <div class="section">
        <div class="section-head">
          <div class="section-title">⚡ THÊM NHANH 1 CHẠM</div>
        </div>
        <div id="presetStrip" class="preset-strip"></div>
      </div>

      <div class="section">
        <div class="section-head">
          <div class="section-title">📋 DANH SÁCH BỘ LỌC CỦA BẠN</div>
          <div class="section-sub" id="lastPostInfo"></div>
        </div>
        <div id="ruleList" class="rule-list"></div>
        <div class="reset-wrap">
          <button class="btn-ghost" onclick="resetRules()">🔄 Khôi phục mặc định (Cổ vật)</button>
        </div>
      </div>
    </div>
  </div>

  <!-- STICKY BOTTOM SAVE BAR (visible on Build tab) -->
  <div id="bottomBar" class="bottom-bar">
    <div class="bottom-inner">
      <div id="previewLine" class="preview-line">👉 Chạm vào hình ở trên để tạo bộ lọc mới...</div>
      <div class="bottom-btns">
        <button class="btn-clear" onclick="clearDraft()">🧹 Xóa chọn</button>
        <button id="btnSave" class="btn-save" disabled onclick="saveDraft()">💾 Lưu bộ lọc</button>
      </div>
    </div>
  </div>

<script>
const CDN = ${JSON.stringify(cdnBase)};
const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
}

let CATALOG = { tasks: [], rewards: [], presets: [], byCode: {} };
let STATE = null;
let TASK_MODE = "inc"; // 'inc' or 'exc'
let DRAFT = { incTasks: new Set(), excTasks: new Set(), incRewards: new Set() };
let CURRENT_TAB = new URLSearchParams(location.search).get("tab") === "list" ? "list" : "build";
let BUSY = false;

function haptic(type = "selection") {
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
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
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
  if (!resp.ok || data.ok === false) {
    throw new Error(data.error || ("HTTP " + resp.status));
  }
  return data;
}

function switchTab(tab) {
  CURRENT_TAB = tab;
  document.getElementById("tabBuild").classList.toggle("active", tab === "build");
  document.getElementById("tabList").classList.toggle("active", tab === "list");
  document.getElementById("viewBuild").classList.toggle("hidden", tab !== "build");
  document.getElementById("viewList").classList.toggle("hidden", tab !== "list");
  document.getElementById("bottomBar").classList.toggle("hidden", tab !== "build");
  haptic("selection");
}

function setTaskMode(mode) {
  TASK_MODE = mode;
  document.getElementById("modeInc").className = "mode-btn" + (mode === "inc" ? " inc-on" : "");
  document.getElementById("modeExc").className = "mode-btn" + (mode === "exc" ? " exc-on" : "");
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
  haptic("selection");
  renderPicker();
}

function toggleReward(code) {
  if (DRAFT.incRewards.has(code)) DRAFT.incRewards.delete(code);
  else DRAFT.incRewards.add(code);
  haptic("selection");
  renderPicker();
}

function clearDraft() {
  DRAFT = { incTasks: new Set(), excTasks: new Set(), incRewards: new Set() };
  haptic("selection");
  renderPicker();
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

function renderPicker() {
  // Tasks
  const tGrid = document.getElementById("taskGrid");
  tGrid.innerHTML = CATALOG.tasks.map((t) => {
    const isInc = DRAFT.incTasks.has(t.code);
    const isExc = DRAFT.excTasks.has(t.code);
    const cls = isInc ? "task-card sel-inc" : isExc ? "task-card sel-exc" : "task-card";
    const badge = isInc ? '<div class="badge inc">✓</div>' : isExc ? '<div class="badge exc">✕</div>' : "";
    return '<div class="' + cls + '" onclick="toggleTask(\\'' + t.code + '\\')">' +
      badge +
      '<img src="' + CDN + t.img + '" alt="' + t.short + '" loading="lazy" />' +
      '<div class="lbl">' + t.short + '</div>' +
    '</div>';
  }).join("");

  // Rewards (Priority & Chests)
  const renderIconCard = (r) => {
    const isInc = DRAFT.incRewards.has(r.code);
    const cls = isInc ? "icon-card sel-inc" : "icon-card";
    const badge = isInc ? '<div class="badge inc">✓</div>' : "";
    return '<div class="' + cls + '" onclick="toggleReward(\\'' + r.code + '\\')">' +
      badge +
      '<img src="' + CDN + r.img + '" alt="' + r.short + '" loading="lazy" />' +
      '<div class="lbl">' + r.short + '</div>' +
    '</div>';
  };
  document.getElementById("priorityGrid").innerHTML =
    CATALOG.rewards.filter((r) => r.group === "priority").map(renderIconCard).join("");
  document.getElementById("chestGrid").innerHTML =
    CATALOG.rewards.filter((r) => r.group === "chest").map(renderIconCard).join("");

  // Preview bar
  const built = buildDraftExpr();
  const prevEl = document.getElementById("previewLine");
  const btnSave = document.getElementById("btnSave");
  if (!built) {
    prevEl.innerHTML = "👉 Chạm vào hình ở trên để tạo bộ lọc mới...";
    btnSave.disabled = true;
  } else {
    const segs = [];
    if (built.incT.length) segs.push(built.incT.map((c) => CATALOG.byCode[c]?.short || c).join(" / "));
    if (built.incR.length) segs.push(built.incR.map((c) => CATALOG.byCode[c]?.short || c).join(" / "));
    let txt = segs.length ? segs.join(" + ") : "Mọi sự kiện";
    if (built.excT.length) txt += " (trừ " + built.excT.map((c) => CATALOG.byCode[c]?.short || c).join(", ") + ")";
    prevEl.innerHTML = "✨ <b>Bộ lọc:</b> " + txt;
    btnSave.disabled = BUSY;
  }
}

function renderHeaderAndList() {
  if (!STATE) return;
  const enabledCnt = STATE.rules.filter((r) => r.enabled).length;
  document.getElementById("ruleCount").textContent = enabledCnt + "/" + STATE.rules.length;

  const btnPause = document.getElementById("btnPause");
  if (STATE.paused) {
    btnPause.textContent = "⏸️ Tạm dừng";
    btnPause.className = "pill-btn paused";
  } else {
    btnPause.textContent = "🟢 Đang chạy";
    btnPause.className = "pill-btn active-run";
  }

  const lastId = STATE.last_checked?.post_id;
  document.getElementById("lastPostInfo").textContent = lastId ? ("Bài gần nhất: #" + lastId) : "";

  // Presets strip
  document.getElementById("presetStrip").innerHTML = CATALOG.presets.map((p) => {
    const item = CATALOG.byCode[p.icon];
    const imgHtml = item ? '<img src="' + CDN + item.img + '" alt="" />' : "";
    return '<button class="preset-chip" onclick="addPreset(\\'' + p.id + '\\')">' + imgHtml + '<span>' + p.label + '</span></button>';
  }).join("");

  // Rule cards with real mini icons
  const listEl = document.getElementById("ruleList");
  if (!STATE.rules.length) {
    listEl.innerHTML = '<div class="empty-box">Chưa có bộ lọc nào.<br/>Chuyển sang tab <b>➕ Chọn bằng hình</b> để tạo ngay!</div>';
    return;
  }

  listEl.innerHTML = STATE.rules.map((r) => {
    const iconBits = [];
    (r.include || []).forEach((grp, gIdx) => {
      if (gIdx > 0) iconBits.push('<span class="mini-sep">+</span>');
      grp.forEach((code) => {
        const it = CATALOG.byCode[code];
        if (it) iconBits.push('<img class="mini-img" src="' + CDN + it.img + '" title="' + it.short + '" />');
      });
    });
    if (r.exclude && r.exclude.length) {
      iconBits.push('<span class="mini-sep">🚫</span>');
      r.exclude.forEach((code) => {
        const it = CATALOG.byCode[code];
        if (it) iconBits.push('<img class="mini-img exc" src="' + CDN + it.img + '" title="Trừ ' + it.short + '" />');
      });
    }

    const humanParts = (r.include || []).map((g) => g.includes("*") ? "Mọi sự kiện" : g.map((c) => CATALOG.byCode[c]?.short || c).join(" hoặc "));
    let desc = humanParts.join(" + ");
    if (r.exclude && r.exclude.length) {
      desc += " (trừ " + r.exclude.map((c) => CATALOG.byCode[c]?.short || c).join(", ") + ")";
    }

    return '<div class="rule-card' + (r.enabled ? '' : ' disabled') + '">' +
      '<div class="rule-left">' +
        '<div class="rule-icons">' + iconBits.join("") + '</div>' +
        '<div class="rule-desc">#' + r.id + ' · ' + desc + '</div>' +
        '<div class="rule-code">' + r.expr + '</div>' +
      '</div>' +
      '<div class="rule-right">' +
        '<button class="switch' + (r.enabled ? ' on' : '') + '" onclick="toggleRule(' + r.id + ')" aria-label="Bật tắt"></button>' +
        '<button class="del-btn" onclick="deleteRule(' + r.id + ')" aria-label="Xóa">🗑️</button>' +
      '</div>' +
    '</div>';
  }).join("");
}

async function doAction(payload) {
  if (BUSY) return;
  BUSY = true;
  renderPicker();
  try {
    const res = await api("/api/action", payload);
    if (res.state) STATE = res.state;
    renderHeaderAndList();
    if (res.message) showToast(res.message);
    haptic("success");
    return res;
  } catch (err) {
    showToast("❌ " + err.message);
    haptic("error");
  } finally {
    BUSY = false;
    renderPicker();
  }
}

async function saveDraft() {
  const built = buildDraftExpr();
  if (!built) return;
  const res = await doAction({ type: "add_rule", expr: built.expr });
  if (res) {
    clearDraft();
    switchTab("list");
  }
}

async function addPreset(id) { await doAction({ type: "add_preset", id }); }
async function toggleRule(id) { await doAction({ type: "toggle_rule", id }); }
async function deleteRule(id) { await doAction({ type: "delete_rule", id }); }
async function resetRules() { await doAction({ type: "reset_rules" }); }
async function togglePause() { await doAction({ type: "toggle_pause" }); }
async function runTest() { await doAction({ type: "test_live" }); }

async function boot() {
  switchTab(CURRENT_TAB);
  try {
    const data = await api("/api/state");
    CATALOG.tasks = data.tasks;
    CATALOG.rewards = data.rewards;
    CATALOG.presets = data.presets;
    CATALOG.byCode = {};
    [...data.tasks, ...data.rewards].forEach((x) => { CATALOG.byCode[x.code] = x; });
    STATE = data.state;
    renderPicker();
    renderHeaderAndList();
  } catch (err) {
    const box = document.getElementById("errBox");
    box.classList.remove("hidden");
    box.innerHTML = "🔒 <b>" + err.message + "</b><br/><br/>Hãy mở giao diện này trực tiếp từ nút trong Telegram bot của bạn.";
    document.getElementById("viewBuild").classList.add("hidden");
    document.getElementById("viewList").classList.add("hidden");
    document.getElementById("bottomBar").classList.add("hidden");
  }
}

boot();
</script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// External API Helpers (GitHub Gist, GitHub Actions, Telegram Bot API)
// ---------------------------------------------------------------------------

async function gistLoad(env) {
  const resp = await fetch(`https://api.github.com/gists/${env.GIST_ID}`, {
    headers: {
      Authorization: `Bearer ${env.GIST_TOKEN}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "hell-event-worker/3.0",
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
      "User-Agent": "hell-event-worker/3.0",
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
        "User-Agent": "hell-event-worker/3.0",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({ ref, inputs: { mode } }),
    }
  );
  if (!resp.ok) {
    throw new Error(`GitHub workflow dispatch failed (HTTP ${resp.status})`);
  }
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
      await tgCall(env, "sendMessage", {
        chat_id: env.TELEGRAM_CHAT_ID,
        text: `❌ ${err.message}`,
      });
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
    return { ok: true, message: "🧪 Đã gửi yêu cầu test — ảnh sẽ về chat sau ~25s!" };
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
    message = rule.enabled ? `✅ Đã bật bộ lọc #${rule.id}` : `⬜ Đã tắt bộ lọc #${rule.id}`;
  } else if (type === "delete_rule") {
    const target = Number(body.id);
    const before = state.rules.length;
    state.rules = state.rules.filter((r) => r.id !== target);
    if (state.rules.length === before) throw new Error("Không tìm thấy bộ lọc");
    mutated = true;
    message = `🗑️ Đã xóa bộ lọc #${target}`;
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

    // 1. Visual Telegram Mini App UI
    if (url.pathname === "/app" && request.method === "GET") {
      return new Response(renderMiniAppHtml(env), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    // 2. Mini App authenticated APIs
    if (url.pathname === "/api/state" && request.method === "GET") {
      const auth = await verifyWebAppInitData(request.headers.get("X-Telegram-Init-Data"), env);
      if (!auth.ok) return Response.json({ ok: false, error: auth.reason }, { status: 403 });
      const state = await gistLoad(env);
      return Response.json({ ok: true, state, tasks: TASKS, rewards: REWARDS, presets: PRESETS });
    }

    if (url.pathname === "/api/action" && request.method === "POST") {
      const auth = await verifyWebAppInitData(request.headers.get("X-Telegram-Init-Data"), env);
      if (!auth.ok) return Response.json({ ok: false, error: auth.reason }, { status: 403 });
      try {
        const body = await request.json();
        const result = await handleApiAction(env, body);
        return Response.json(result);
      } catch (err) {
        return Response.json({ ok: false, error: err.message }, { status: 400 });
      }
    }

    // 3. One-time setup: Webhook + Commands + Direct Mini App Menu Button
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

    // 4. Telegram Webhook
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
