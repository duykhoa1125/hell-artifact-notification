/**
 * Cloudflare Worker entrypoint:
 *   - scheduled() : triggers GitHub Actions workflow_dispatch (mode=live)
 *   - /sprite.webp: immutable edge-cached WebP sprite for all 33 game icons
 *   - /app        : responsive bilingual (VI/EN) Telegram Mini App
 *   - /api/*      : HMAC-SHA256 authenticated Mini App API backed by Private GitHub Gist
 *   - /webhook    : instant Telegram Bot webhook (slash commands + inline buttons)
 *   - /setup      : secret-protected one-time Telegram webhook & menu registration
 */

import {
  addRuleToState,
  BOT_COMMANDS,
  defaultState,
  describeRuleHuman,
  escHtml,
  GIST_FILENAME,
  normalizeLang,
  normalizeState,
  parseRuleExpr,
  PRESETS,
} from "./catalog.js";
import { renderMiniAppHtml } from "./miniapp.js";
import { SPRITE_WEBP_B64 } from "./sprite.js";

const WEBAPP_MAX_AGE_SECONDS = 86400; // 24 hours
const USER_AGENT = "hell-event-worker/4.0";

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
  if (String(user.id || "") !== String(env.TELEGRAM_CHAT_ID)) {
    return { ok: false, reason: "Unauthorized user" };
  }
  return { ok: true, user };
}

// ---------------------------------------------------------------------------
// External API Clients (GitHub Gist, GitHub Actions, Telegram Bot API)
// ---------------------------------------------------------------------------

function resolveRepoPath(env) {
  const repo = (env.GITHUB_REPO || "").trim();
  const owner = (env.GITHUB_OWNER || "").trim();
  if (repo.includes("/")) return repo;
  if (owner && repo) return `${owner}/${repo}`;
  throw new Error("Missing GITHUB_REPO (expected 'owner/repo')");
}

function githubHeaders(token, hasJsonBody = false) {
  const h = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": USER_AGENT,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (hasJsonBody) h["Content-Type"] = "application/json";
  return h;
}

async function gistLoad(env) {
  const resp = await fetch(`https://api.github.com/gists/${env.GIST_ID}`, {
    headers: githubHeaders(env.GIST_TOKEN),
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
    headers: githubHeaders(env.GIST_TOKEN, true),
    body: JSON.stringify({
      files: { [GIST_FILENAME]: { content: JSON.stringify(state, null, 2) + "\n" } },
    }),
  });
  if (!resp.ok) throw new Error(`Gist write failed: HTTP ${resp.status}`);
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
      headers: githubHeaders(ghToken, true),
      body: JSON.stringify({ ref, inputs: { mode } }),
    }
  );
  if (!resp.ok) throw new Error(`GitHub workflow dispatch failed (HTTP ${resp.status})`);
}

async function tgCall(env, method, body) {
  const resp = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.ok) {
    if (data?.description && data.description.includes("message is not modified")) return data;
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
    en ? "<b>Current filters:</b>" : "<b>Danh sách bộ lọc hiện tại:</b>",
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
    { text: en ? "Refresh" : "Làm mới", callback_data: "m:home" },
  ]);
  keyboard.push([
    { text: en ? "Switch to Tiếng Việt" : "Switch to English", callback_data: "m:lang" },
    { text: en ? "Help" : "Hướng dẫn", callback_data: "m:help" },
  ]);

  return { text: lines.join("\n"), reply_markup: { inline_keyboard: keyboard } };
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
// Command, Callback & Mini App Action Handlers
// ---------------------------------------------------------------------------

async function handleTextCommand(env, text, origin) {
  const trimmed = (text || "").trim();
  if (!trimmed.startsWith("/")) return;

  const firstSpace = trimmed.search(/\s/);
  const rawCmd = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
  const cmd = rawCmd.split("@")[0].toLowerCase();
  const arg = firstSpace === -1 ? "" : trimmed.slice(firstSpace + 1).trim();

  const state = await gistLoad(env);
  const en = state.lang === "en";

  if (cmd === "/menu" || cmd === "/start" || cmd === "/filters" || cmd === "/list" || cmd === "/status" || cmd === "/catalog") {
    await tgSendView(env, renderHomeView(state, origin));
    return;
  }

  if (cmd === "/help") {
    await tgSendView(env, renderHelpView(state, origin));
    return;
  }

  if (cmd === "/test") {
    await tgCall(env, "sendMessage", {
      chat_id: env.TELEGRAM_CHAT_ID,
      text: en ? "Testing the latest #Hell post (~20–30s)..." : "Đang kiểm tra bài #Hell gần nhất (~20–30 giây)...",
    });
    await triggerGitHubWorkflow(env, "test-live");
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
      await tgCall(env, "sendMessage", { chat_id: env.TELEGRAM_CHAT_ID, text: err.message });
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

  if (mutated) await gistSave(env, state);
  const view = renderHomeView(state, origin);
  if (notice) view.text = `<i>${escHtml(notice)}</i>\n\n${view.text}`;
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

  if (data === "m:test") {
    await tgAnswerCallback(env, cbId, "Testing latest #Hell (~25s)...");
    await triggerGitHubWorkflow(env, "test-live");
    return;
  }

  const state = await gistLoad(env);
  if (data === "m:home") {
    await tgAnswerCallback(env, cbId, state.lang === "en" ? "Refreshed" : "Đã làm mới");
    await tgEditView(env, msgId, renderHomeView(state, origin));
    return;
  }
  if (data === "m:help") {
    await tgAnswerCallback(env, cbId);
    await tgEditView(env, msgId, renderHelpView(state, origin));
    return;
  }
  if (data === "m:lang") {
    state.lang = state.lang === "en" ? "vi" : "en";
    await gistSave(env, state);
    await tgAnswerCallback(env, cbId, state.lang === "en" ? "Switched to English" : "Đã chuyển sang Tiếng Việt");
    await tgEditView(env, msgId, renderHomeView(state, origin));
    return;
  }
  await tgAnswerCallback(env, cbId);
}

async function handleApiAction(env, body) {
  const type = body?.type;
  if (type === "test_live") {
    await triggerGitHubWorkflow(env, "test-live");
    return { ok: true, message: "Test triggered (~25s)" };
  }

  const state = await gistLoad(env);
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

  if (mutated) await gistSave(env, state);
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
      return new Response(renderMiniAppHtml(), {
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
      const state = await gistLoad(env);
      return Response.json({ ok: true, state }, { headers: { "Cache-Control": "no-store" } });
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
          text: "Filters",
          web_app: { url: appUrl },
        },
      });
      return Response.json({
        ok: true,
        webhook: webhookUrl,
        mini_app: appUrl,
        commands: BOT_COMMANDS.length,
        menu_button: "Filters (Mini App)",
      });
    }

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
              return tgAnswerCallback(env, cb.id, `Error: ${err.message}`);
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
              text: `Command error: ${err.message}`,
            }).catch(() => {});
          })
        );
      }
      return new Response("ok", { status: 200 });
    }

    return new Response("OK", { status: 200 });
  },
};
