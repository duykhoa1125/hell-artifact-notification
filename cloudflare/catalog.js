/**
 * Shared catalog, bilingual dictionary (VI / EN), state schema, and filter rule parser.
 */

export const GIST_FILENAME = "hell_bot_state.json";
export const MAX_RULES = 30;
export const MAX_NOTIFIED_HISTORY = 100;
export const MAX_UNKNOWN_HASHES = 60;

export const BOT_COMMANDS = [
  { command: "menu", description: "Open filter dashboard & visual Mini App" },
  { command: "test", description: "Test the latest #Hell post from LMEvents" },
  { command: "lang", description: "Switch language: /lang en or /lang vi" },
  { command: "pause", description: "Pause all Hell Event notifications" },
  { command: "resume", description: "Resume Hell Event notifications" },
  { command: "help", description: "Show quick usage guide" },
];

// Order MUST match catalog.json (and cloudflare/sprite.js built by scripts/build_sprite.py)
export const TASKS = [
  { idx: 0, code: "research", vi: "Nghiên cứu", en: "Research", aliases: ["nghiencuu", "nc", "res", "b01"] },
  { idx: 1, code: "merging", vi: "Ghép Khế Ước", en: "Merging Pacts", aliases: ["pact", "pacts", "ghep", "tinhlinh", "merge", "b02"] },
  { idx: 2, code: "training", vi: "Luyện lính", en: "Training", aliases: ["train", "linh", "luyenlinh", "luyen", "b03"] },
  { idx: 3, code: "labyrinth", vi: "Mê cung", en: "Labyrinth", aliases: ["lab", "mecung", "b04"] },
  { idx: 4, code: "tycoon", vi: "Tycoon", en: "Tycoon", aliases: ["trum", "tyc", "b05"] },
  { idx: 5, code: "artifact", vi: "Cổ vật", en: "Artifact", aliases: ["covat", "art", "cv", "b06"] },
  { idx: 6, code: "hunt", vi: "Săn quái", en: "Monster Hunt", aliases: ["monster", "monster_hunt", "sanquai", "quai", "b07"] },
];

export const REWARDS = [
  // Priority (indices 0..12)
  { idx: 0, code: "watcher", vi: "Watcher", en: "Watcher", group: "priority", hashtag: "#Watcher", aliases: ["nguoigiamho", "r11"] },
  { idx: 1, code: "chaos_dragon", vi: "Chaos Dragon", en: "Chaos Dragon", group: "priority", hashtag: "#ChaosDragon", aliases: ["chaos", "dragon", "rong", "r23"] },
  { idx: 2, code: "brilliant_orb", vi: "Ngọc Rực Rỡ", en: "Brilliant Orb", group: "priority", hashtag: "#BrilliantOrb", aliases: ["brilliant", "ngocvang", "borb", "r20"] },
  { idx: 3, code: "chaos_core", vi: "Lõi Hỗn Mang", en: "Chaos Core", group: "priority", hashtag: "#ChaosCore", aliases: ["core", "loi", "r26"] },
  { idx: 4, code: "bright_orb", vi: "Ngọc Sáng", en: "Bright Orb", group: "priority", hashtag: null, aliases: ["bright", "ngocxanh", "r12"] },
  { idx: 5, code: "talent_orb", vi: "Ngọc thường", en: "Talent Orb", group: "priority", hashtag: null, aliases: ["orb", "ngocth", "r01"] },
  { idx: 6, code: "artifact_coin", vi: "Xu Cổ Vật", en: "Artifact Coin", group: "priority", hashtag: null, aliases: ["xucovat", "rcoin", "r14"] },
  { idx: 7, code: "artifact_book", vi: "Sách Cổ Vật", en: "Artifact Book", group: "priority", hashtag: null, aliases: ["sachcovat", "abook", "r24"] },
  { idx: 8, code: "artifact_brush", vi: "Chổi Cổ Vật", en: "Artifact Brush", group: "priority", hashtag: null, aliases: ["choi", "brush", "r25"] },
  { idx: 9, code: "lucky_token", vi: "Xu May Mắn", en: "Lucky Token", group: "priority", hashtag: null, aliases: ["token", "xumayman", "r07"] },
  { idx: 10, code: "holy_star", vi: "Sao Thánh", en: "Holy Star", group: "priority", hashtag: null, aliases: ["star", "saothanh", "r09"] },
  { idx: 11, code: "exp_elixir", vi: "Bình EXP", en: "EXP Elixir", group: "priority", hashtag: null, aliases: ["exp", "elixir", "r06"] },
  { idx: 12, code: "jewel_chest", vi: "Rương Ngọc", en: "Jewel Chest", group: "priority", hashtag: null, aliases: ["jewel", "ruongngoc", "r22"] },
  // Monster chests (indices 13..25)
  { idx: 13, code: "chest_r02", vi: "Rương R02", en: "Chest R02", group: "chest", hashtag: null, aliases: ["r02"] },
  { idx: 14, code: "chest_r03", vi: "Rương R03", en: "Chest R03", group: "chest", hashtag: null, aliases: ["r03"] },
  { idx: 15, code: "gargantua_chest", vi: "Gargantua", en: "Gargantua", group: "chest", hashtag: null, aliases: ["gargantua", "chest_r04", "r04"] },
  { idx: 16, code: "gryphon_chest", vi: "Gryphon", en: "Gryphon", group: "chest", hashtag: null, aliases: ["gryphon", "chest_r05", "r05"] },
  { idx: 17, code: "chest_r08", vi: "Rương R08", en: "Chest R08", group: "chest", hashtag: null, aliases: ["r08"] },
  { idx: 18, code: "chest_r10", vi: "Rương R10", en: "Chest R10", group: "chest", hashtag: null, aliases: ["r10"] },
  { idx: 19, code: "chest_r13", vi: "Rương R13", en: "Chest R13", group: "chest", hashtag: null, aliases: ["r13"] },
  { idx: 20, code: "chest_r15", vi: "Rương R15", en: "Chest R15", group: "chest", hashtag: null, aliases: ["r15"] },
  { idx: 21, code: "chest_r16", vi: "Rương R16", en: "Chest R16", group: "chest", hashtag: null, aliases: ["r16"] },
  { idx: 22, code: "jade_wyrm_chest", vi: "Jade Wyrm", en: "Jade Wyrm", group: "chest", hashtag: null, aliases: ["jade", "wyrm", "chest_r17", "r17"] },
  { idx: 23, code: "frostwing_chest", vi: "Frostwing", en: "Frostwing", group: "chest", hashtag: null, aliases: ["frostwing", "frost", "chest_r18", "r18"] },
  { idx: 24, code: "saberfang_chest", vi: "Saberfang", en: "Saberfang", group: "chest", hashtag: null, aliases: ["saberfang", "saber", "chest_r19", "r19"] },
  { idx: 25, code: "chest_r21", vi: "Rương R21", en: "Chest R21", group: "chest", hashtag: null, aliases: ["r21"] },
];

