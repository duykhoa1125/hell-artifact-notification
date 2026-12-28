/**
 * Cloudflare Worker: Hell Event Scheduler + Instant Telegram '/' Command Webhook
 *
 * Copy-paste this file into Cloudflare Dashboard -> Workers & Pages ->
 * hell-artifact-scheduler -> Edit code -> Deploy.
 *
 * Required Secrets / Variables (Settings -> Variables and Secrets):
 *   - GITHUB_TOKEN        : GitHub PAT with Actions: Read & Write (for workflow_dispatch)
 *   - GITHUB_REPO         : "duykhoa1125/hell-artifact-notification" (or set GITHUB_OWNER + GITHUB_REPO)
 *   - GIST_TOKEN          : GitHub PAT with Gists: Read & Write
 *   - GIST_ID             : Secret Gist ID containing hell_bot_state.json
 *   - TELEGRAM_BOT_TOKEN  : Telegram Bot Token from @BotFather
 *   - TELEGRAM_CHAT_ID    : Your personal Telegram chat_id
 *   - WEBHOOK_SECRET      : Random secret string (e.g. 32 alphanumeric chars)
 *
 * Optional Variables:
 *   - GITHUB_WORKFLOW     : Workflow filename (default: "hell.yml")
 *   - GITHUB_REF          : Branch name (default: "main")
 */

const GIST_FILENAME = "hell_bot_state.json";
const MAX_RULES = 30;
const MAX_NOTIFIED_HISTORY = 100;

const BOT_COMMANDS = [
  { command: "filters", description: "Xem các rule lọc đang cài" },
  { command: "catalog", description: "Xem mã nhiệm vụ & phần thưởng ưu tiên" },
  { command: "add", description: "Thêm rule lọc (vd: /add research + watcher)" },
  { command: "del", description: "Xóa rule theo số thứ tự (vd: /del 2)" },
  { command: "on", description: "Bật lại 1 rule theo số thứ tự" },
  { command: "off", description: "Tắt tạm 1 rule theo số thứ tự" },
  { command: "pause", description: "Tạm dừng toàn bộ thông báo Hell" },
  { command: "resume", description: "Bật lại thông báo Hell" },
  { command: "test", description: "Thử nhận diện bài #Hell gần nhất" },
  { command: "status", description: "Xem trạng thái hoạt động của bot" },
  { command: "reset", description: "Khôi phục về rule mặc định (artifact)" },
  { command: "help", description: "Xem hướng dẫn chi tiết & ví dụ" },
];

const TASKS = [
  { code: "research", name: "Nghiên cứu (Research)", aliases: ["nghiencuu", "nc", "res", "b01"] },
  { code: "merging", name: "Ghép Khế Ước (Merging Pacts)", aliases: ["pact", "pacts", "ghep", "tinhlinh", "merge", "b02"] },
  { code: "training", name: "Luyện lính (Training)", aliases: ["train", "linh", "luyenlinh", "luyen", "b03"] },
  { code: "labyrinth", name: "Mê cung (Labyrinth)", aliases: ["lab", "mecung", "b04"] },
  { code: "tycoon", name: "Trùm Vương Quốc (Tycoon)", aliases: ["trum", "tyc", "b05"] },
  { code: "artifact", name: "Cổ vật (Artifact)", aliases: ["covat", "art", "cv", "b06"] },
  { code: "hunt", name: "Săn quái (Monster Hunt)", aliases: ["monster", "monster_hunt", "sanquai", "quai", "b07"] },
];

