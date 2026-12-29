/**
 * Cloudflare Worker entrypoint:
 *   - GET  /                  : Bilingual (EN/VI) SEO Landing Page
 *   - GET  /robots.txt        : Search & AI crawler rules (Googlebot, OAI-SearchBot, PerplexityBot, ClaudeBot)
 *   - GET  /sitemap.xml       : XML sitemap
 *   - GET  /llms.txt          : Structured AI/LLM discovery guide (GEO/AEO)
 *   - GET  /demo.mp4          : Edge-cached 10s visual walkthrough video (167 KB H.264)
 *   - GET  /og-preview.png    : Edge-cached 1200x630 social preview card
 *   - GET  /sprite.webp       : Immutable edge-cached WebP sprite (all 33 game icons)
 *   - GET  /app               : Responsive bilingual (VI/EN) Telegram Mini App
 *   - GET  /api/state         : HMAC-SHA256 authenticated user state (D1 multi-user or Gist fallback)
 *   - GET  /api/admin/stats   : Strictly admin-only analytics (403 for all other users)
 *   - POST /api/action        : HMAC-SHA256 authenticated user rule/lang mutation
 *   - POST /api/broadcast     : Single-scan -> multi-user target matching / fan-out called by GitHub Actions
 *   - POST /api/broadcast-done: Records broadcast stats & prunes 403 blocked users after Actions fan-out
 *   - POST /webhook        : Instant Telegram Bot webhook (multi-user slash commands & callbacks)
 *   - POST /setup          : Secret-protected one-time Telegram webhook & global Mini App menu setup
 *   - scheduled()          : Triggers GitHub Actions workflow_dispatch (mode=live)
 */

import {
  addRuleToState,
  BOT_COMMANDS,
  defaultState,
  describeRuleHuman,
  escHtml,
  evaluateRules,
  normalizeLang,
  parseRuleExpr,
  PRESETS,
} from "./catalog.js";
import {
  getAdminStats,
  hasBroadcastedPost,
  isMultiUserEnabled,
  listAllActiveUserRules,
  loadSeenUnknownHashes,
  loadUserState,
  markUserInactive,
  recordBroadcast,
  saveUnknownHashes,
  saveUserState,
} from "./db.js";
import { renderLandingHtml } from "./landing.js";
import { renderMiniAppHtml } from "./miniapp.js";
import { SPRITE_WEBP_B64 } from "./sprite.js";

const WEBAPP_MAX_AGE_SECONDS = 86400; // 24 hours
const USER_AGENT = "hell-event-worker/5.0";
const BROADCAST_PACING_MS = 38; // ~26 msg/sec, safely below Telegram's 30 msg/sec limit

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

// ---------------------------------------------------------------------------
// Security: Constant-Time Compare & Telegram Mini App HMAC-SHA256 Validation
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

function isAdmin(env, chatId) {
  return Boolean(env.TELEGRAM_CHAT_ID) && String(chatId) === String(env.TELEGRAM_CHAT_ID);
}

async function verifyWebAppInitData(initData, env) {
  if (!initData || typeof initData !== "string") return { ok: false, reason: "Missing Telegram auth data" };
  const params = new URLSearchParams(initData);
  const hash = params.get("hash") || "";
  if (!/^[0-9a-f]{64}$/i.test(hash)) return { ok: false, reason: "Invalid signature" };

  const pairs = [];
  for (const [k, v] of params.entries()) {
    if (k !== "hash") pairs.push([k, v]);
  }
  pairs.sort((a, b) => a[0].localeCompare(b[0]));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join("\n");

  const secretKey = await hmacSha256(new TextEncoder().encode("WebAppData"), env.TELEGRAM_BOT_TOKEN);
  const computed = toHex(await hmacSha256(secretKey, dataCheckString));
  if (!timingSafeEqual(computed, hash.toLowerCase())) {
    return { ok: false, reason: "Signature verification failed" };
  }

  const authDate = Number(params.get("auth_date") || 0);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!authDate || Math.abs(nowSec - authDate) > WEBAPP_MAX_AGE_SECONDS) {
    return { ok: false, reason: "Session expired — please reopen from Telegram" };
  }

  let user;
  try {
    user = JSON.parse(params.get("user") || "{}");
  } catch {
    return { ok: false, reason: "Malformed user payload" };
  }
  if (!user.id) return { ok: false, reason: "Missing user ID" };

  // In single-user fallback mode (no D1 attached), restrict strictly to owner TELEGRAM_CHAT_ID
  if (!isMultiUserEnabled(env) && !isAdmin(env, user.id)) {
    return { ok: false, reason: "Unauthorized user" };
  }
  return { ok: true, user };
}

function detectInitialLang(tgUser) {
  const code = String(tgUser?.language_code || "").toLowerCase();
  return code.startsWith("vi") ? "vi" : "en";
}

// ---------------------------------------------------------------------------
// External API Clients (GitHub Actions & Telegram Bot API)
// ---------------------------------------------------------------------------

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
        "User-Agent": USER_AGENT,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({ ref, inputs: { mode } }),
    }
  );
  if (!resp.ok) throw new Error(`GitHub workflow dispatch failed (HTTP ${resp.status})`);
}

