/**
 * Bilingual (EN / VI) SEO-optimized 1-page Landing Page served at GET /
 * on the Cloudflare Worker (and mirrored as static docs/index.html for Cloudflare Pages).
 */

import { REWARDS, TASKS } from "./catalog.js";
import { SPRITE_H, SPRITE_VERSION, SPRITE_W } from "./sprite.js";

export function renderLandingHtml(env = {}, origin = "") {
  const botUsername = String(env.BOT_USERNAME || "hell_artifact_notification_bot").trim().replace(/^@/, "");
  const repoPath = String(env.GITHUB_REPO || "duykhoa1125/hell-artifact-notification").trim();
  const donateUrl = String(env.DONATE_URL || "").trim();
  const canonical = origin ? `${origin}/` : `https://hell-artifact-scheduler.duykhoa1125.workers.dev/`;
  const spriteUrl = `/sprite.webp?v=${SPRITE_VERSION}`;

  const taskBgW = ((SPRITE_W / 80) * 100).toFixed(4);
  const taskBgH = ((SPRITE_H / 36) * 100).toFixed(4);
  const rewBgW = ((SPRITE_W / 53) * 100).toFixed(4);
  const rewBgH = ((SPRITE_H / 53) * 100).toFixed(4);

  const spriteCss = [];
  for (const t of TASKS) {
    const px = (((t.idx * 82) / (SPRITE_W - 80)) * 100).toFixed(4);
    spriteCss.push(`.sp-t-${t.idx}{background-position:${px}% 0%}`);
  }
  for (const r of REWARDS) {
    const col = r.idx % 10;
    const row = Math.floor(r.idx / 10);
    const px = (((col * 55) / (SPRITE_W - 53)) * 100).toFixed(4);
    const py = (((38 + row * 55) / (SPRITE_H - 53)) * 100).toFixed(4);
    spriteCss.push(`.sp-r-${r.idx}{background-position:${px}% ${py}%}`);
  }

  const taskCardsHtml = TASKS.map(
    (t) =>
      `<div class="demo-task"><div class="art sp-t sp-t-${t.idx}"></div><span data-en="${t.en}" data-vi="${t.vi}">${t.en}</span></div>`
  ).join("");

  const rewardCardsHtml = REWARDS.filter((r) => r.group === "priority")
    .map(
      (r) =>
        `<div class="demo-icon"><div class="art sp-r sp-r-${r.idx}"></div><span data-en="${r.en}" data-vi="${r.vi}">${r.en}</span></div>`
    )
    .join("");

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Hell Composer — Lords Mobile Hell Event Alert Bot",
    applicationCategory: "GameApplication",
    operatingSystem: "Telegram (iOS, Android, Web, Desktop)",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description:
      "Free Telegram bot and Mini App for Lords Mobile Hell Event alerts. Filter Watcher, Chaos Dragon, Artifact, Chaos Core, Brilliant Orb, and Monster Chests with real in-game icons — no game login required.",
    url: canonical,
  });

  const donateBtn = donateUrl
    ? `<a class="btn-ghost" href="${donateUrl}" target="_blank" rel="noopener" data-en="Buy me a coffee" data-vi="Mời ly cà phê">Buy me a coffee</a>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Hell Composer — Free Lords Mobile Hell Event Alert Bot (Watcher, Artifact, Chaos Dragon)</title>
<meta name="description" content="Never miss Watcher, Chaos Dragon, Artifact, Chaos Core, or Monster Chest Hell Events in Lords Mobile. Free open-source Telegram Mini App with visual icon picker — zero game login required." />
<meta name="keywords" content="Lords Mobile Hell Event tracker, Lords Mobile Watcher alert bot, Artifact Hell notification, Chaos Dragon alert, Telegram bot Lords Mobile, bot bao hell lords mobile, thong bao hell co vat" />
<link rel="canonical" href="${canonical}" />
<meta property="og:type" content="website" />
<meta property="og:title" content="Hell Composer — Free Lords Mobile Hell Event Alert Bot" />
<meta property="og:description" content="Pick Watcher, Artifact, Chaos Dragon, Brilliant Orb, or Monster Chests by real game icons inside Telegram. 100% free, no login required." />
<meta property="og:url" content="${canonical}" />
<meta name="twitter:card" content="summary" />
<link rel="preload" as="image" href="${spriteUrl}" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
<script type="application/ld+json">${jsonLd}</script>
<style>
  :root {
    --outer: #f5f5f7;
    --surface: #ffffff;
    --group: #fafafa;
    --border: #ececf1;
    --ink: #141418;
    --ink-2: #5b5b66;
    --muted: #8e8e9a;
    --grad: linear-gradient(115deg, #27157f 0%, #6d44d8 52%, #eb6ec8 100%);
    --blush: #fcecf7;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--outer);
    color: var(--ink);
    font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 15px;
    line-height: 1.55;
    -webkit-font-smoothing: antialiased;
  }
  .wrap { max-width: 820px; margin: 0 auto; padding: 18px 14px 48px; }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 22px;
    padding: 24px 22px;
    box-shadow: 0 2px 16px rgba(18, 18, 28, 0.03);
  }
  @media (min-width: 640px) { .card { padding: 34px 36px; } }
  .nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 28px;
  }
  .brand {
    font-family: "Instrument Serif", Georgia, serif;
    font-size: 24px;
    color: var(--ink);
    text-decoration: none;
  }
  .nav-right { display: flex; align-items: center; gap: 8px; }
  .lang-seg {
    display: inline-flex;
    background: var(--group);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 2px;
  }
  .lang-seg button {
    border: none;
    background: transparent;
    color: var(--muted);
    font-family: inherit;
    font-size: 11px;
    font-weight: 600;
    padding: 4px 9px;
    border-radius: 999px;
    cursor: pointer;
  }
  .lang-seg button.on { background: var(--surface); color: var(--ink); box-shadow: 0 1px 2px rgba(0,0,0,0.06); }
  .hero { margin-bottom: 28px; }
  .kicker {
    display: inline-block;
    font-size: 12px;
    font-weight: 500;
    color: #5b33c4;
    background: #f5f1ff;
    border: 1px solid #e7dfff;
    border-radius: 999px;
    padding: 4px 11px;
    margin-bottom: 12px;
  }
  h1 {
    margin: 0 0 12px;
    font-family: "Instrument Serif", Georgia, serif;
    font-size: clamp(36px, 6vw, 52px);
    font-weight: 400;
    line-height: 1.05;
    letter-spacing: -0.015em;
  }
  .lead { margin: 0 0 20px; color: var(--ink-2); max-width: 600px; font-size: 15.5px; }
  .cta-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .btn-primary {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    text-decoration: none;
    background: var(--grad);
    color: #ffffff;
    font-weight: 500;
    font-size: 14px;
    padding: 11px 20px;
    border-radius: 12px;
  }
  .btn-ghost {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    text-decoration: none;
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--ink);
    font-weight: 500;
    font-size: 14px;
    padding: 10px 16px;
    border-radius: 12px;
  }
  .meter {
    height: 8px;
    border-radius: 999px;
    background: var(--blush);
    overflow: hidden;
    margin: 24px 0;
  }
  .meter > div { width: 68%; height: 100%; background: var(--grad); border-radius: 999px; }
  .section {
    background: var(--group);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 16px;
    margin-bottom: 14px;
  }
  .section h2 {
    margin: 0 0 12px;
    font-size: 13px;
    font-weight: 600;
    color: var(--ink-2);
    letter-spacing: 0.01em;
  }
  .sp-t { background-image: url("${spriteUrl}"); background-repeat: no-repeat; background-size: ${taskBgW}% ${taskBgH}%; }
  .sp-r { background-image: url("${spriteUrl}"); background-repeat: no-repeat; background-size: ${rewBgW}% ${rewBgH}%; }
  ${spriteCss.join("\n  ")}
  .demo-tasks { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 8px; }
  .demo-task {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 11px;
    padding: 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    font-weight: 500;
  }
  .demo-task .art { width: 100%; aspect-ratio: 80 / 36; border-radius: 6px; }
  .demo-icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 8px; }
  .demo-icon {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 11px;
    padding: 7px 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    font-size: 10.5px;
    font-weight: 500;
    color: var(--ink-2);
    text-align: center;
  }
  .demo-icon .art { width: 46px; height: 46px; border-radius: 7px; }
  .steps { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }
  .step {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 13px;
  }
  .step-num { font-family: "Instrument Serif", Georgia, serif; font-size: 24px; color: #6d44d8; line-height: 1; margin-bottom: 4px; }
  .step-t { font-weight: 600; font-size: 13.5px; margin-bottom: 3px; }
  .step-d { font-size: 12.5px; color: var(--ink-2); }
  footer {
    margin-top: 22px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
    font-size: 12px;
    color: var(--muted);
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
  }
  footer a { color: var(--ink-2); text-decoration: none; }
</style>
</head>
<body>
  <div class="wrap">
    <main class="card">
      <header class="nav">
        <a class="brand" href="/">Hell composer</a>
        <div class="nav-right">
          <div class="lang-seg">
            <button id="bEn" class="on" onclick="setL('en')">EN</button>
            <button id="bVi" onclick="setL('vi')">VI</button>
          </div>
          <a class="btn-ghost" style="padding:5px 12px;font-size:12.5px" href="https://github.com/${repoPath}" target="_blank" rel="noopener">GitHub</a>
        </div>
      </header>

      <section class="hero">
        <span class="kicker" data-en="100% Free · No Game Login · Open Source" data-vi="Miễn phí 100% · Không cần đăng nhập game · Mã nguồn mở">100% Free · No Game Login · Open Source</span>
        <h1 data-en="Never miss a Lords Mobile Hell Event again." data-vi="Không bao giờ bỏ lỡ Hell Event Lords Mobile.">Never miss a Lords Mobile Hell Event again.</h1>
        <p class="lead" data-en="Pick exact tasks, hero medals, talent orbs, artifacts, or monster chests visually inside Telegram — and get instant full-image alerts the moment a matching #Hell goes live." data-vi="Chọn trực tiếp nhiệm vụ, huy hiệu Watcher, Chaos Dragon, Cổ vật hay Rương quái bằng hình thật ngay trong Telegram — nhận ngay nguyên tấm ảnh sự kiện khi #Hell khớp bộ lọc của bạn.">Pick exact tasks, hero medals, talent orbs, artifacts, or monster chests visually inside Telegram — and get instant full-image alerts the moment a matching #Hell goes live.</p>
        <div class="cta-row">
          <a class="btn-primary" href="https://t.me/${botUsername}" target="_blank" rel="noopener" data-en="Open in Telegram (Free)" data-vi="Mở trên Telegram (Miễn phí)">Open in Telegram (Free)</a>
          <a class="btn-ghost" href="https://github.com/${repoPath}" target="_blank" rel="noopener" data-en="View Source on GitHub" data-vi="Xem mã nguồn GitHub">View Source on GitHub</a>
          ${donateBtn}
        </div>
      </section>

      <div class="meter"><div></div></div>

      <section class="section">
        <h2 data-en="How it works — 10 seconds setup" data-vi="Cách dùng — cài xong trong 10 giây">How it works — 10 seconds setup</h2>
        <div class="steps">
          <div class="step">
            <div class="step-num">01</div>
            <div class="step-t" data-en="Start on Telegram" data-vi="Mở bot trên Telegram">Start on Telegram</div>
            <div class="step-d" data-en="Tap Open in Telegram and press Start. No account registration or game credentials." data-vi="Bấm Mở trên Telegram rồi nhấn Start. Không cần tài khoản hay mật khẩu game.">Tap Open in Telegram and press Start. No account registration or game credentials.</div>
          </div>
          <div class="step">
            <div class="step-num">02</div>
            <div class="step-t" data-en="Pick icons visually" data-vi="Chạm hình để tạo lọc">Pick icons visually</div>
            <div class="step-d" data-en="Tap the Filters button to combine Tasks, Rewards, and Exclusions (e.g. Watcher without Labyrinth)." data-vi="Bấm nút Bộ lọc để chọn kết hợp Nhiệm vụ, Phần thưởng và Loại trừ (vd Watcher trừ Mê cung).">Tap the Filters button to combine Tasks, Rewards, and Exclusions (e.g. Watcher without Labyrinth).</div>
          </div>
          <div class="step">
            <div class="step-num">03</div>
            <div class="step-t" data-en="Get clean alerts" data-vi="Nhận ảnh báo siêu gọn">Get clean alerts</div>
            <div class="step-d" data-en="Receive the full event card image + one-tap jump link whenever your custom rules match." data-vi="Nhận nguyên tấm ảnh sự kiện rõ nét kèm nút mở nhanh mỗi khi có Hell khớp bộ lọc.">Receive the full event card image + one-tap jump link whenever your custom rules match.</div>
          </div>
        </div>
      </section>

      <section class="section">
        <h2 data-en="Supported Task Banners (7 — including 2- & 3-task combos)" data-vi="Hỗ trợ đủ 7 loại nhiệm vụ (kể cả sự kiện gộp 2–3 nhiệm vụ)">Supported Task Banners (7 — including 2- & 3-task combos)</h2>
        <div class="demo-tasks">${taskCardsHtml}</div>
      </section>

      <section class="section">
        <h2 data-en="Priority Rewards (13) + All 13 Monster Chests" data-vi="13 Phần thưởng ưu tiên + đủ 13 loại Rương quái">Priority Rewards (13) + All 13 Monster Chests</h2>
        <div class="demo-icons">${rewardCardsHtml}</div>
      </section>

      <footer>
        <span data-en="Unofficial fan-made tool. Not affiliated with IGG / Lords Mobile. Event feed credited to t.me/LMEvents." data-vi="Công cụ cộng đồng không chính thức, không liên kết với IGG / Lords Mobile. Nguồn dữ liệu sự kiện: t.me/LMEvents.">Unofficial fan-made tool. Not affiliated with IGG / Lords Mobile. Event feed credited to t.me/LMEvents.</span>
        <span>MIT Open Source · <a href="https://t.me/LMEvents" target="_blank" rel="noopener">t.me/LMEvents</a></span>
      </footer>
    </main>
  </div>
<script>
function setL(lang) {
  document.documentElement.lang = lang;
  document.getElementById("bEn").classList.toggle("on", lang === "en");
  document.getElementById("bVi").classList.toggle("on", lang === "vi");
  document.querySelectorAll("[data-en]").forEach((el) => {
    el.textContent = el.getAttribute("data-" + lang) || el.textContent;
  });
}
if ((navigator.language || "").toLowerCase().startsWith("vi")) setL("vi");
</script>
</body>
</html>`;
}