const REWARDS = [
  // Priority (13)
  { code: "watcher", name: "Huy hiệu Watcher", group: "priority", hashtag: "#Watcher", aliases: ["nguoigiamho", "r11"] },
  { code: "chaos_dragon", name: "Huy hiệu Chaos Dragon", group: "priority", hashtag: "#ChaosDragon", aliases: ["chaos", "dragon", "rong", "r23"] },
  { code: "brilliant_orb", name: "Ngọc Tài Năng Rực Rỡ (Brilliant Orb)", group: "priority", hashtag: "#BrilliantOrb", aliases: ["brilliant", "ngocvang", "borb", "r20"] },
  { code: "chaos_core", name: "Lõi Hỗn Mang (Chaos Core)", group: "priority", hashtag: "#ChaosCore", aliases: ["core", "loi", "r26"] },
  { code: "bright_orb", name: "Ngọc Tài Năng Sáng (Bright Orb)", group: "priority", hashtag: null, aliases: ["bright", "ngocxanh", "r12"] },
  { code: "talent_orb", name: "Ngọc Tài Năng thường (Talent Orb)", group: "priority", hashtag: null, aliases: ["orb", "ngocth", "r01"] },
  { code: "artifact_coin", name: "Xu Cổ Vật đỏ (Artifact Coin)", group: "priority", hashtag: null, aliases: ["xucovat", "rcoin", "r14"] },
  { code: "artifact_book", name: "Sách Cổ Vật (Artifact Book)", group: "priority", hashtag: null, aliases: ["sachcovat", "abook", "r24"] },
  { code: "artifact_brush", name: "Chổi Cổ Vật (Artifact Brush)", group: "priority", hashtag: null, aliases: ["choi", "brush", "r25"] },
  { code: "lucky_token", name: "Xu May Mắn (Lucky Token)", group: "priority", hashtag: null, aliases: ["token", "xumayman", "r07"] },
  { code: "holy_star", name: "Sao Thánh (Holy Star)", group: "priority", hashtag: null, aliases: ["star", "saothanh", "r09"] },
  { code: "exp_elixir", name: "Bình EXP Tinh Linh", group: "priority", hashtag: null, aliases: ["exp", "elixir", "r06"] },
  { code: "jewel_chest", name: "Rương Ngọc (Jewel Chest)", group: "priority", hashtag: null, aliases: ["jewel", "ruongngoc", "r22"] },
  // Monster chests (13)
  { code: "chest_r02", name: "Rương Quái R02 (đầu lâu lửa)", group: "chest", hashtag: null, aliases: ["r02"] },
  { code: "chest_r03", name: "Rương Quái R03 (hộp quà sừng xanh)", group: "chest", hashtag: null, aliases: ["r03"] },
  { code: "gargantua_chest", name: "Rương Gargantua (mắt vàng)", group: "chest", hashtag: null, aliases: ["gargantua", "chest_r04", "r04"] },
  { code: "gryphon_chest", name: "Rương Gryphon (chim ưng)", group: "chest", hashtag: null, aliases: ["gryphon", "chest_r05", "r05"] },
  { code: "chest_r08", name: "Rương Quái R08 (tím sừng cam)", group: "chest", hashtag: null, aliases: ["r08"] },
  { code: "chest_r10", name: "Rương Quái R10 (vỏ hồng tím)", group: "chest", hashtag: null, aliases: ["r10"] },
  { code: "chest_r13", name: "Rương Quái R13 (hoa lá xanh)", group: "chest", hashtag: null, aliases: ["r13"] },
  { code: "chest_r15", name: "Rương Quái R15 (cầu vàng)", group: "chest", hashtag: null, aliases: ["r15"] },
  { code: "chest_r16", name: "Rương Quái R16 (gai xương đỉnh tím)", group: "chest", hashtag: null, aliases: ["r16"] },
  { code: "jade_wyrm_chest", name: "Rương Jade Wyrm (đá xanh ngọc)", group: "chest", hashtag: null, aliases: ["jade", "wyrm", "chest_r17", "r17"] },
  { code: "frostwing_chest", name: "Rương Frostwing (băng xanh)", group: "chest", hashtag: null, aliases: ["frostwing", "frost", "chest_r18", "r18"] },
  { code: "saberfang_chest", name: "Rương Saberfang (lông vàng)", group: "chest", hashtag: null, aliases: ["saberfang", "saber", "chest_r19", "r19"] },
  { code: "chest_r21", name: "Rương Quái R21 (xương bạc sừng đỏ)", group: "chest", hashtag: null, aliases: ["r21"] },
];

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