export const PRESETS = [
  { id: "p0", vi: "Cổ vật", en: "Artifact", icon: "artifact", expr: "artifact" },
  { id: "p1", vi: "Watcher", en: "Watcher", icon: "watcher", expr: "watcher" },
  { id: "p2", vi: "Watcher (-Mê cung/Quái)", en: "Watcher (no Lab/Hunt)", icon: "watcher", expr: "watcher -labyrinth -hunt" },
  { id: "p3", vi: "Nghiên cứu/Ghép + Watcher", en: "Research/Merging + Watcher", icon: "research", expr: "research|merging + watcher" },
  { id: "p4", vi: "Chaos Dragon", en: "Chaos Dragon", icon: "chaos_dragon", expr: "chaos_dragon" },
  { id: "p5", vi: "Ngọc Rực Rỡ", en: "Brilliant Orb", icon: "brilliant_orb", expr: "brilliant_orb" },
  { id: "p6", vi: "Lõi Hỗn Mang", en: "Chaos Core", icon: "chaos_core", expr: "chaos_core" },
  { id: "p7", vi: "Tycoon + Tướng", en: "Tycoon + Hero Medal", icon: "tycoon", expr: "tycoon + watcher|chaos_dragon" },
];

export const ITEM_BY_CODE = new Map([...TASKS, ...REWARDS].map((x) => [x.code, x]));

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

export function normalizeLang(lang) {
  return String(lang || "").toLowerCase() === "en" ? "en" : "vi";
}

