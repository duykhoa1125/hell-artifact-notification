/**
 * Cloudflare Worker: Hell Event Scheduler + Interactive Telegram UI (Inline Keyboard)
 *
 * Copy-paste this file into Cloudflare Dashboard -> Workers & Pages ->
 * hell-artifact-scheduler -> Edit code -> Deploy.
 *
 * Required Secrets / Variables (Settings -> Variables and Secrets):
 *   - GITHUB_TOKEN or GH_TOKEN : GitHub PAT with Actions: Read & Write (for workflow_dispatch)
 *   - GITHUB_REPO         : "duykhoa1125/hell-artifact-notification" (or GITHUB_OWNER + GITHUB_REPO)
 *   - GIST_TOKEN          : GitHub PAT with Gists: Read & Write
 *   - GIST_ID             : Secret Gist ID containing hell_bot_state.json
 *   - TELEGRAM_BOT_TOKEN  : Telegram Bot Token from @BotFather
 *   - TELEGRAM_CHAT_ID    : Your personal Telegram chat_id (numeric ID)
 *   - WEBHOOK_SECRET      : Random secret string (used for Telegram Webhook & /setup)
 */

const GIST_FILENAME = "hell_bot_state.json";
const MAX_RULES = 30;
const MAX_NOTIFIED_HISTORY = 100;

const BOT_COMMANDS = [
  { command: "menu", description: "🎮 Mở bảng điều khiển giao diện nút bấm" },
  { command: "test", description: "🧪 Kiểm tra bài #Hell gần nhất trên kênh gốc" },
  { command: "filters", description: "📋 Xem nhanh danh sách bộ lọc đang cài" },
  { command: "pause", description: "⏸️ Tạm dừng toàn bộ thông báo Hell" },
  { command: "resume", description: "▶️ Bật lại thông báo Hell" },
  { command: "help", description: "❓ Hướng dẫn sử dụng nhanh" },
];

const TASKS = [
  { code: "research", short: "Nghiên cứu", name: "Nghiên cứu (Research)", aliases: ["nghiencuu", "nc", "res", "b01"] },
  { code: "merging", short: "Ghép Khế Ước", name: "Ghép Khế Ước (Merging Pacts)", aliases: ["pact", "pacts", "ghep", "tinhlinh", "merge", "b02"] },
  { code: "training", short: "Luyện lính", name: "Luyện lính (Training)", aliases: ["train", "linh", "luyenlinh", "luyen", "b03"] },
  { code: "labyrinth", short: "Mê cung", name: "Mê cung (Labyrinth)", aliases: ["lab", "mecung", "b04"] },
  { code: "tycoon", short: "Tycoon", name: "Trùm Vương Quốc (Tycoon)", aliases: ["trum", "tyc", "b05"] },
  { code: "artifact", short: "Cổ vật", name: "Cổ vật (Artifact)", aliases: ["covat", "art", "cv", "b06"] },
  { code: "hunt", short: "Săn quái", name: "Săn quái (Monster Hunt)", aliases: ["monster", "monster_hunt", "sanquai", "quai", "b07"] },
];