function resolveToken(raw) {
  const key = (raw || "").trim().toLowerCase();
  if (!key) return null;
  return ALIAS_MAP.get(key) || ALIAS_MAP.get(key.replace(/^#/, "")) || null;
}

function defaultState() {
  return {
    version: 2,
    commands_version: 1,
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
    commands_version: Number(raw.commands_version || 1),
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
    throw new Error(`Mã không hợp lệ: ${invalid.join(", ")}. Gõ /catalog để xem danh sách mã.`);
  }
  if (!include.length && exclude.length) include.push(["*"]);
  if (!include.length) throw new Error("Cần ít nhất 1 điều kiện lọc.");

  let canonical = include.map((g) => g.join("|")).join(" + ");
  if (exclude.length) canonical += " " + exclude.map((c) => `-${c}`).join(" ");
  return { expr: canonical, include, exclude };
}

function formatCatalog(section = "") {
  const sec = section.trim().toLowerCase();
  if (sec === "chest" || sec === "chests" || sec === "ruong") {
    const lines = ["📦 NHÓM RƯƠNG QUÁI (13 loại):"];
    for (const r of REWARDS.filter((x) => x.group === "chest")) {
      lines.push(`• ${r.code} — ${r.name}`);
    }
    lines.push("\nVí dụ: /add gryphon_chest hoặc /add research + frostwing_chest");
    return lines.join("\n");
  }
  const lines = ["🎯 NHIỆM VỤ (7 loại):"];
  for (const t of TASKS) lines.push(`• ${t.code} — ${t.name}`);
  lines.push("\n🎁 PHẦN THƯỞNG ƯU TIÊN (13 loại):");
  for (const r of REWARDS.filter((x) => x.group === "priority")) {
    const tag = r.hashtag ? ` (${r.hashtag})` : "";
    lines.push(`• ${r.code} — ${r.name}${tag}`);
  }
  if (sec === "all") {
    lines.push("\n📦 RƯƠNG QUÁI (13 loại):");
    for (const r of REWARDS.filter((x) => x.group === "chest")) {
      lines.push(`• ${r.code} — ${r.name}`);
    }
  } else {
    lines.push("\n👉 Gõ /catalog chests để xem thêm 13 loại rương quái.");
  }
  return lines.join("\n");
}

function formatFilters(state) {
  const status = state.paused
    ? "⏸️ ĐANG TẠM DỪNG (/resume để bật lại)"
    : "🟢 ĐANG HOẠT ĐỘNG";
  const lines = [`⚙️ BỘ LỌC HELL EVENT — ${status}`];
  if (!state.rules.length) {
    lines.push("\n(Chưa có rule nào. Gõ /add artifact hoặc /help để xem hướng dẫn.)");
  } else {
    lines.push("");
    for (const r of state.rules) {
      const icon = r.enabled ? "✅" : "⬜";
      lines.push(`${icon} #${r.id}: ${r.expr}`);
    }
    lines.push("\nLệnh nhanh: /add <dk> | /del <số> | /on <số> | /off <số>");
  }
  return lines.join("\n");
}

function formatHelp() {
  return [
    "🤖 HƯỚNG DẪN LỆNH BỘ LỌC HELL (Phản hồi tức thì ⚡)",
    "",
    "• /filters — xem các rule đang cài",
    "• /catalog — xem mã nhiệm vụ & phần thưởng ưu tiên",
    "• /catalog chests — xem mã 13 loại rương quái",
    "• /add <điều kiện> — thêm 1 rule lọc mới",
    "• /del <số> — xóa rule theo số thứ tự",
    "• /on <số> | /off <số> — bật/tắt tạm 1 rule",
    "• /pause | /resume — tạm dừng/bật toàn bộ thông báo",
    "• /reset — khôi phục rule mặc định (artifact)",
    "• /status — xem trạng thái bot",
    "• /test — kiểm tra bài #Hell mới nhất trên kênh gốc (~25s)",
    "",
    "📌 Cú pháp /add (OR giữa các rule, AND với '+', OR nhánh với '|', loại trừ với '-'):",
    "• /add artifact",
    "• /add watcher",
    "• /add research + watcher",
    "• /add research|merging + chaos_dragon",
    "• /add watcher -labyrinth -hunt",
  ].join("\n");
}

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
      "User-Agent": "hell-event-worker/2.0",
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
      "User-Agent": "hell-event-worker/2.0",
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
    throw new Error(`Telegram ${method} failed (HTTP ${resp.status})`);
  }
  return data;
}

