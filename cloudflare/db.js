/**
 * Storage abstraction:
 *   - Multi-user mode (default when Cloudflare D1 binding `env.DB` is attached)
 *   - Single-user fallback (Private GitHub Gist when `env.DB` is not yet configured)
 *
 * This guarantees zero downtime while migrating from single-user Gist to multi-user D1.
 */

import {
  defaultState,
  GIST_FILENAME,
  MAX_RULES,
  MAX_UNKNOWN_HASHES,
  normalizeLang,
  normalizeState,
} from "./catalog.js";

const USER_AGENT = "hell-event-worker/5.0";
let _d1SchemaReady = false;

export function isMultiUserEnabled(env) {
  return Boolean(env && env.DB && typeof env.DB.prepare === "function");
}

async function ensureD1Schema(db) {
  if (_d1SchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users (
      chat_id TEXT PRIMARY KEY,
      username TEXT NOT NULL DEFAULT '',
      lang TEXT NOT NULL DEFAULT 'vi',
      paused INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id TEXT NOT NULL,
      rule_no INTEGER NOT NULL,
      expr TEXT NOT NULL,
      include_json TEXT NOT NULL,
      exclude_json TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (chat_id) REFERENCES users(chat_id) ON DELETE CASCADE
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rules_chat ON rules(chat_id)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS broadcasts (
      post_id INTEGER PRIMARY KEY,
      tasks_json TEXT NOT NULL,
      rewards_json TEXT NOT NULL,
      matched_count INTEGER NOT NULL DEFAULT 0,
      sent_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS unknown_hashes (
      hash TEXT PRIMARY KEY,
      first_post_id INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`),
  ]);
  _d1SchemaReady = true;
}

// ---------------------------------------------------------------------------
// Gist Helpers (Fallback Single-User Mode)
// ---------------------------------------------------------------------------

function gistHeaders(token, hasBody = false) {
  const h = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": USER_AGENT,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (hasBody) h["Content-Type"] = "application/json";
  return h;
}

async function gistLoad(env) {
  const resp = await fetch(`https://api.github.com/gists/${env.GIST_ID}`, {
    headers: gistHeaders(env.GIST_TOKEN),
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
    headers: gistHeaders(env.GIST_TOKEN, true),
    body: JSON.stringify({
      files: { [GIST_FILENAME]: { content: JSON.stringify(state, null, 2) + "\n" } },
    }),
  });
  if (!resp.ok) throw new Error(`Gist write failed: HTTP ${resp.status}`);
}

// ---------------------------------------------------------------------------
// Unified User State API (D1 or Gist)
// ---------------------------------------------------------------------------

export async function loadUserState(env, chatId, defaultLang = "vi", username = "") {
  if (!isMultiUserEnabled(env)) {
    return gistLoad(env);
  }
  const db = env.DB;
  await ensureD1Schema(db);
  const cid = String(chatId);
  const now = Math.floor(Date.now() / 1000);

  let userRow = await db.prepare("SELECT * FROM users WHERE chat_id = ?").bind(cid).first();
  if (!userRow) {
    const lang = normalizeLang(defaultLang);
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO users (chat_id, username, lang, paused, active, created_at, updated_at) VALUES (?, ?, ?, 0, 1, ?, ?)")
        .bind(cid, String(username || "").slice(0, 64), lang, now, now),
      db.prepare("INSERT INTO rules (chat_id, rule_no, expr, include_json, exclude_json, enabled, created_at) VALUES (?, 1, 'artifact', '[[\"artifact\"]]', '[]', 1, ?)")
        .bind(cid, now),
    ]);
    userRow = { chat_id: cid, lang, paused: 0, active: 1 };
  } else if (userRow.active === 0) {
    await db.prepare("UPDATE users SET active = 1, updated_at = ? WHERE chat_id = ?").bind(now, cid).run();
  }

  const ruleRows = await db
    .prepare("SELECT rule_no, expr, include_json, exclude_json, enabled FROM rules WHERE chat_id = ? ORDER BY rule_no ASC")
    .bind(cid)
    .all();

  const lastBroadcast = await db
    .prepare("SELECT post_id FROM broadcasts ORDER BY post_id DESC LIMIT 1")
    .first();

  const rules = (ruleRows.results || []).slice(0, MAX_RULES).map((r) => ({
    id: Number(r.rule_no),
    expr: r.expr,
    include: JSON.parse(r.include_json),
    exclude: JSON.parse(r.exclude_json),
    enabled: Boolean(r.enabled),
  }));

  return {
    version: 2,
    lang: normalizeLang(userRow.lang),
    paused: Boolean(userRow.paused),
    last_checked: { post_id: Number(lastBroadcast?.post_id || 0), rules_hash: "" },
    rules,
  };
}