const REWARDS = [
  // Priority (indices 0..12)
  { code: "watcher", short: "Watcher", name: "Huy hiệu Watcher", group: "priority", hashtag: "#Watcher", aliases: ["nguoigiamho", "r11"] },
  { code: "chaos_dragon", short: "Chaos Dragon", name: "Huy hiệu Chaos Dragon", group: "priority", hashtag: "#ChaosDragon", aliases: ["chaos", "dragon", "rong", "r23"] },
  { code: "brilliant_orb", short: "Ngọc Rực Rỡ", name: "Ngọc Tài Năng Rực Rỡ", group: "priority", hashtag: "#BrilliantOrb", aliases: ["brilliant", "ngocvang", "borb", "r20"] },
  { code: "chaos_core", short: "Lõi Hỗn Mang", name: "Lõi Hỗn Mang (Chaos Core)", group: "priority", hashtag: "#ChaosCore", aliases: ["core", "loi", "r26"] },
  { code: "bright_orb", short: "Ngọc Sáng", name: "Ngọc Tài Năng Sáng", group: "priority", hashtag: null, aliases: ["bright", "ngocxanh", "r12"] },
  { code: "talent_orb", short: "Ngọc thường", name: "Ngọc Tài Năng thường", group: "priority", hashtag: null, aliases: ["orb", "ngocth", "r01"] },
  { code: "artifact_coin", short: "Xu Cổ Vật", name: "Xu Cổ Vật đỏ", group: "priority", hashtag: null, aliases: ["xucovat", "rcoin", "r14"] },
  { code: "artifact_book", short: "Sách Cổ Vật", name: "Sách Cổ Vật", group: "priority", hashtag: null, aliases: ["sachcovat", "abook", "r24"] },
  { code: "artifact_brush", short: "Chổi Cổ Vật", name: "Chổi Cổ Vật", group: "priority", hashtag: null, aliases: ["choi", "brush", "r25"] },
  { code: "lucky_token", short: "Xu May Mắn", name: "Xu May Mắn (Tycoon)", group: "priority", hashtag: null, aliases: ["token", "xumayman", "r07"] },
  { code: "holy_star", short: "Sao Thánh", name: "Sao Thánh (Mê cung)", group: "priority", hashtag: null, aliases: ["star", "saothanh", "r09"] },
  { code: "exp_elixir", short: "Bình EXP", name: "Bình EXP Tinh Linh", group: "priority", hashtag: null, aliases: ["exp", "elixir", "r06"] },
  { code: "jewel_chest", short: "Rương Ngọc", name: "Rương Ngọc (Jewel)", group: "priority", hashtag: null, aliases: ["jewel", "ruongngoc", "r22"] },
  // Monster chests (indices 13..25)
  { code: "chest_r02", short: "Rương R02", name: "Rương R02 (đầu lâu lửa)", group: "chest", hashtag: null, aliases: ["r02"] },
  { code: "chest_r03", short: "Rương R03", name: "Rương R03 (hộp quà)", group: "chest", hashtag: null, aliases: ["r03"] },
  { code: "gargantua_chest", short: "Rương Gargantua", name: "Rương Gargantua", group: "chest", hashtag: null, aliases: ["gargantua", "chest_r04", "r04"] },
  { code: "gryphon_chest", short: "Rương Gryphon", name: "Rương Gryphon", group: "chest", hashtag: null, aliases: ["gryphon", "chest_r05", "r05"] },
  { code: "chest_r08", short: "Rương R08", name: "Rương R08 (tím sừng cam)", group: "chest", hashtag: null, aliases: ["r08"] },
  { code: "chest_r10", short: "Rương R10", name: "Rương R10 (vỏ hồng)", group: "chest", hashtag: null, aliases: ["r10"] },
  { code: "chest_r13", short: "Rương R13", name: "Rương R13 (hoa lá)", group: "chest", hashtag: null, aliases: ["r13"] },
  { code: "chest_r15", short: "Rương R15", name: "Rương R15 (cầu vàng)", group: "chest", hashtag: null, aliases: ["r15"] },
  { code: "chest_r16", short: "Rương R16", name: "Rương R16 (gai xương)", group: "chest", hashtag: null, aliases: ["r16"] },
  { code: "jade_wyrm_chest", short: "Rương Jade Wyrm", name: "Rương Jade Wyrm", group: "chest", hashtag: null, aliases: ["jade", "wyrm", "chest_r17", "r17"] },
  { code: "frostwing_chest", short: "Rương Frostwing", name: "Rương Frostwing", group: "chest", hashtag: null, aliases: ["frostwing", "frost", "chest_r18", "r18"] },
  { code: "saberfang_chest", short: "Rương Saberfang", name: "Rương Saberfang", group: "chest", hashtag: null, aliases: ["saberfang", "saber", "chest_r19", "r19"] },
  { code: "chest_r21", short: "Rương R21", name: "Rương R21 (xương bạc)", group: "chest", hashtag: null, aliases: ["r21"] },
];