async function tgSend(env, text) {
  return tgCall(env, "sendMessage", {
    chat_id: env.TELEGRAM_CHAT_ID,
    text,
    disable_web_page_preview: true,
  });
}

function resolveRepoPath(env) {
  const repo = (env.GITHUB_REPO || "").trim();
  const owner = (env.GITHUB_OWNER || "").trim();
  if (repo.includes("/")) return repo;
  if (owner && repo) return `${owner}/${repo}`;
  throw new Error("Missing GITHUB_REPO (expected 'owner/repo')");
}

async function triggerGitHubWorkflow(env, mode = "live") {
  const repoPath = resolveRepoPath(env);
  const workflow = (env.GITHUB_WORKFLOW || "hell.yml").trim();
  const ref = (env.GITHUB_REF || "main").trim();
  const resp = await fetch(
    `https://api.github.com/repos/${repoPath}/actions/workflows/${workflow}/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "hell-event-worker/2.0",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({ ref, inputs: { mode } }),
    }
  );
  if (!resp.ok) {
    throw new Error(`GitHub workflow dispatch failed (HTTP ${resp.status})`);
  }
}

async function handleTelegramCommand(env, text) {
  const trimmed = (text || "").trim();
  if (!trimmed.startsWith("/")) return;

  const firstSpace = trimmed.search(/\s/);
  const rawCmd = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
  const cmd = rawCmd.split("@")[0].toLowerCase();
  const arg = firstSpace === -1 ? "" : trimmed.slice(firstSpace + 1).trim();

  if (cmd === "/start" || cmd === "/help") {
    await tgSend(env, formatHelp());
    return;
  }
  if (cmd === "/catalog") {
    await tgSend(env, formatCatalog(arg));
    return;
  }
  if (cmd === "/test") {
    await tgSend(env, "🧪 Đang kích hoạt GitHub Actions kiểm tra bài #Hell gần nhất (~20–30 giây)...");
    await triggerGitHubWorkflow(env, "test-live");
    return;
  }

  const state = await gistLoad(env);
  let mutated = false;
  let reply = "";

  if (cmd === "/filters" || cmd === "/list") {
    reply = formatFilters(state);
  } else if (cmd === "/status") {
    const enabledCnt = state.rules.filter((r) => r.enabled).length;
    const status = state.paused ? "⏸️ Tạm dừng" : "🟢 Đang chạy";
    reply = [
      "📊 TRẠNG THÁI BOT (Webhook tức thì ⚡)",
      `• Trạng thái: ${status}`,
      `• Số rule đang bật: ${enabledCnt}/${state.rules.length}`,
      `• Bài #Hell kiểm tra gần nhất: ${state.last_checked?.post_id || "chưa có"}`,
      `• Lịch sử chống trùng: ${state.notified_ids.length} bài`,
    ].join("\n");
  } else if (cmd === "/add") {
    if (state.rules.length >= MAX_RULES) {
      reply = `⚠️ Đã đạt giới hạn ${MAX_RULES} rule. Hãy xóa bớt bằng /del <số>.`;
    } else {
      try {
        const parsed = parseRuleExpr(arg);
        const existing = state.rules.find((r) => r.expr === parsed.expr);
        if (existing) {
          if (!existing.enabled) {
            existing.enabled = true;
            mutated = true;
            reply = `✅ Rule #${existing.id} (${existing.expr}) đã có sẵn và vừa được bật lại.`;
          } else {
            reply = `ℹ️ Rule #${existing.id} (${existing.expr}) đã tồn tại.`;
          }
        } else {
          const nextId = state.rules.reduce((m, r) => Math.max(m, r.id), 0) + 1;
          state.rules.push({ id: nextId, ...parsed, enabled: true });
          mutated = true;
          reply = `✅ Đã thêm rule #${nextId}: ${parsed.expr}\n\n${formatFilters(state)}`;
        }
      } catch (err) {
        reply = `❌ ${err.message}`;
      }
    }
  } else if (cmd === "/del" || cmd === "/remove") {
    if (!/^\d+$/.test(arg)) {
      reply = "❌ Cú pháp: /del <số thứ tự rule>. Gõ /filters để xem số.";
    } else {
      const target = Number(arg);
      const before = state.rules.length;
      state.rules = state.rules.filter((r) => r.id !== target);
      if (state.rules.length === before) {
        reply = `❌ Không tìm thấy rule #${target}.`;
      } else {
        mutated = true;
        reply = `🗑️ Đã xóa rule #${target}.\n\n${formatFilters(state)}`;
      }
    }
  } else if (cmd === "/on" || cmd === "/off") {
    if (!/^\d+$/.test(arg)) {
      reply = `❌ Cú pháp: ${cmd} <số thứ tự rule>. Gõ /filters để xem số.`;
    } else {
      const target = Number(arg);
      const rule = state.rules.find((r) => r.id === target);
      if (!rule) {
        reply = `❌ Không tìm thấy rule #${target}.`;
      } else {
        rule.enabled = cmd === "/on";
        mutated = true;
        reply = `✅ Đã ${rule.enabled ? "bật" : "tắt"} rule #${target} (${rule.expr}).`;
      }
    }
  } else if (cmd === "/pause") {
    state.paused = true;
    mutated = true;
    reply = "⏸️ Đã tạm dừng thông báo Hell Event. Gõ /resume khi muốn bật lại.";
  } else if (cmd === "/resume") {
    state.paused = false;
    mutated = true;
    reply = `🟢 Đã bật lại thông báo Hell Event.\n\n${formatFilters(state)}`;
  } else if (cmd === "/clear") {
    state.rules = [];
    mutated = true;
    reply = "🗑️ Đã xóa toàn bộ rule lọc. Gõ /add <mã> để thêm mới hoặc /reset để về mặc định.";
  } else if (cmd === "/reset") {
    state.rules = defaultState().rules;
    state.paused = false;
    mutated = true;
    reply = `🔄 Đã khôi phục về rule mặc định.\n\n${formatFilters(state)}`;
  } else {
    reply = "❓ Lệnh không được hỗ trợ. Gõ /help để xem danh sách lệnh.";
  }

  if (mutated) await gistSave(env, state);
  if (reply) await tgSend(env, reply);
}