export function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function resolveToken(raw) {
  const key = (raw || "").trim().toLowerCase();
  if (!key) return null;
  return ALIAS_MAP.get(key) || ALIAS_MAP.get(key.replace(/^#/, "")) || null;
}

export function itemLabel(code, lang = "vi") {
  const l = normalizeLang(lang);
  if (code === "*") return l === "en" ? "Any event" : "Mọi sự kiện";
  const it = ITEM_BY_CODE.get(code);
  return it ? it[l] : code;
}

export function describeRuleHuman(rule, lang = "vi") {
  const l = normalizeLang(lang);
  const orWord = l === "en" ? " or " : " hoặc ";
  const excWord = l === "en" ? "excl. " : "trừ ";
  const parts = [];
  for (const group of rule.include || []) {
    if (group.includes("*")) parts.push(itemLabel("*", l));
    else parts.push(group.map((c) => itemLabel(c, l)).join(orWord));
  }
  let text = parts.join(" + ");
  if (rule.exclude && rule.exclude.length) {
    text += ` (${excWord}${rule.exclude.map((c) => itemLabel(c, l)).join(", ")})`;
  }
  return text || rule.expr;
}

export function defaultState() {
  return {
    version: 2,
    commands_version: 2,
    lang: "vi",
    paused: false,
    last_update_id: 0,
    notified_ids: [],
    seen_unknown_hashes: [],
    last_checked: { post_id: 0, rules_hash: "" },
    rules: [
      { id: 1, expr: "artifact", include: [["artifact"]], exclude: [], enabled: true },
    ],
  };
}

export function normalizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  const state = {
    version: 2,
    commands_version: Number(raw.commands_version || 2),
    lang: normalizeLang(raw.lang),
    paused: Boolean(raw.paused),
    last_update_id: Number(raw.last_update_id || 0),
    notified_ids: Array.isArray(raw.notified_ids)
      ? raw.notified_ids.map(Number).filter(Number.isFinite).slice(-MAX_NOTIFIED_HISTORY)
      : [],
    seen_unknown_hashes: Array.isArray(raw.seen_unknown_hashes)
      ? raw.seen_unknown_hashes.filter((x) => typeof x === "string" && /^[0-9a-f]{16}$/i.test(x)).slice(-MAX_UNKNOWN_HASHES)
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

export function parseRuleExpr(expr, lang = "vi") {
  const l = normalizeLang(lang);
  const cleaned = (expr || "").trim();
  if (!cleaned) {
    throw new Error(l === "en" ? "Filter expression is empty." : "Biểu thức bộ lọc đang trống.");
  }
  const normalized = cleaned
    .replace(/\s*\+\s*/g, " ")
    .replace(/\s*([|/])\s*/g, "|");
  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (!tokens.length) {
    throw new Error(l === "en" ? "Filter expression is empty." : "Biểu thức bộ lọc đang trống.");
  }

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
    throw new Error(
      l === "en"
        ? `Unknown filter code(s): ${invalid.join(", ")}.`
        : `Mã không hợp lệ: ${invalid.join(", ")}.`
    );
  }
  if (!include.length && exclude.length) include.push(["*"]);
  if (!include.length) {
    throw new Error(l === "en" ? "At least one condition is required." : "Cần ít nhất 1 điều kiện lọc.");
  }

  let canonical = include.map((g) => g.join("|")).join(" + ");
  if (exclude.length) canonical += " " + exclude.map((c) => `-${c}`).join(" ");
  return { expr: canonical, include, exclude };
}

export function addRuleToState(state, parsed) {
  const en = normalizeLang(state.lang) === "en";
  if (state.rules.length >= MAX_RULES) {
    return {
      added: false,
      mutated: false,
      toast: en ? `Maximum of ${MAX_RULES} rules reached.` : `Đã đạt tối đa ${MAX_RULES} bộ lọc.`,
    };
  }
  const existing = state.rules.find((r) => r.expr === parsed.expr);
  if (existing) {
    if (!existing.enabled) {
      existing.enabled = true;
      return {
        added: true,
        mutated: true,
        toast: en ? `Re-enabled rule #${existing.id}` : `Đã bật lại bộ lọc #${existing.id}`,
      };
    }
    return {
      added: false,
      mutated: false,
      toast: en ? `Rule #${existing.id} already exists` : `Bộ lọc #${existing.id} đã có sẵn`,
    };
  }
  const nextId = state.rules.reduce((m, r) => Math.max(m, r.id), 0) + 1;
  state.rules.push({ id: nextId, ...parsed, enabled: true });
  return {
    added: true,
    mutated: true,
    toast: en ? `Added rule #${nextId}` : `Đã thêm bộ lọc #${nextId}`,
  };
}

export function ruleMatches(rule, tasks, rewards) {
  if (!rule || rule.enabled === false) return false;
  const detected = new Set([...(tasks || []), ...(rewards || [])]);
  for (const code of rule.exclude || []) {
    if (detected.has(code)) return false;
  }
  for (const group of rule.include || []) {
    if (group.includes("*")) continue;
    if (!group.some((code) => detected.has(code))) return false;
  }
  return true;
}

export function evaluateRules(rules, tasks, rewards) {
  return (rules || []).filter((r) => ruleMatches(r, tasks, rewards));
}