const PRESETS = [
  { id: "p0", label: "🏺 Cổ vật (mọi thưởng)", expr: "artifact" },
  { id: "p1", label: "🗿 Watcher (mọi nhiệm vụ)", expr: "watcher" },
  { id: "p2", label: "🗿 Watcher (trừ Mê cung & Săn quái)", expr: "watcher -labyrinth -hunt" },
  { id: "p3", label: "📚 Nghiên cứu / Ghép + Watcher", expr: "research|merging + watcher" },
  { id: "p4", label: "🐉 Chaos Dragon (mọi nhiệm vụ)", expr: "chaos_dragon" },
  { id: "p5", label: "🔥 Ngọc Rực Rỡ (Brilliant Orb)", expr: "brilliant_orb" },
  { id: "p6", label: "💎 Lõi Hỗn Mang (Chaos Core)", expr: "chaos_core" },
  { id: "p7", label: "🍀 Tycoon + Watcher / Chaos Dragon", expr: "tycoon + watcher|chaos_dragon" },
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
    if (group.includes("*")) {
      parts.push("Mọi sự kiện");
    } else {
      parts.push(group.map(shortName).join(" hoặc "));
    }
  }
  let text = parts.join(" + ");
  if (rule.exclude && rule.exclude.length) {
    text += ` (trừ ${rule.exclude.map(shortName).join(", ")})`;
  }
  return text || rule.expr;
}

// ---------------------------------------------------------------------------
// Compact Bitmask Encoding for Zero-Latency Interactive Rule Builder
// Format: 11 hex chars = tInc(2) + tExc(2) + rInc(7)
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
    throw new Error(`Mã không hợp lệ: ${invalid.join(", ")}. Mở /menu để chọn bằng nút bấm.`);
  }
  if (!include.length && exclude.length) include.push(["*"]);
  if (!include.length) throw new Error("Cần ít nhất 1 điều kiện lọc.");

  let canonical = include.map((g) => g.join("|")).join(" + ");
  if (exclude.length) canonical += " " + exclude.map((c) => `-${c}`).join(" ");
  return { expr: canonical, include, exclude };
}