export default {
  async scheduled(event, env, ctx) {
    await triggerGitHubWorkflow(env, "live");
    console.log("GitHub workflow triggered successfully");
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // One-time setup endpoint to register Telegram Webhook + Command Menu
    if (url.pathname === "/setup" && request.method === "POST") {
      const provided = request.headers.get("X-Setup-Secret") || "";
      if (!env.WEBHOOK_SECRET || !timingSafeEqual(provided, env.WEBHOOK_SECRET)) {
        return new Response("Forbidden", { status: 403 });
      }
      const webhookUrl = `${url.origin}/webhook`;
      await tgCall(env, "setWebhook", {
        url: webhookUrl,
        secret_token: env.WEBHOOK_SECRET,
        allowed_updates: ["message"],
        drop_pending_updates: false,
      });
      await tgCall(env, "setMyCommands", { commands: BOT_COMMANDS });
      return Response.json({ ok: true, webhook: webhookUrl, commands: BOT_COMMANDS.length });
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
      const msg = update?.message;
      const chatId = msg?.chat?.id;
      if (msg && String(chatId) === String(env.TELEGRAM_CHAT_ID) && typeof msg.text === "string") {
        ctx.waitUntil(
          handleTelegramCommand(env, msg.text).catch((err) => {
            console.error("Command handling error:", err.message);
            return tgSend(env, `⚠️ Lỗi xử lý lệnh: ${err.message}`).catch(() => {});
          })
        );
      }
      return new Response("ok", { status: 200 });
    }

    return new Response("OK", { status: 200 });
  },
};