export async function saveUserState(env, chatId, state) {
  if (!isMultiUserEnabled(env)) {
    await gistSave(env, state);
    return;
  }
  const db = env.DB;
  await ensureD1Schema(db);
  const cid = String(chatId);
  const now = Math.floor(Date.now() / 1000);
  const lang = normalizeLang(state.lang);
  const paused = state.paused ? 1 : 0;

  const stmts = [
    db.prepare("INSERT INTO users (chat_id, lang, paused, active, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT(chat_id) DO UPDATE SET lang = excluded.lang, paused = excluded.paused, active = 1, updated_at = excluded.updated_at")
      .bind(cid, lang, paused, now, now),
    db.prepare("DELETE FROM rules WHERE chat_id = ?").bind(cid),
  ];

  for (const r of (state.rules || []).slice(0, MAX_RULES)) {
    stmts.push(
      db.prepare("INSERT INTO rules (chat_id, rule_no, expr, include_json, exclude_json, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(cid, Number(r.id), r.expr, JSON.stringify(r.include), JSON.stringify(r.exclude || []), r.enabled ? 1 : 0, now)
    );
  }
  await db.batch(stmts);
}

export async function markUserInactive(env, chatId) {
  if (!isMultiUserEnabled(env)) return;
  await ensureD1Schema(env.DB);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare("UPDATE users SET active = 0, updated_at = ? WHERE chat_id = ?")
    .bind(now, String(chatId))
    .run();
}

export async function getAdminStats(env) {
  if (!isMultiUserEnabled(env)) {
    const st = await gistLoad(env);
    return {
      mode: "single-user",
      users: { total: 1, active: 1, paused: st.paused ? 1 : 0, blocked: 0, new_24h: 0, new_7d: 0, vi: st.lang === "en" ? 0 : 1, en: st.lang === "en" ? 1 : 0 },
      rules: { total: st.rules.length, enabled: st.rules.filter((r) => r.enabled).length },
      broadcasts: { total: 0, total_sent: 0, recent: [] },
      top_filters: st.rules.map((r) => ({ expr: r.expr, count: 1 })),
      recent_users: [],
      unknown_count: (st.seen_unknown_hashes || []).length,
    };
  }
  await ensureD1Schema(env.DB);
  const now = Math.floor(Date.now() / 1000);
  const dayAgo = now - 86400;
  const weekAgo = now - 7 * 86400;

  const [userAgg, ruleAgg, bcAgg, topFilters, recentBc, recentUsers, unkAgg] = await env.DB.batch([
    env.DB.prepare(`SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS active,
      SUM(CASE WHEN active = 1 AND paused = 1 THEN 1 ELSE 0 END) AS paused,
      SUM(CASE WHEN active = 0 THEN 1 ELSE 0 END) AS blocked,
      SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS new_24h,
      SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS new_7d,
      SUM(CASE WHEN active = 1 AND lang = 'vi' THEN 1 ELSE 0 END) AS vi,
      SUM(CASE WHEN active = 1 AND lang = 'en' THEN 1 ELSE 0 END) AS en
      FROM users`).bind(dayAgo, weekAgo),
    env.DB.prepare(`SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END) AS enabled
      FROM rules`),
    env.DB.prepare(`SELECT
      COUNT(*) AS total,
      COALESCE(SUM(sent_count), 0) AS total_sent
      FROM broadcasts`),
    env.DB.prepare(`SELECT expr, COUNT(*) AS count
      FROM rules
      WHERE enabled = 1
      GROUP BY expr
      ORDER BY count DESC, expr ASC
      LIMIT 8`),
    env.DB.prepare(`SELECT post_id, tasks_json, rewards_json, matched_count, sent_count, created_at
      FROM broadcasts
      ORDER BY post_id DESC
      LIMIT 10`),
    env.DB.prepare(`SELECT u.chat_id, u.username, u.lang, u.paused, u.active, u.created_at,
      (SELECT COUNT(*) FROM rules r WHERE r.chat_id = u.chat_id AND r.enabled = 1) AS rule_count
      FROM users u
      ORDER BY u.created_at DESC
      LIMIT 10`),
    env.DB.prepare(`SELECT COUNT(*) AS count FROM unknown_hashes`),
  ]);

  const u = userAgg.results?.[0] || {};
  const r = ruleAgg.results?.[0] || {};
  const b = bcAgg.results?.[0] || {};

  return {
    mode: "multi-user-d1",
    users: {
      total: Number(u.total || 0),
      active: Number(u.active || 0),
      paused: Number(u.paused || 0),
      blocked: Number(u.blocked || 0),
      new_24h: Number(u.new_24h || 0),
      new_7d: Number(u.new_7d || 0),
      vi: Number(u.vi || 0),
      en: Number(u.en || 0),
    },
    rules: {
      total: Number(r.total || 0),
      enabled: Number(r.enabled || 0),
    },
    broadcasts: {
      total: Number(b.total || 0),
      total_sent: Number(b.total_sent || 0),
      recent: (recentBc.results || []).map((row) => ({
        post_id: Number(row.post_id),
        tasks: JSON.parse(row.tasks_json || "[]"),
        rewards: JSON.parse(row.rewards_json || "[]"),
        matched_count: Number(row.matched_count || 0),
        sent_count: Number(row.sent_count || 0),
        created_at: Number(row.created_at || 0),
      })),
    },
    top_filters: (topFilters.results || []).map((row) => ({
      expr: row.expr,
      count: Number(row.count || 0),
    })),
    recent_users: (recentUsers.results || []).map((row) => ({
      chat_id: String(row.chat_id),
      username: row.username || "",
      lang: row.lang || "vi",
      paused: Boolean(row.paused),
      active: Boolean(row.active),
      rule_count: Number(row.rule_count || 0),
      created_at: Number(row.created_at || 0),
    })),
    unknown_count: Number(unkAgg.results?.[0]?.count || 0),
  };
}

// ---------------------------------------------------------------------------
// Broadcast & Deduplication Helpers (D1)
// ---------------------------------------------------------------------------

export async function hasBroadcastedPost(env, postId) {
  if (!isMultiUserEnabled(env)) return false;
  await ensureD1Schema(env.DB);
  const row = await env.DB.prepare("SELECT post_id FROM broadcasts WHERE post_id = ?")
    .bind(Number(postId))
    .first();
  return Boolean(row);
}

export async function listAllActiveUserRules(env) {
  if (!isMultiUserEnabled(env)) {
    const st = await gistLoad(env);
    if (st.paused) return [];
    return [{
      chat_id: String(env.TELEGRAM_CHAT_ID),
      lang: normalizeLang(st.lang),
      rules: st.rules.filter((r) => r.enabled),
    }];
  }
  await ensureD1Schema(env.DB);
  const ownerId = String(env.TELEGRAM_CHAT_ID || "").trim();
  if (!ownerId) return [];

  // Personal-use mode: only ever evaluate and notify the configured owner TELEGRAM_CHAT_ID
  const userRow = await env.DB
    .prepare("SELECT chat_id, lang FROM users WHERE chat_id = ? AND active = 1 AND paused = 0")
    .bind(ownerId)
    .first();
  if (!userRow) return [];

  const rulesRes = await env.DB
    .prepare("SELECT rule_no, expr, include_json, exclude_json FROM rules WHERE chat_id = ? AND enabled = 1 ORDER BY rule_no ASC")
    .bind(ownerId)
    .all();

  const rules = (rulesRes.results || []).map((r) => ({
    id: Number(r.rule_no),
    expr: r.expr,
    include: JSON.parse(r.include_json),
    exclude: JSON.parse(r.exclude_json),
    enabled: true,
  }));

  return [{
    chat_id: ownerId,
    lang: normalizeLang(userRow.lang),
    rules,
  }];
}

export async function recordBroadcast(env, postId, tasks, rewards, matchedCount, sentCount) {
  if (!isMultiUserEnabled(env)) return;
  await ensureD1Schema(env.DB);
  const now = Math.floor(Date.now() / 1000);
  await env.DB
    .prepare("INSERT OR REPLACE INTO broadcasts (post_id, tasks_json, rewards_json, matched_count, sent_count, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(Number(postId), JSON.stringify(tasks || []), JSON.stringify(rewards || []), Number(matchedCount), Number(sentCount), now)
    .run();
}

export async function loadSeenUnknownHashes(env) {
  if (!isMultiUserEnabled(env)) {
    const st = await gistLoad(env);
    return st.seen_unknown_hashes || [];
  }
  await ensureD1Schema(env.DB);
  const res = await env.DB
    .prepare("SELECT hash FROM unknown_hashes ORDER BY created_at DESC LIMIT ?")
    .bind(MAX_UNKNOWN_HASHES)
    .all();
  return (res.results || []).map((x) => x.hash);
}

export async function saveUnknownHashes(env, hashes, postId) {
  if (!hashes.length) return;
  if (!isMultiUserEnabled(env)) {
    const st = await gistLoad(env);
    st.seen_unknown_hashes = [...new Set([...(st.seen_unknown_hashes || []), ...hashes])].slice(-MAX_UNKNOWN_HASHES);
    await gistSave(env, st);
    return;
  }
  await ensureD1Schema(env.DB);
  const now = Math.floor(Date.now() / 1000);
  const stmts = hashes.map((h) =>
    env.DB.prepare("INSERT OR IGNORE INTO unknown_hashes (hash, first_post_id, created_at) VALUES (?, ?, ?)")
      .bind(h, Number(postId), now)
  );
  await env.DB.batch(stmts);
}