function addRuleToState(state, parsed) {
  if (state.rules.length >= MAX_RULES) {
    return { added: false, toast: `⚠️ Đã đạt tối đa ${MAX_RULES} bộ lọc.` };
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
// Interactive UI Views (HTML + Inline Keyboard)
// ---------------------------------------------------------------------------

function chunkButtons(buttons, perRow = 2) {
  const rows = [];
  for (let i = 0; i < buttons.length; i += perRow) {
    rows.push(buttons.slice(i, i + perRow));
  }
  return rows;
}

function renderHomeView(state) {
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
    lines.push("<i>(Chưa có bộ lọc nào — bấm ➕ Tạo bộ lọc mới bên dưới)</i>");
  } else {
    for (const r of state.rules) {
      const icon = r.enabled ? "✅" : "⬜";
      lines.push(`${icon} <b>#${r.id}.</b> ${escHtml(describeRuleHuman(r))}`);
    }
  }

  const pauseBtn = state.paused
    ? { text: "▶️ Bật lại bot", callback_data: "m:pause" }
    : { text: "⏸️ Tạm dừng bot", callback_data: "m:pause" };

  const keyboard = [
    [
      { text: "➕ Tạo bộ lọc mới", callback_data: "b:t:00000000000" },
      { text: "⚡ Mẫu phổ biến", callback_data: "m:presets" },
    ],
    [
      { text: "⚙️ Bật/Tắt & Xóa", callback_data: "m:manage" },
      pauseBtn,
    ],
    [
      { text: "🧪 Test #Hell gần nhất", callback_data: "m:test" },
      { text: "🔄 Làm mới", callback_data: "m:home" },
    ],
    [
      { text: "❓ Hướng dẫn nhanh", callback_data: "m:help" },
    ],
  ];

  return { text: lines.join("\n"), reply_markup: { inline_keyboard: keyboard } };
}

function renderPresetsView(state) {
  const existingExprs = new Set(state.rules.filter((r) => r.enabled).map((r) => r.expr));
  const lines = [
    "⚡ <b>MẪU BỘ LỌC PHỔ BIẾN (1 CHẠM)</b>",
    "━━━━━━━━━━━━━━━━━━━━",
    "Chạm vào mẫu bên dưới để thêm ngay vào danh sách lọc của bạn:",
  ];

  const keyboard = PRESETS.map((p) => {
    const active = existingExprs.has(p.expr);
    return [{
      text: active ? `✅ ${p.label}` : p.label,
      callback_data: `p:${p.id}`,
    }];
  });

  keyboard.push([
    { text: "🛠️ Tự chọn chi tiết", callback_data: "b:t:00000000000" },
    { text: "⬅️ Quay lại", callback_data: "m:home" },
  ]);

  return { text: lines.join("\n"), reply_markup: { inline_keyboard: keyboard } };
}

function renderManageView(state) {
  const lines = [
    "⚙️ <b>QUẢN LÝ BỘ LỌC</b>",
    "━━━━━━━━━━━━━━━━━━━━",
    "• Bấm vào <b>tên bộ lọc</b> để Bật (✅) / Tắt (⬜)",
    "• Bấm nút <b>🗑️</b> bên cạnh để xóa bộ lọc đó",
  ];

  const keyboard = [];
  if (!state.rules.length) {
    lines.push("\n<i>(Danh sách bộ lọc đang trống)</i>");
  } else {
    for (const r of state.rules) {
      const icon = r.enabled ? "✅" : "⬜";
      const label = describeRuleHuman(r);
      const shortLabel = label.length > 26 ? label.slice(0, 25) + "…" : label;
      keyboard.push([
        { text: `${icon} #${r.id} ${shortLabel}`, callback_data: `r:tog:${r.id}` },
        { text: "🗑️ Xóa", callback_data: `r:del:${r.id}` },
      ]);
    }
  }

  keyboard.push([
    { text: "➕ Tạo mới", callback_data: "b:t:00000000000" },
    { text: "🔄 Mặc định (Cổ vật)", callback_data: "r:reset" },
  ]);
  keyboard.push([
    { text: "⬅️ Quay lại trang chính", callback_data: "m:home" },
  ]);

  return { text: lines.join("\n"), reply_markup: { inline_keyboard: keyboard } };
}

function renderBuilderView(tab, hex) {
  const draft = decodeDraft(hex);
  const incTasks = TASKS.filter((_, i) => (draft.tInc >> i) & 1);
  const excTasks = TASKS.filter((_, i) => (draft.tExc >> i) & 1);
  const incRewards = REWARDS.filter((_, i) => (draft.rInc >> i) & 1);
  const preview = draftToRule(draft);

  const tabTitles = {
    t: "Chọn NHIỆM VỤ muốn nhận (để trống = mọi nhiệm vụ)",
    p: "Chọn PHẦN THƯỞNG ƯU TIÊN (để trống = mọi phần thưởng)",
    c: "Chọn RƯƠNG QUÁI cụ thể (tùy chọn)",
    x: "Chọn NHIỆM VỤ MUỐN LOẠI TRỪ (tùy chọn)",
  };

  const lines = [
    "🛠️ <b>TẠO BỘ LỌC MỚI</b>",
    "━━━━━━━━━━━━━━━━━━━━",
    `🎯 <b>Nhiệm vụ:</b> ${incTasks.length ? escHtml(incTasks.map((x) => x.short).join(" | ")) : "<i>Mọi nhiệm vụ</i>"}`,
    `🎁 <b>Phần thưởng:</b> ${incRewards.length ? escHtml(incRewards.map((x) => x.short).join(" | ")) : "<i>Mọi phần thưởng</i>"}`,
    `🚫 <b>Loại trừ:</b> ${excTasks.length ? escHtml(excTasks.map((x) => x.short).join(", ")) : "<i>Không</i>"}`,
    preview
      ? `📝 <b>Mã rule:</b> <code>${escHtml(preview.expr)}</code>`
      : "📝 <i>Hãy tích chọn ít nhất 1 mục bên dưới...</i>",
    "",
    `👉 <b>${tabTitles[tab] || tabTitles.t}</b>`,
  ];

  // Build item toggle grid for current tab
  const itemButtons = [];
  if (tab === "t") {
    TASKS.forEach((t, i) => {
      const checked = ((draft.tInc >> i) & 1) === 1;
      const nextHex = encodeDraft(draft.tInc ^ (1 << i), draft.tExc & ~(1 << i), draft.rInc);
      itemButtons.push({
        text: `${checked ? "✅" : "⬜"} ${t.short}`,
        callback_data: `b:t:${nextHex}`,
      });
    });
  } else if (tab === "x") {
    TASKS.forEach((t, i) => {
      const checked = ((draft.tExc >> i) & 1) === 1;
      const nextHex = encodeDraft(draft.tInc & ~(1 << i), draft.tExc ^ (1 << i), draft.rInc);
      itemButtons.push({
        text: `${checked ? "🚫" : "⬜"} ${t.short}`,
        callback_data: `b:x:${nextHex}`,
      });
    });
  } else if (tab === "p") {
    REWARDS.forEach((r, i) => {
      if (r.group !== "priority") return;
      const checked = ((draft.rInc >> i) & 1) === 1;
      const nextHex = encodeDraft(draft.tInc, draft.tExc, draft.rInc ^ (1 << i));
      itemButtons.push({
        text: `${checked ? "✅" : "⬜"} ${r.short}`,
        callback_data: `b:p:${nextHex}`,
      });
    });
  } else if (tab === "c") {
    REWARDS.forEach((r, i) => {
      if (r.group !== "chest") return;
      const checked = ((draft.rInc >> i) & 1) === 1;
      const nextHex = encodeDraft(draft.tInc, draft.tExc, draft.rInc ^ (1 << i));
      itemButtons.push({
        text: `${checked ? "✅" : "⬜"} ${r.short}`,
        callback_data: `b:c:${nextHex}`,
      });
    });
  }

  const keyboard = chunkButtons(itemButtons, 2);

  // Tab switcher bar
  keyboard.push([
    { text: `${tab === "t" ? "▪ " : ""}🎯 Nhiệm vụ`, callback_data: `b:t:${hex}` },
    { text: `${tab === "p" ? "▪ " : ""}🎁 Thưởng`, callback_data: `b:p:${hex}` },
  ]);
  keyboard.push([
    { text: `${tab === "c" ? "▪ " : ""}📦 Rương quái`, callback_data: `b:c:${hex}` },
    { text: `${tab === "x" ? "▪ " : ""}🚫 Loại trừ`, callback_data: `b:x:${hex}` },
  ]);

  // Action bar
  const saveBtn = preview
    ? { text: "💾 Lưu bộ lọc này", callback_data: `bs:${hex}` }
    : { text: "💾 (Chọn ít nhất 1 mục)", callback_data: "noop" };

  keyboard.push([
    saveBtn,
    { text: "🧹 Chọn lại", callback_data: `b:${tab}:00000000000` },
  ]);
  keyboard.push([
    { text: "⬅️ Quay lại trang chính", callback_data: "m:home" },
  ]);

  return { text: lines.join("\n"), reply_markup: { inline_keyboard: keyboard } };
}

function renderHelpView() {
  const text = [
    "❓ <b>HƯỚNG DẪN SỬ DỤNG NHANH</b>",
    "━━━━━━━━━━━━━━━━━━━━",
    "1️⃣ Chỉ cần gõ <b>/menu</b> (hoặc bấm nút <b>Menu</b> góc trái) để mở bảng điều khiển.",
    "2️⃣ Bấm <b>⚡ Mẫu phổ biến</b> để thêm nhanh 1 chạm, hoặc <b>➕ Tạo bộ lọc mới</b> để tự tích chọn Nhiệm vụ / Phần thưởng / Loại trừ.",
    "3️⃣ Bot tự động kiểm tra kênh <code>t.me/LMEvents</code> mỗi 15 phút (qua Cloudflare Cron). Nếu bài <code>#Hell</code> khớp <b>bất kỳ</b> bộ lọc nào đang bật (✅) → gửi ảnh kèm nút mở sự kiện ngay!",
    "",
    "💡 <b>Cách hoạt động của 1 bộ lọc:</b>",
    "• Tích nhiều mục trong <b>cùng nhóm</b> = <b>HOẶC</b> (vd: Nghiên cứu <i>hoặc</i> Ghép Khế Ước).",
    "• Tích ở <b>cả Nhiệm vụ và Phần thưởng</b> = <b>VÀ</b> (phải có cả hai mới báo).",
    "• Tích ở <b>Loại trừ</b> = bỏ qua nếu có nhiệm vụ đó.",
    "",
    "⌨️ <i>Vẫn hỗ trợ gõ tay nhanh nếu thích:</i> <code>/add research|merging + watcher -hunt</code>",
  ].join("\n");

  return {
    text,
    reply_markup: {
      inline_keyboard: [[{ text: "⬅️ Quay lại bảng điều khiển", callback_data: "m:home" }]],
    },
  };
}

// ---------------------------------------------------------------------------
// External API Helpers (GitHub Gist, GitHub Actions, Telegram Bot API)
// ---------------------------------------------------------------------------

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function gistLoad(env) {
  const resp = await fetch(`https://api.github.com/gists/${env.GIST_ID}`, {
    headers: {
      Authorization: `Bearer ${env.GIST_TOKEN}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "hell-event-worker/2.1",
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
      "User-Agent": "hell-event-worker/2.1",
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
    // Ignore benign "message is not modified" error on double-clicks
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
        "User-Agent": "hell-event-worker/2.1",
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
// Handlers: Slash Commands & Inline Keyboard Callbacks
// ---------------------------------------------------------------------------

async function handleTextCommand(env, text) {
  const trimmed = (text || "").trim();
  if (!trimmed.startsWith("/")) return;

  const firstSpace = trimmed.search(/\s/);
  const rawCmd = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
  const cmd = rawCmd.split("@")[0].toLowerCase();
  const arg = firstSpace === -1 ? "" : trimmed.slice(firstSpace + 1).trim();

  if (cmd === "/menu" || cmd === "/start" || cmd === "/filters" || cmd === "/list" || cmd === "/status") {
    const state = await gistLoad(env);
    await tgSendView(env, renderHomeView(state));
    return;
  }

  if (cmd === "/help") {
    await tgSendView(env, renderHelpView());
    return;
  }

  if (cmd === "/catalog") {
    const tab = arg.toLowerCase().includes("chest") ? "c" : "t";
    await tgSendView(env, renderBuilderView(tab, "00000000000"));
    return;
  }

  if (cmd === "/test") {
    await tgCall(env, "sendMessage", {
      chat_id: env.TELEGRAM_CHAT_ID,
      text: "🧪 Đang chạy kiểm tra bài #Hell gần nhất trên GitHub Actions (~20–30 giây)...",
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
    if (!/^\d+$/.test(arg)) {
      await tgSendView(env, renderManageView(state));
      return;
    }
    const target = Number(arg);
    const before = state.rules.length;
    state.rules = state.rules.filter((r) => r.id !== target);
    mutated = state.rules.length !== before;
    notice = mutated ? `🗑️ Đã xóa bộ lọc #${target}` : `❌ Không tìm thấy bộ lọc #${target}`;
  } else if (cmd === "/on" || cmd === "/off") {
    if (!/^\d+$/.test(arg)) {
      await tgSendView(env, renderManageView(state));
      return;
    }
    const rule = state.rules.find((r) => r.id === Number(arg));
    if (rule) {
      rule.enabled = cmd === "/on";
      mutated = true;
      notice = `✅ Đã ${rule.enabled ? "bật" : "tắt"} bộ lọc #${rule.id}`;
    } else {
      notice = `❌ Không tìm thấy bộ lọc #${arg}`;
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
  } else {
    await tgSendView(env, renderHomeView(state));
    return;
  }

  if (mutated) await gistSave(env, state);
  const view = renderHomeView(state);
  if (notice) view.text = `${escHtml(notice)}\n\n${view.text}`;
  await tgSendView(env, view);
}

async function handleCallback(env, cb) {
  const cbId = cb.id;
  const msgId = cb.message?.message_id;
  const data = cb.data || "";

  if (!msgId) {
    await tgAnswerCallback(env, cbId);
    return;
  }

  if (data === "noop") {
    await tgAnswerCallback(env, cbId, "Hãy tích chọn ít nhất 1 mục trước khi lưu");
    return;
  }

  // Zero-Gist-latency interactive Rule Builder navigation & toggles
  if (data.startsWith("b:")) {
    const [, tab, hex] = data.split(":");
    await tgAnswerCallback(env, cbId);
    await tgEditView(env, msgId, renderBuilderView(tab || "t", hex || "00000000000"));
    return;
  }

  // Save draft rule from Builder to Gist
  if (data.startsWith("bs:")) {
    const hex = data.slice(3);
    const parsed = draftToRule(decodeDraft(hex));
    if (!parsed) {
      await tgAnswerCallback(env, cbId, "Hãy chọn ít nhất 1 nhiệm vụ hoặc phần thưởng");
      return;
    }
    const state = await gistLoad(env);
    const res = addRuleToState(state, parsed);
    if (res.mutated) await gistSave(env, state);
    await tgAnswerCallback(env, cbId, res.toast);
    await tgEditView(env, msgId, renderHomeView(state));
    return;
  }

  // One-tap preset rule
  if (data.startsWith("p:")) {
    const pid = data.slice(2);
    const preset = PRESETS.find((x) => x.id === pid);
    if (!preset) {
      await tgAnswerCallback(env, cbId, "Mẫu không tồn tại");
      return;
    }
    const state = await gistLoad(env);
    const parsed = parseRuleExpr(preset.expr);
    const res = addRuleToState(state, parsed);
    if (res.mutated) await gistSave(env, state);
    await tgAnswerCallback(env, cbId, res.toast);
    await tgEditView(env, msgId, renderPresetsView(state));
    return;
  }

  // Main menu actions
  if (data === "m:home") {
    const state = await gistLoad(env);
    await tgAnswerCallback(env, cbId, "Đã cập nhật");
    await tgEditView(env, msgId, renderHomeView(state));
    return;
  }
  if (data === "m:presets") {
    const state = await gistLoad(env);
    await tgAnswerCallback(env, cbId);
    await tgEditView(env, msgId, renderPresetsView(state));
    return;
  }
  if (data === "m:manage") {
    const state = await gistLoad(env);
    await tgAnswerCallback(env, cbId);
    await tgEditView(env, msgId, renderManageView(state));
    return;
  }
  if (data === "m:help") {
    await tgAnswerCallback(env, cbId);
    await tgEditView(env, msgId, renderHelpView());
    return;
  }
  if (data === "m:pause") {
    const state = await gistLoad(env);
    state.paused = !state.paused;
    await gistSave(env, state);
    await tgAnswerCallback(env, cbId, state.paused ? "⏸️ Đã tạm dừng bot" : "▶️ Đã bật lại bot");
    await tgEditView(env, msgId, renderHomeView(state));
    return;
  }
  if (data === "m:test") {
    await tgAnswerCallback(env, cbId, "🧪 Đang kiểm tra #Hell gần nhất (~25s)...");
    await triggerGitHubWorkflow(env, "test-live");
    return;
  }

  // Manage screen rule actions
  if (data.startsWith("r:tog:")) {
    const target = Number(data.slice(6));
    const state = await gistLoad(env);
    const rule = state.rules.find((r) => r.id === target);
    if (rule) {
      rule.enabled = !rule.enabled;
      await gistSave(env, state);
      await tgAnswerCallback(env, cbId, rule.enabled ? `✅ Đã bật #${target}` : `⬜ Đã tắt #${target}`);
    } else {
      await tgAnswerCallback(env, cbId, "Không tìm thấy rule");
    }
    await tgEditView(env, msgId, renderManageView(state));
    return;
  }

  if (data.startsWith("r:del:")) {
    const target = Number(data.slice(6));
    const state = await gistLoad(env);
    state.rules = state.rules.filter((r) => r.id !== target);
    await gistSave(env, state);
    await tgAnswerCallback(env, cbId, `🗑️ Đã xóa bộ lọc #${target}`);
    await tgEditView(env, msgId, renderManageView(state));
    return;
  }

  if (data === "r:reset") {
    const state = await gistLoad(env);
    state.rules = defaultState().rules;
    state.paused = false;
    await gistSave(env, state);
    await tgAnswerCallback(env, cbId, "🔄 Đã khôi phục mặc định (Cổ vật)");
    await tgEditView(env, msgId, renderManageView(state));
    return;
  }

  await tgAnswerCallback(env, cbId);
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

    // One-time setup endpoint: registers Telegram Webhook (messages + button clicks) & Menu
    if (url.pathname === "/setup" && request.method === "POST") {
      const provided = request.headers.get("X-Setup-Secret") || "";
      if (!env.WEBHOOK_SECRET || !timingSafeEqual(provided, env.WEBHOOK_SECRET)) {
        return new Response("Forbidden", { status: 403 });
      }
      const webhookUrl = `${url.origin}/webhook`;
      await tgCall(env, "setWebhook", {
        url: webhookUrl,
        secret_token: env.WEBHOOK_SECRET,
        allowed_updates: ["message", "callback_query"],
        drop_pending_updates: false,
      });
      await tgCall(env, "setMyCommands", { commands: BOT_COMMANDS });
      return Response.json({
        ok: true,
        webhook: webhookUrl,
        commands: BOT_COMMANDS.length,
        allowed_updates: ["message", "callback_query"],
      });
    }

    // Telegram Webhook endpoint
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

      // 1. Inline Keyboard button clicks
      const cb = update?.callback_query;
      if (cb) {
        const chatId = cb.message?.chat?.id ?? cb.from?.id;
        if (String(chatId) === String(env.TELEGRAM_CHAT_ID)) {
          ctx.waitUntil(
            handleCallback(env, cb).catch((err) => {
              console.error("Callback error:", err.message);
              return tgAnswerCallback(env, cb.id, `⚠️ Lỗi: ${err.message}`);
            })
          );
        }
        return new Response("ok", { status: 200 });
      }

      // 2. Text '/' commands
      const msg = update?.message;
      if (msg && String(msg.chat?.id) === String(env.TELEGRAM_CHAT_ID) && typeof msg.text === "string") {
        ctx.waitUntil(
          handleTextCommand(env, msg.text).catch((err) => {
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