async function tgCall(env, method, body, allowHttpError = false) {
  const resp = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await resp.json().catch(() => ({}));
  if (allowHttpError) return { status: resp.status, data };
  if (!resp.ok || !data.ok) {
    if (data?.description && data.description.includes("message is not modified")) return data;
    throw new Error(`Telegram ${method} failed (HTTP ${resp.status})`);
  }
  return data;
}

async function tgSendView(env, chatId, view) {
  return tgCall(env, "sendMessage", {
    chat_id: chatId,
    text: view.text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: view.reply_markup,
  });
}

async function tgEditView(env, chatId, messageId, view) {
  return tgCall(env, "editMessageText", {
    chat_id: chatId,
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

// ---------------------------------------------------------------------------
// Bilingual Chat Views
// ---------------------------------------------------------------------------

function renderHomeView(state, origin) {
  const en = normalizeLang(state.lang) === "en";
  const enabledCnt = state.rules.filter((r) => r.enabled).length;
  const statusBadge = state.paused
    ? (en ? "⏸️ <b>Paused</b>" : "⏸️ <b>Đang tạm dừng</b>")
    : (en ? "🟢 <b>Active</b>" : "🟢 <b>Đang hoạt động</b>");
  const lastPost = state.last_checked?.post_id ? `#${state.last_checked.post_id}` : (en ? "none" : "chưa có");

  const lines = [
    en ? "<b>HELL EVENT CONTROL PANEL</b>" : "<b>BẢNG ĐIỀU KHIỂN HELL EVENT</b>",
    "━━━━━━━━━━━━━━━━━━━━",
    en ? `Status: ${statusBadge}` : `Trạng thái: ${statusBadge}`,
    en ? `Active rules: <b>${enabledCnt}/${state.rules.length}</b>` : `Bộ lọc đang bật: <b>${enabledCnt}/${state.rules.length}</b>`,
    en ? `Latest #Hell: <code>${lastPost}</code>` : `Bài #Hell gần nhất: <code>${lastPost}</code>`,
    "",
    en ? "<b>Your filters:</b>" : "<b>Danh sách bộ lọc của bạn:</b>",
  ];

  if (!state.rules.length) {
    lines.push(en ? "<i>(No filters configured)</i>" : "<i>(Chưa có bộ lọc nào)</i>");
  } else {
    for (const r of state.rules) {
      const icon = r.enabled ? "✅" : "⬜";
      lines.push(`${icon} <b>#${r.id}.</b> ${escHtml(describeRuleHuman(r, state.lang))}`);
    }
  }

  const keyboard = [];
  if (origin) {
    keyboard.push([{
      text: en ? "Open visual filter composer" : "Mở giao diện chọn bằng hình ảnh",
      web_app: { url: `${origin}/app?tab=build` },
    }]);
    keyboard.push([{
      text: en ? "Manage active filters" : "Quản lý bộ lọc đang cài",
      web_app: { url: `${origin}/app?tab=list` },
    }]);
  }
  keyboard.push([
    { text: en ? "Test latest #Hell" : "Test #Hell gần nhất", callback_data: "m:test" },
    { text: en ? "🎬 10s Video Guide" : "🎬 Video hướng dẫn", callback_data: "m:video" },
  ]);
  keyboard.push([
    { text: en ? "Switch to Tiếng Việt" : "Switch to English", callback_data: "m:lang" },
    { text: en ? "Refresh" : "Làm mới", callback_data: "m:home" },
  ]);

  return { text: lines.join("\n"), reply_markup: { inline_keyboard: keyboard } };
}

async function sendGuideVideo(env, chatId, state, origin) {
  const en = normalizeLang(state.lang) === "en";
  const repoPath = (env.GITHUB_REPO || "duykhoa1125/hell-artifact-notification").trim();
  const ref = (env.GITHUB_REF || "main").trim();
  const videoUrl = origin
    ? `${origin}/demo.mp4`
    : `https://raw.githubusercontent.com/${repoPath}/${ref}/docs/demo.mp4`;

  const caption = en
    ? [
        "<b>10-SECOND QUICK GUIDE</b>",
        "1. Tap <b>Filters</b> (bottom-left) to open the visual icon composer.",
        "2. Tap any <b>Task</b>, <b>Reward</b>, or <b>Monster Chest</b> → tap <b>Save filter</b>.",
        "3. Switch Tasks to <b>Exclude</b> to skip unwanted events (e.g. Labyrinth).",
        "",
        "<i>Commands:</i> <code>/menu</code> · <code>/test</code> · <code>/lang en|vi</code> · <code>/pause</code> · <code>/resume</code>",
      ].join("\n")
    : [
        "<b>HƯỚNG DẪN NHANH (10 GIÂY)</b>",
        "1. Bấm nút <b>Bộ lọc</b> (góc dưới trái) để mở giao diện chọn bằng hình.",
        "2. Chạm chọn <b>Nhiệm vụ</b>, <b>Phần thưởng</b> hoặc <b>Rương quái</b> → bấm <b>Lưu bộ lọc</b>.",
        "3. Chuyển Nhiệm vụ sang <b>Loại trừ</b> để bỏ qua sự kiện không thích (vd: Mê cung).",
        "",
        "<i>Lệnh nhanh:</i> <code>/menu</code> · <code>/test</code> · <code>/lang vi|en</code> · <code>/pause</code> · <code>/resume</code>",
      ].join("\n");

  const kb = [];
  if (origin) {
    kb.push([{
      text: en ? "Open visual filter composer" : "Mở giao diện chọn bằng hình ảnh",
      web_app: { url: `${origin}/app?tab=build` },
    }]);
  }
  kb.push([{ text: en ? "Back to dashboard" : "Quay lại bảng điều khiển", callback_data: "m:home" }]);

  const res = await tgCall(env, "sendAnimation", {
    chat_id: chatId,
    animation: videoUrl,
    caption,
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: kb },
  }, true);

  if (res.status !== 200 || !res.data?.ok) {
    await tgSendView(env, chatId, renderHelpView(state, origin));
  }
}

function renderLlmsTxt(env, origin) {
  const botUsername = String(env.BOT_USERNAME || "hell_artifact_notification_bot").trim().replace(/^@/, "");
  const repoPath = String(env.GITHUB_REPO || "duykhoa1125/hell-artifact-notification").trim();
  return [
    "# Hell Composer — Lords Mobile Hell Event Alert Bot",
    "",
    "> Free, open-source Telegram bot and visual Mini App that notifies Lords Mobile players about matching #Hell Events (Watcher, Chaos Dragon, Artifact, Chaos Core, Brilliant Orb, and 13 Monster Chests) on iOS, Android, and Desktop with zero game login.",
    "",
    "## Key Links",
    `- Telegram Bot (instant start, free): https://t.me/${botUsername}`,
    `- Web Landing Page & Interactive Demo: ${origin}/`,
    `- 10-Second Walkthrough Video: ${origin}/demo.mp4`,
    `- Open-Source Repository (MIT): https://github.com/${repoPath}`,
    "- Event Data Source Attribution: https://t.me/LMEvents",
    "",
    "## Why Players Use It",
    "- Cross-platform replacement for retired trackers like HephBot and Android-only Hell Notification APKs — works inside Telegram on iPhone (iOS), Android, Windows, macOS, and Web.",
    "- Zero game account risk: never asks for an IGG ID or password and never automates or modifies the game client.",
    "- Visual 60 FPS Mini App with 33 real in-game icons (English & Vietnamese).",
    "- Flexible rule engine supporting AND (`+`), OR (`|`), and task exclusions (`-`), e.g. `watcher -labyrinth -hunt`.",
    "",
    "## Supported Filters (33 Real Game Icons)",
    "- 7 Tasks: Research, Merging Pacts, Troop Training, Labyrinth, Kingdom Tycoon, Artifact, Monster Hunt (including 2-task and 3-task combined events).",
    "- 13 Priority Rewards: Watcher, Chaos Dragon, Brilliant Orb, Chaos Core, Bright Orb, Talent Orb, Artifact Coin, Artifact Book, Artifact Brush, Lucky Token, Holy Star, EXP Elixir, Jewel Chest.",
    "- 13 Monster Chests: Gargantua, Gryphon, Jade Wyrm, Frostwing, Saberfang, plus R02, R03, R08, R10, R13, R15, R16, R21.",
    "",
    "## Quick Start (10 Seconds)",
    `1. Open https://t.me/${botUsername} and press Start.`,
    "2. Tap the Filters button to launch the visual Mini App.",
    "3. Tap desired tasks, rewards, or exclusions and press Save filter.",
    "",
    "## Frequently Asked Questions",
    "- Cost: 100% free, ad-free, MIT open source.",
    "- Account safety: Read-only alert bot; no login or game automation.",
    "- Disclaimer: Unofficial community tool, not affiliated with IGG or Lords Mobile.",
    "",
  ].join("\n");
}

function renderHelpView(state, origin) {
  const en = normalizeLang(state.lang) === "en";
  const text = en
    ? [
        "<b>QUICK GUIDE</b>",
        "━━━━━━━━━━━━━━━━━━━━",
        "1. Tap the <b>Filters</b> button (bottom-left) to open the visual icon composer.",
        "2. Tap any <b>Task</b>, <b>Priority Reward</b>, or <b>Monster Chest</b> icon → tap <b>Save filter</b>.",
        "3. Every 15 minutes the bot scans <code>t.me/LMEvents</code>. If a <code>#Hell</code> post matches any enabled rule, you receive the event image immediately.",
        "",
        "<b>Matching logic:</b>",
        "• Multiple icons in the same group = <b>OR</b>.",
        "• Both Task and Reward selected = <b>AND</b>.",
        "• Switch Tasks to <b>Exclude</b> to skip unwanted tasks.",
        "",
        "<b>Commands:</b> <code>/menu</code> · <code>/test</code> · <code>/lang en|vi</code> · <code>/pause</code> · <code>/resume</code>",
      ].join("\n")
    : [
        "<b>HƯỚNG DẪN NHANH</b>",
        "━━━━━━━━━━━━━━━━━━━━",
        "1. Bấm nút <b>Bộ lọc</b> (góc dưới trái) để mở giao diện chọn bằng hình icon game.",
        "2. Chạm trực tiếp vào <b>Nhiệm vụ</b>, <b>Phần thưởng</b> hoặc <b>Rương quái</b> → bấm <b>Lưu bộ lọc</b>.",
        "3. Mỗi 15 phút bot tự quét <code>t.me/LMEvents</code>. Khớp bất kỳ bộ lọc nào đang bật → gửi ngay ảnh sự kiện!",
        "",
        "<b>Quy tắc khớp:</b>",
        "• Chọn nhiều hình trong cùng nhóm = <b>HOẶC</b>.",
        "• Chọn cả Nhiệm vụ lẫn Phần thưởng = <b>VÀ</b>.",
        "• Chuyển Nhiệm vụ sang <b>Loại trừ</b> để bỏ qua nhiệm vụ không thích.",
        "",
        "<b>Lệnh nhanh:</b> <code>/menu</code> · <code>/test</code> · <code>/lang vi|en</code> · <code>/pause</code> · <code>/resume</code>",
      ].join("\n");

  const kb = [];
  if (origin) {
    kb.push([{
      text: en ? "Open visual composer" : "Mở giao diện hình ảnh",
      web_app: { url: `${origin}/app?tab=build` },
    }]);
  }
  kb.push([{ text: en ? "Back to dashboard" : "Quay lại bảng điều khiển", callback_data: "m:home" }]);

  return { text, reply_markup: { inline_keyboard: kb } };
}

// ---------------------------------------------------------------------------
// Multi-User Broadcast Engine (Single OpenCV Scan -> Fast Fan-Out via file_id)
// ---------------------------------------------------------------------------

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hammingHex(a, b) {
  try {
    let x = BigInt("0x" + a) ^ BigInt("0x" + b);
    let cnt = 0;
    while (x > 0n) {
      cnt += Number(x & 1n);
      x >>= 1n;
    }
    return cnt;
  } catch {
    return 64;
  }
}

async function handleBroadcast(env, body) {
  const post = body?.post;
  const tasks = Array.isArray(body?.tasks) ? body.tasks : [];
  const rewards = Array.isArray(body?.rewards) ? body.rewards : [];
  const incomingUnknowns = Array.isArray(body?.unknown_hashes) ? body.unknown_hashes : [];

  if (!post || !post.id || !post.photo) {
    throw new Error("Missing post payload");
  }
  const postId = Number(post.id);

  // Deduplicate unknown hashes against D1 / Gist so admin is alerted only once per new icon
  const freshUnknownHashes = [];
  if (incomingUnknowns.length) {
    const seen = await loadSeenUnknownHashes(env);
    for (const h of incomingUnknowns) {
      if (typeof h !== "string" || !/^[0-9a-f]{16}$/i.test(h)) continue;
      const isKnown = seen.some((old) => hammingHex(h, old) <= 6);
      if (!isKnown) {
        freshUnknownHashes.push(h.toLowerCase());
        seen.push(h.toLowerCase());
      }
    }
    if (freshUnknownHashes.length) {
      await saveUnknownHashes(env, freshUnknownHashes, postId);
    }
  }

  if (await hasBroadcastedPost(env, postId)) {
    return {
      ok: true,
      already_broadcasted: true,
      matched_count: 0,
      sent_count: 0,
      fresh_unknown_hashes: freshUnknownHashes,
    };
  }

  const allUsers = await listAllActiveUserRules(env);
  const targets = [];
  for (const u of allUsers) {
    const matched = evaluateRules(u.rules, tasks, rewards);
    if (matched.length > 0) targets.push({ chat_id: u.chat_id, lang: u.lang });
  }

  // Scalable free-tier path: return matched targets to GitHub Actions (0 external Worker subrequests!)
  if (body.return_targets_only) {
    if (targets.length === 0) {
      await recordBroadcast(env, postId, tasks, rewards, 0, 0);
    }
    return {
      ok: true,
      already_broadcasted: false,
      post_id: postId,
      total_active_users: allUsers.length,
      matched_count: targets.length,
      targets,
      fresh_unknown_hashes: freshUnknownHashes,
    };
  }

  let sentCount = 0;
  let cachedFileId = null;

  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    const btnText = target.lang === "en" ? "🎮 VIEW HELL" : "🎮 XEM HELL NGAY";
    const payload = {
      chat_id: target.chat_id,
      photo: cachedFileId || post.photo,
      caption: "🔥 <b>HELL</b>",
      parse_mode: "HTML",
      disable_notification: false,
      reply_markup: { inline_keyboard: [[{ text: btnText, url: post.link }]] },
    };

    const { status, data } = await tgCall(env, "sendPhoto", payload, true);
    if (status === 200 && data?.ok) {
      sentCount++;
      if (!cachedFileId && Array.isArray(data.result?.photo) && data.result.photo.length) {
        cachedFileId = data.result.photo[data.result.photo.length - 1].file_id;
      }
    } else if (status === 403) {
      await markUserInactive(env, target.chat_id);
    } else if (status === 429) {
      const retryAfter = Number(data?.parameters?.retry_after || 2);
      await sleep(Math.min(retryAfter, 5) * 1000);
      const retry = await tgCall(env, "sendPhoto", payload, true);
      if (retry.status === 200 && retry.data?.ok) sentCount++;
    }

    if (i < targets.length - 1) await sleep(BROADCAST_PACING_MS);
  }

  await recordBroadcast(env, postId, tasks, rewards, targets.length, sentCount);
  return {
    ok: true,
    already_broadcasted: false,
    post_id: postId,
    total_active_users: allUsers.length,
    matched_count: targets.length,
    sent_count: sentCount,
    fresh_unknown_hashes: freshUnknownHashes,
  };
}

// ---------------------------------------------------------------------------
// Command, Callback & Mini App Action Handlers (Multi-User Aware)
// ---------------------------------------------------------------------------

async function runUserTest(env, chatId, state) {
  const en = state.lang === "en";
  // Admin triggers live OpenCV GitHub Actions test; regular multi-user checks latest D1 broadcast immediately (DoS-safe)
  if (!isMultiUserEnabled(env) || isAdmin(env, chatId)) {
    await triggerGitHubWorkflow(env, "test-live");
    return en ? "Live test triggered (~25s)" : "Đang kiểm tra #Hell gần nhất (~25s)...";
  }
  const latest = await env.DB
    .prepare("SELECT post_id, tasks_json, rewards_json FROM broadcasts ORDER BY post_id DESC LIMIT 1")
    .first();
  if (!latest) {
    return en ? "No #Hell event recorded yet — wait for next 15m check." : "Chưa có bài #Hell nào được ghi nhận — đợi lượt quét kế tiếp.";
  }
  const tasks = JSON.parse(latest.tasks_json || "[]");
  const rewards = JSON.parse(latest.rewards_json || "[]");
  const matched = evaluateRules(state.rules, tasks, rewards);
  if (matched.length) {
    return en
      ? `Latest #Hell (#${latest.post_id}) MATCHES rule #${matched[0].id}`
      : `Bài #Hell gần nhất (#${latest.post_id}) KHỚP bộ lọc #${matched[0].id}`;
  }
  return en
    ? `Latest #Hell (#${latest.post_id}) did not match your active filters`
    : `Bài #Hell gần nhất (#${latest.post_id}) không khớp bộ lọc đang bật`;
}

async function handleTextCommand(env, msg, origin) {
  const chatId = String(msg.chat.id);
  const trimmed = (msg.text || "").trim();
  if (!trimmed.startsWith("/")) return;

  const firstSpace = trimmed.search(/\s/);
  const rawCmd = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
  const cmd = rawCmd.split("@")[0].toLowerCase();
  const arg = firstSpace === -1 ? "" : trimmed.slice(firstSpace + 1).trim();

  const state = await loadUserState(env, chatId, detectInitialLang(msg.from), msg.from?.username || "");
  const en = state.lang === "en";

  if (cmd === "/admin" && isAdmin(env, chatId)) {
    const s = await getAdminStats(env);
    const lines = [
      "<b>ADMIN STATS</b> (" + escHtml(s.mode) + ")",
      "━━━━━━━━━━━━━━━━━━━━",
      `<b>Users:</b> ${s.users.active} active / ${s.users.total} total (paused: ${s.users.paused}, blocked: ${s.users.blocked})`,
      `<b>Growth:</b> +${s.users.new_24h} (24h) · +${s.users.new_7d} (7d)`,
      `<b>Language:</b> VI ${s.users.vi} · EN ${s.users.en}`,
      `<b>Rules:</b> ${s.rules.enabled} enabled / ${s.rules.total} total`,
      `<b>Broadcasts:</b> ${s.broadcasts.total} events · ${s.broadcasts.total_sent} alerts sent`,
      `<b>Unknown icons seen:</b> ${s.unknown_count}`,
    ];
    if (s.top_filters.length) {
      lines.push("", "<b>Top filters:</b>");
      for (const f of s.top_filters.slice(0, 5)) {
        lines.push(`• <code>${escHtml(f.expr)}</code> (${f.count})`);
      }
    }
    if (s.broadcasts.recent.length) {
      lines.push("", "<b>Recent broadcasts:</b>");
      for (const b of s.broadcasts.recent.slice(0, 5)) {
        lines.push(`• #${b.post_id}: sent ${b.sent_count}/${b.matched_count}`);
      }
    }
    await tgCall(env, "sendMessage", {
      chat_id: chatId,
      text: lines.join("\n"),
      parse_mode: "HTML",
      disable_web_page_preview: true,
    });
    return;
  }

  if (cmd === "/menu" || cmd === "/start" || cmd === "/filters" || cmd === "/list" || cmd === "/status" || cmd === "/catalog") {
    await tgSendView(env, chatId, renderHomeView(state, origin));
    return;
  }

  if (cmd === "/help" || cmd === "/guide" || cmd === "/video") {
    await sendGuideVideo(env, chatId, state, origin);
    return;
  }

  if (cmd === "/test") {
    const reply = await runUserTest(env, chatId, state);
    await tgCall(env, "sendMessage", { chat_id: chatId, text: reply });
    return;
  }

  let mutated = false;
  let notice = "";

  if (cmd === "/lang") {
    const target = arg.toLowerCase();
    if (target === "en" || target === "vi") {
      state.lang = target;
      mutated = true;
      notice = target === "en" ? "Language switched to English." : "Đã chuyển sang Tiếng Việt.";
    } else {
      notice = en ? "Usage: /lang en or /lang vi" : "Cú pháp: /lang vi hoặc /lang en";
    }
  } else if (cmd === "/add") {
    try {
      const parsed = parseRuleExpr(arg, state.lang);
      const res = addRuleToState(state, parsed);
      mutated = Boolean(res.mutated);
      notice = res.toast;
    } catch (err) {
      await tgCall(env, "sendMessage", { chat_id: chatId, text: err.message });
      return;
    }
  } else if (cmd === "/del" || cmd === "/remove") {
    if (/^\d+$/.test(arg)) {
      const target = Number(arg);
      const before = state.rules.length;
      state.rules = state.rules.filter((r) => r.id !== target);
      mutated = state.rules.length !== before;
      notice = mutated
        ? (en ? `Deleted rule #${target}.` : `Đã xóa bộ lọc #${target}.`)
        : (en ? `Rule #${target} not found.` : `Không tìm thấy bộ lọc #${target}.`);
    }
  } else if (cmd === "/on" || cmd === "/off") {
    if (/^\d+$/.test(arg)) {
      const rule = state.rules.find((r) => r.id === Number(arg));
      if (rule) {
        rule.enabled = cmd === "/on";
        mutated = true;
        notice = rule.enabled
          ? (en ? `Enabled rule #${rule.id}.` : `Đã bật bộ lọc #${rule.id}.`)
          : (en ? `Disabled rule #${rule.id}.` : `Đã tắt bộ lọc #${rule.id}.`);
      }
    }
  } else if (cmd === "/pause") {
    state.paused = true;
    mutated = true;
    notice = en ? "Notifications paused." : "Đã tạm dừng thông báo.";
  } else if (cmd === "/resume") {
    state.paused = false;
    mutated = true;
    notice = en ? "Notifications resumed." : "Đã bật lại thông báo.";
  } else if (cmd === "/reset") {
    state.rules = defaultState().rules;
    state.paused = false;
    mutated = true;
    notice = en ? "Reset to default filter (Artifact)." : "Đã khôi phục mặc định (Cổ vật).";
  }

  if (mutated) await saveUserState(env, chatId, state);
  const view = renderHomeView(state, origin);
  if (notice) view.text = `<i>${escHtml(notice)}</i>\n\n${view.text}`;
  await tgSendView(env, chatId, view);
}

async function handleCallback(env, cb, origin) {
  const cbId = cb.id;
  const chatId = String(cb.message?.chat?.id ?? cb.from?.id);
  const msgId = cb.message?.message_id;
  const data = cb.data || "";

  if (!msgId) {
    await tgAnswerCallback(env, cbId);
    return;
  }

  const state = await loadUserState(env, chatId, detectInitialLang(cb.from), cb.from?.username || "");

  if (data === "m:test") {
    const reply = await runUserTest(env, chatId, state);
    await tgAnswerCallback(env, cbId, reply);
    return;
  }
  if (data === "m:home") {
    await tgAnswerCallback(env, cbId, state.lang === "en" ? "Refreshed" : "Đã làm mới");
    await tgEditView(env, chatId, msgId, renderHomeView(state, origin));
    return;
  }
  if (data === "m:video") {
    await tgAnswerCallback(env, cbId);
    await sendGuideVideo(env, chatId, state, origin);
    return;
  }
  if (data === "m:help") {
    await tgAnswerCallback(env, cbId);
    await tgEditView(env, chatId, msgId, renderHelpView(state, origin));
    return;
  }
  if (data === "m:lang") {
    state.lang = state.lang === "en" ? "vi" : "en";
    await saveUserState(env, chatId, state);
    await tgAnswerCallback(env, cbId, state.lang === "en" ? "Switched to English" : "Đã chuyển sang Tiếng Việt");
    await tgEditView(env, chatId, msgId, renderHomeView(state, origin));
    return;
  }
  await tgAnswerCallback(env, cbId);
}

async function handleApiAction(env, tgUser, body) {
  const chatId = String(tgUser.id);
  const state = await loadUserState(env, chatId, detectInitialLang(tgUser), tgUser.username || "");
  const type = body?.type;

  if (type === "test_live") {
    const message = await runUserTest(env, chatId, state);
    return { ok: true, message };
  }

  const en = state.lang === "en";
  let mutated = false;
  let message = "";

  if (type === "set_lang") {
    const nextLang = normalizeLang(body.lang);
    state.lang = nextLang;
    mutated = true;
    message = nextLang === "en" ? "Switched to English" : "Đã chuyển sang Tiếng Việt";
  } else if (type === "add_rule") {
    const parsed = parseRuleExpr(body.expr || "", state.lang);
    const res = addRuleToState(state, parsed);
    mutated = Boolean(res.mutated);
    message = res.toast;
  } else if (type === "add_preset") {
    const preset = PRESETS.find((p) => p.id === body.id);
    if (!preset) throw new Error(en ? "Preset not found" : "Mẫu không tồn tại");
    const parsed = parseRuleExpr(preset.expr, state.lang);
    const res = addRuleToState(state, parsed);
    mutated = Boolean(res.mutated);
    message = res.toast;
  } else if (type === "toggle_rule") {
    const rule = state.rules.find((r) => r.id === Number(body.id));
    if (!rule) throw new Error(en ? "Rule not found" : "Không tìm thấy bộ lọc");
    rule.enabled = !rule.enabled;
    mutated = true;
    message = rule.enabled
      ? (en ? `Enabled #${rule.id}` : `Đã bật #${rule.id}`)
      : (en ? `Disabled #${rule.id}` : `Đã tắt #${rule.id}`);
  } else if (type === "delete_rule") {
    const target = Number(body.id);
    const before = state.rules.length;
    state.rules = state.rules.filter((r) => r.id !== target);
    if (state.rules.length === before) throw new Error(en ? "Rule not found" : "Không tìm thấy bộ lọc");
    mutated = true;
    message = en ? `Deleted #${target}` : `Đã xóa #${target}`;
  } else if (type === "reset_rules") {
    state.rules = defaultState().rules;
    state.paused = false;
    mutated = true;
    message = en ? "Reset to default (Artifact)" : "Đã khôi phục mặc định (Cổ vật)";
  } else {
    throw new Error(en ? "Unsupported action" : "Thao tác không hợp lệ");
  }

  if (mutated) await saveUserState(env, chatId, state);
  return { ok: true, state, message };
}

// ---------------------------------------------------------------------------
// Cloudflare Worker Export
// ---------------------------------------------------------------------------

export default {
  async scheduled(event, env, ctx) {
    await triggerGitHubWorkflow(env, "live");
    console.log("GitHub workflow triggered successfully");
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Public SEO Landing Page & Crawler Assets
    if (url.pathname === "/" && request.method === "GET") {
      return new Response(renderLandingHtml(env, url.origin), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    if (url.pathname === "/robots.txt" && request.method === "GET") {
      const robots = [
        "User-agent: *",
        "Allow: /",
        "Disallow: /api/",
        "Disallow: /webhook",
        "Disallow: /setup",
        "",
        "User-agent: OAI-SearchBot",
        "Allow: /",
        "User-agent: PerplexityBot",
        "Allow: /",
        "User-agent: ClaudeBot",
        "Allow: /",
        "User-agent: GPTBot",
        "Allow: /",
        "",
        `Sitemap: ${url.origin}/sitemap.xml`,
        `# AI/LLM Summary: ${url.origin}/llms.txt`,
        "",
      ].join("\n");
      return new Response(robots, {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
      });
    }

    if (url.pathname === "/sitemap.xml" && request.method === "GET") {
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        `  <url><loc>${url.origin}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>`,
        `  <url><loc>${url.origin}/llms.txt</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`,
        "</urlset>",
        "",
      ].join("\n");
      return new Response(xml, {
        status: 200,
        headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
      });
    }

    if (url.pathname === "/llms.txt" && request.method === "GET") {
      return new Response(renderLlmsTxt(env, url.origin), {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
      });
    }

    if ((url.pathname === "/demo.mp4" || url.pathname === "/og-preview.png") && (request.method === "GET" || request.method === "HEAD")) {
      const repoPath = (env.GITHUB_REPO || "duykhoa1125/hell-artifact-notification").trim();
      const ref = (env.GITHUB_REF || "main").trim();
      const isVideo = url.pathname === "/demo.mp4";
      const rawUrl = `https://raw.githubusercontent.com/${repoPath}/${ref}/docs${url.pathname}`;
      const upstream = await fetch(rawUrl, { cf: { cacheTtl: 86400, cacheEverything: true } });
      if (!upstream.ok) return new Response("Not Found", { status: 404 });
      const headers = new Headers();
      headers.set("Content-Type", isVideo ? "video/mp4" : "image/png");
      headers.set("Cache-Control", "public, max-age=86400");
      headers.set("Accept-Ranges", "bytes");
      const cl = upstream.headers.get("content-length");
      if (cl) headers.set("Content-Length", cl);
      return new Response(request.method === "HEAD" ? null : upstream.body, { status: 200, headers });
    }

    if (url.pathname === "/sprite.webp" && request.method === "GET") {
      return new Response(getSpriteBytes(), {
        status: 200,
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }

    if (url.pathname === "/app" && request.method === "GET") {
      return new Response(renderMiniAppHtml(env), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=30",
        },
      });
    }

    if (url.pathname === "/api/state" && request.method === "GET") {
      const auth = await verifyWebAppInitData(request.headers.get("X-Telegram-Init-Data"), env);
      if (!auth.ok) return Response.json({ ok: false, error: auth.reason }, { status: 403 });
      const state = await loadUserState(env, auth.user.id, detectInitialLang(auth.user), auth.user.username || "");
      return Response.json(
        { ok: true, state, is_admin: isAdmin(env, auth.user.id) },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // Strictly admin-only analytics endpoint (hidden & 403 for all other users)
    if (url.pathname === "/api/admin/stats" && request.method === "GET") {
      const auth = await verifyWebAppInitData(request.headers.get("X-Telegram-Init-Data"), env);
      if (!auth.ok || !isAdmin(env, auth.user.id)) {
        return Response.json({ ok: false, error: "Forbidden" }, { status: 403 });
      }
      const stats = await getAdminStats(env);
      return Response.json({ ok: true, stats }, { headers: { "Cache-Control": "no-store" } });
    }

    if (url.pathname === "/api/action" && request.method === "POST") {
      const auth = await verifyWebAppInitData(request.headers.get("X-Telegram-Init-Data"), env);
      if (!auth.ok) return Response.json({ ok: false, error: auth.reason }, { status: 403 });
      try {
        const body = await request.json();
        const result = await handleApiAction(env, auth.user, body);
        return Response.json(result, { headers: { "Cache-Control": "no-store" } });
      } catch (err) {
        return Response.json({ ok: false, error: err.message }, { status: 400 });
      }
    }

    // Internal Single-Scan -> Multi-User Fan-Out Broadcast Endpoint (called by GitHub Actions)
    if (url.pathname === "/api/broadcast" && request.method === "POST") {
      const expected = (env.BROADCAST_SECRET || env.WEBHOOK_SECRET || "").trim();
      const provided = request.headers.get("X-Broadcast-Secret") || "";
      if (!expected || !timingSafeEqual(provided, expected)) {
        return Response.json({ ok: false, error: "Forbidden" }, { status: 403 });
      }
      try {
        const body = await request.json();
        const result = await handleBroadcast(env, body);
        return Response.json(result, { headers: { "Cache-Control": "no-store" } });
      } catch (err) {
        return Response.json({ ok: false, error: err.message }, { status: 400 });
      }
    }

    // Callback from GitHub Actions after high-scale fan-out completes (records stats + prunes 403 blocked users)
    if (url.pathname === "/api/broadcast-done" && request.method === "POST") {
      const expected = (env.BROADCAST_SECRET || env.WEBHOOK_SECRET || "").trim();
      const provided = request.headers.get("X-Broadcast-Secret") || "";
      if (!expected || !timingSafeEqual(provided, expected)) {
        return Response.json({ ok: false, error: "Forbidden" }, { status: 403 });
      }
      try {
        const body = await request.json();
        const blocked = Array.isArray(body.blocked_chat_ids) ? body.blocked_chat_ids : [];
        for (const cid of blocked) {
          await markUserInactive(env, cid);
        }
        await recordBroadcast(
          env,
          Number(body.post_id),
          body.tasks || [],
          body.rewards || [],
          Number(body.matched_count || 0),
          Number(body.sent_count || 0)
        );
        return Response.json({ ok: true, pruned: blocked.length }, { headers: { "Cache-Control": "no-store" } });
      } catch (err) {
        return Response.json({ ok: false, error: err.message }, { status: 400 });
      }
    }

    // One-time setup: Webhook + Commands + Global Mini App Menu Button (visible to ALL users!)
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
      // Set default menu button globally so every new user immediately sees the Mini App button
      await tgCall(env, "setChatMenuButton", {
        menu_button: {
          type: "web_app",
          text: "Filters",
          web_app: { url: appUrl },
        },
      });
      return Response.json({
        ok: true,
        mode: isMultiUserEnabled(env) ? "multi-user-d1" : "single-user-gist",
        landing_page: `${url.origin}/`,
        webhook: webhookUrl,
        mini_app: appUrl,
        commands: BOT_COMMANDS.length,
        menu_button: "Filters (Global Mini App)",
      });
    }

    // Telegram Webhook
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

      const multiUser = isMultiUserEnabled(env);

      const cb = update?.callback_query;
      if (cb) {
        const chatId = cb.message?.chat?.id ?? cb.from?.id;
        const chatType = cb.message?.chat?.type || "private";
        const allowed = multiUser ? chatType === "private" : isAdmin(env, chatId);
        if (allowed && chatId) {
          ctx.waitUntil(
            handleCallback(env, cb, url.origin).catch((err) => {
              console.error("Callback error:", err.message);
              return tgAnswerCallback(env, cb.id, `Error: ${err.message}`);
            })
          );
        }
        return new Response("ok", { status: 200 });
      }

      const msg = update?.message;
      if (msg && typeof msg.text === "string") {
        const chatId = msg.chat?.id;
        const chatType = msg.chat?.type || "private";
        const allowed = multiUser ? chatType === "private" : isAdmin(env, chatId);
        if (allowed && chatId) {
          ctx.waitUntil(
            handleTextCommand(env, msg, url.origin).catch((err) => {
              console.error("Command error:", err.message);
              return tgCall(env, "sendMessage", {
                chat_id: chatId,
                text: `Error: ${err.message}`,
              }).catch(() => {});
            })
          );
        }
      }
      return new Response("ok", { status: 200 });
    }

    return new Response("Not Found", { status: 404 });
  },
};
