/**
 * Modern, border-minimal, interactive bilingual (EN / VI) SEO Landing Page.
 * - Zero nested boxes, zero pill clutter, native Vietnamese serif (Newsreader + Inter)
 * - Live interactive icon playground right in the Hero (tap icons -> see live alert preview)
 * - Smooth infinite marquee of all 33 real game icons from /sprite.webp
 * - Scroll-reveal motion (respects prefers-reduced-motion)
 */

import { REWARDS, TASKS } from "./catalog.js";
import { SPRITE_H, SPRITE_VERSION, SPRITE_W } from "./sprite.js";

export function renderLandingHtml(env = {}, origin = "") {
  const botUsername = String(env.BOT_USERNAME || "hell_artifact_notification_bot").trim().replace(/^@/, "");
  const repoPath = String(env.GITHUB_REPO || "duykhoa1125/hell-artifact-notification").trim();
  const baseOrigin = origin || "https://hell-artifact-scheduler.duykhoa1125.workers.dev";
  const canonical = `${baseOrigin}/`;
  const spriteUrl = origin ? `/sprite.webp?v=${SPRITE_VERSION}` : `${baseOrigin}/sprite.webp?v=${SPRITE_VERSION}`;
  const demoUrl = origin ? "/demo.mp4" : "./demo.mp4";
  const ogImageUrl = `${baseOrigin}/og-preview.png`;
  const demoAbsUrl = `${baseOrigin}/demo.mp4`;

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

  // Interactive demo items in hero playground
  const demoItems = [
    { kind: "t", idx: 5, code: "artifact", en: "Artifact", vi: "Cổ vật", active: true },
    { kind: "r", idx: 0, code: "watcher", en: "Watcher", vi: "Watcher", active: true },
    { kind: "r", idx: 1, code: "chaos_dragon", en: "Chaos Dragon", vi: "Chaos Dragon", active: false },
    { kind: "r", idx: 2, code: "brilliant_orb", en: "Brilliant Orb", vi: "Ngọc Rực Rỡ", active: false },
    { kind: "r", idx: 3, code: "chaos_core", en: "Chaos Core", vi: "Lõi Hỗn Mang", active: false },
    { kind: "t", idx: 0, code: "research", en: "Research", vi: "Nghiên cứu", active: false },
    { kind: "t", idx: 2, code: "training", en: "Training", vi: "Luyện lính", active: false },
    { kind: "r", idx: 16, code: "gryphon_chest", en: "Gryphon", vi: "Gryphon", active: false },
  ];

  // Build marquee items (all 7 tasks + all 26 rewards = 33 icons)
  const marqueeTrack = [
    ...TASKS.map((t) => `<span class="mq-item"><span class="mq-t sp-t sp-t-${t.idx}"></span><span data-en="${t.en}" data-vi="${t.vi}">${t.en}</span></span>`),
    ...REWARDS.map((r) => `<span class="mq-item"><span class="mq-r sp-r sp-r-${r.idx}"></span><span data-en="${r.en}" data-vi="${r.vi}">${r.en}</span></span>`),
  ].join("");

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: "Hell Composer — Lords Mobile Hell Event Alert Bot",
        alternateName: ["Lords Mobile Hell Event Notifier", "Bot bao Hell Lords Mobile"],
        applicationCategory: "GameApplication",
        operatingSystem: "Telegram (iOS, Android, Web, Windows, macOS)",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        description:
          "Free open-source Telegram bot and visual Mini App for Lords Mobile Hell Event alerts. Filter Watcher, Chaos Dragon, Artifact, Chaos Core, Brilliant Orb, and Monster Chests by real in-game icons — works on iPhone, Android, and PC with zero game login.",
        url: canonical,
        image: ogImageUrl,
        sameAs: [
          `https://t.me/${botUsername}`,
          `https://github.com/${repoPath}`,
        ],
        featureList: [
          "Visual Telegram Mini App with 33 real Lords Mobile game icons",
          "Supports all 7 Hell Event tasks including 2-task and 3-task combos",
          "Filters Watcher, Chaos Dragon, Brilliant Orb, Chaos Core, Artifact items, and 13 Monster Chests",
          "Exclude unwanted tasks like Labyrinth or Monster Hunt",
          "English and Vietnamese bilingual interface",
          "Zero game login required — 100% safe for your Lords Mobile account",
        ],
      },
      {
        "@type": "HowTo",
        name: "How to get Lords Mobile Hell Event notifications in Telegram",
        totalTime: "PT10S",
        step: [
          { "@type": "HowToStep", name: "Open the Telegram Bot", text: `Open https://t.me/${botUsername} on iOS, Android, or Desktop and press Start.` },
          { "@type": "HowToStep", name: "Pick icons in the Mini App", text: "Tap the Filters button, select any combination of tasks, Watcher/Chaos Dragon/Orb/Artifact rewards, or monster chests, and optionally exclude unwanted tasks." },
          { "@type": "HowToStep", name: "Receive clean full-image alerts", text: "Whenever a matching #Hell event starts, the bot sends the full event card image with a direct button." },
        ],
      },
      {
        "@type": "VideoObject",
        name: "Hell Composer — 10-second Lords Mobile Hell Event Bot Guide",
        description: "Quick visual walkthrough showing how to tap game icons in the Telegram Mini App to set up custom Lords Mobile Hell Event alerts.",
        thumbnailUrl: [ogImageUrl],
        contentUrl: demoAbsUrl,
        uploadDate: "2026-12-29",
        duration: "PT12S",
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "What is the best free alternative to HephBot or Android Hell Notification apps for Lords Mobile?",
            acceptedAnswer: {
              "@type": "Answer",
              text: `Hell Composer (@${botUsername}) is a free, open-source Telegram bot and visual Mini App that replaces retired trackers like HephBot. Because it runs inside Telegram, it works on iPhone (iOS), Android, and PC without installing third-party APKs.`,
            },
          },
          {
            "@type": "Question",
            name: "Is Hell Composer safe for my Lords Mobile account?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Yes. It never asks for your IGG ID, password, or game access, and does not interact with or automate the game client. It only reads public #Hell announcements and notifies you on Telegram.",
            },
          },
          {
            "@type": "Question",
            name: "Can I filter specific Hell Event combinations like Watcher without Labyrinth or Artifact + Monster Chests?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Yes. Inside the visual Mini App you can combine any of the 7 task banners, 13 priority rewards (Watcher, Chaos Dragon, Brilliant Orb, Chaos Core, Artifact items, etc.), and 13 Monster Chests, and switch Tasks to Exclude to skip Labyrinth or Monster Hunt.",
            },
          },
          {
            "@type": "Question",
            name: "Does it cost money or show ads?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "No. Hell Composer is 100% free, ad-free, and MIT open source on GitHub.",
            },
          },
        ],
      },
    ],
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Hell Composer — Free Lords Mobile Hell Event Alert Bot (Telegram Mini App)</title>
<meta name="description" content="Never miss Watcher, Chaos Dragon, Artifact, Chaos Core, or Monster Chest Hell Events in Lords Mobile. Free open-source HephBot alternative on Telegram for iOS, Android & PC — zero game login." />
<meta name="keywords" content="Lords Mobile Hell Event tracker, Lords Mobile Watcher alert bot, HephBot alternative, Artifact Hell notification, Chaos Dragon alert, Telegram Mini App Lords Mobile, bot bao hell lords mobile, thong bao hell co vat" />
<meta name="robots" content="index, follow, max-image-preview:large, max-video-preview:-1" />
<link rel="canonical" href="${canonical}" />
<link rel="alternate" type="text/plain" title="LLMs.txt" href="${baseOrigin}/llms.txt" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Hell Composer" />
<meta property="og:title" content="Hell Composer — Free Lords Mobile Hell Event Alert Bot" />
<meta property="og:description" content="Pick Watcher, Artifact, Chaos Dragon, Brilliant Orb, or Monster Chests by real game icons inside Telegram. Works on iOS, Android & PC — 100% free, no login required." />
<meta property="og:url" content="${canonical}" />
<meta property="og:image" content="${ogImageUrl}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="Hell Composer — Free Lords Mobile Hell Event Alert Bot" />
<meta name="twitter:description" content="Visual Telegram Mini App for Lords Mobile Hell Event alerts (Watcher, Artifact, Chaos Dragon, Orbs, Monster Chests). Free & open source." />
<meta name="twitter:image" content="${ogImageUrl}" />
<link rel="preload" as="image" href="${spriteUrl}" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400&display=swap" rel="stylesheet" />
<script type="application/ld+json">${jsonLd}</script>
<style>
  :root {
    --bg: #ffffff;
    --subtle: #f6f6f9;
    --line: #ededf2;
    --ink: #101014;
    --ink-2: #585864;
    --muted: #8f8f9c;
    --accent: #5b33d6;
    --grad: linear-gradient(115deg, #27157f 0%, #6d44d8 52%, #eb6ec8 100%);
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 15px;
    line-height: 1.55;
    -webkit-font-smoothing: antialiased;
    overflow-x: hidden;
  }
  .container { max-width: 1040px; margin: 0 auto; padding: 0 22px; }

  /* Minimal Top Navigation */
  header {
    position: sticky;
    top: 0;
    z-index: 40;
    background: rgba(255, 255, 255, 0.92);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--line);
  }
  .nav {
    height: 60px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .brand {
    font-family: "Newsreader", Georgia, serif;
    font-size: 22px;
    font-weight: 500;
    letter-spacing: -0.02em;
    color: var(--ink);
    text-decoration: none;
  }
  .nav-right { display: flex; align-items: center; gap: 18px; font-size: 13px; }
  .nav-link {
    color: var(--ink-2);
    text-decoration: none;
    font-weight: 500;
    transition: color 0.15s;
  }
  .nav-link:hover { color: var(--ink); }
  .lang-switch { display: inline-flex; align-items: center; gap: 6px; }
  .lang-switch button {
    border: none;
    background: transparent;
    color: var(--muted);
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    padding: 2px 0;
    cursor: pointer;
  }
  .lang-switch button.on { color: var(--ink); }
  .lang-sep { color: var(--line); }

  /* Editorial Split Hero */
  .hero-wrap {
    position: relative;
    padding: 56px 0 64px;
    border-bottom: 1px solid var(--line);
  }
  .hero-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 44px;
    align-items: center;
  }
  @media (min-width: 840px) {
    .hero-wrap { padding: 78px 0 84px; }
    .hero-grid { grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr); gap: 56px; }
  }
  .hero-grid > * { min-width: 0; }
  .eyebrow {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--accent);
    letter-spacing: 0.01em;
    margin-bottom: 14px;
  }
  h1 {
    margin: 0 0 18px;
    font-family: "Newsreader", Georgia, serif;
    font-size: clamp(38px, 5.4vw, 58px);
    font-weight: 400;
    line-height: 1.05;
    letter-spacing: -0.025em;
    color: var(--ink);
  }
  h1 em {
    font-style: italic;
    background: var(--grad);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .lead {
    margin: 0 0 28px;
    color: var(--ink-2);
    font-size: 16px;
    line-height: 1.6;
    max-width: 470px;
  }
  .cta-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 20px;
    margin-bottom: 36px;
  }
  .btn-cta {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: var(--ink);
    color: #ffffff;
    text-decoration: none;
    font-size: 14px;
    font-weight: 500;
    padding: 12px 22px;
    border-radius: 10px;
    transition: transform 0.16s cubic-bezier(0.16, 1, 0.3, 1), background 0.2s;
  }
  .btn-cta:hover { background: #221662; transform: translateY(-1px); }
  .btn-cta .arr { transition: transform 0.18s ease; }
  .btn-cta:hover .arr { transform: translateX(3px); }
  .link-cta {
    color: var(--ink-2);
    text-decoration: none;
    font-size: 14px;
    font-weight: 500;
    border-bottom: 1px solid var(--line);
    padding-bottom: 2px;
    transition: color 0.15s, border-color 0.15s;
  }
  .link-cta:hover { color: var(--ink); border-bottom-color: var(--ink); }

  /* Plain Typographic Stats Strip (zero boxes) */
  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 24px;
    padding-top: 22px;
    border-top: 1px solid var(--line);
  }
  .stat-val {
    font-family: "Newsreader", Georgia, serif;
    font-size: 26px;
    font-weight: 500;
    line-height: 1.05;
    color: var(--ink);
    font-variant-numeric: tabular-nums;
  }
  .stat-lbl { font-size: 12px; color: var(--muted); margin-top: 2px; }

  /* Interactive Live Filter Playground (Right Column) */
  .stage {
    position: relative;
    min-width: 0;
    width: 100%;
  }
  .stage-glow {
    position: absolute;
    inset: -24px -18px;
    background: radial-gradient(circle at 30% 25%, rgba(109, 68, 216, 0.11), transparent 55%),
                radial-gradient(circle at 80% 75%, rgba(235, 110, 200, 0.11), transparent 55%);
    pointer-events: none;
    z-index: 0;
  }
  .playground {
    position: relative;
    z-index: 1;
    width: 100%;
    min-width: 0;
    overflow: hidden;
    background: #ffffff;
    border-radius: 18px;
    padding: 18px;
    box-shadow: 0 20px 50px -18px rgba(24, 16, 68, 0.14), 0 0 0 1px rgba(17, 17, 24, 0.06);
  }
  .pg-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }
  .pg-title { font-family: "Newsreader", Georgia, serif; font-size: 18px; font-weight: 500; }
  .pg-hint { font-size: 11.5px; color: var(--muted); }
  .pg-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-bottom: 14px;
  }
  .pg-tile {
    background: var(--subtle);
    border-radius: 10px;
    padding: 8px 4px 7px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    cursor: pointer;
    user-select: none;
    box-shadow: inset 0 0 0 1.5px transparent;
    transition: transform 0.14s cubic-bezier(0.16, 1, 0.3, 1), background 0.14s, box-shadow 0.14s;
  }
  .pg-tile:hover { transform: translateY(-2px); }
  .pg-tile:active { transform: scale(0.96); }
  .pg-tile.on { background: #f4f0ff; box-shadow: inset 0 0 0 1.5px var(--accent); }
  .pg-tile .art-r { width: 42px; height: 42px; border-radius: 7px; }
  .pg-tile .art-t { width: 66px; height: 30px; margin: 6px 0; border-radius: 5px; }
  .pg-tile span { font-size: 10.5px; font-weight: 500; color: var(--ink-2); text-align: center; line-height: 1.15; }
  .pg-tile.on span { color: var(--ink); }

  /* Live Simulated Telegram Notification Card */
  .tg-preview {
    background: #14151c;
    color: #f4f4f8;
    border-radius: 12px;
    padding: 12px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-width: 0;
    overflow: hidden;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.04);
    transition: box-shadow 0.2s ease;
  }
  .tg-preview.pulse { box-shadow: inset 0 0 0 1px rgba(235, 110, 200, 0.55); }
  .tg-left { min-width: 0; flex: 1; }
  .tg-app { font-size: 10.5px; color: #9a9ab0; margin-bottom: 2px; display: flex; align-items: center; gap: 6px; }
  .tg-dot { width: 6px; height: 6px; border-radius: 50%; background: #eb6ec8; display: inline-block; }
  .tg-msg { font-size: 13px; font-weight: 600; color: #ffffff; }
  .tg-sub { font-size: 11.5px; color: #b7b7c9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
  .tg-icons { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
  .tg-mini-r { width: 28px; height: 28px; border-radius: 6px; }
  .tg-mini-t { width: 46px; height: 21px; border-radius: 4px; }

  /* Single Edge-Cached WebP Sprite */
  .sp-t { background-image: url("${spriteUrl}"); background-repeat: no-repeat; background-size: ${taskBgW}% ${taskBgH}%; }
  .sp-r { background-image: url("${spriteUrl}"); background-repeat: no-repeat; background-size: ${rewBgW}% ${rewBgH}%; }
  ${spriteCss.join("\n  ")}

  /* Smooth Infinite Marquee of All 33 Game Icons */
  .marquee-band {
    padding: 22px 0;
    border-bottom: 1px solid var(--line);
    overflow: hidden;
    position: relative;
    -webkit-mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent);
    mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent);
  }
  .mq-track {
    display: flex;
    width: max-content;
    gap: 28px;
    animation: scrollLeft 42s linear infinite;
  }
  .marquee-band:hover .mq-track { animation-play-state: paused; }
  @keyframes scrollLeft {
    from { transform: translateX(0); }
    to { transform: translateX(-50%); }
  }
  .mq-item {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--ink-2);
    white-space: nowrap;
  }
  .mq-t { width: 52px; height: 24px; border-radius: 5px; display: inline-block; }
  .mq-r { width: 30px; height: 30px; border-radius: 6px; display: inline-block; }

  /* Lightweight Inline Walkthrough Video */
  .demo-section { padding: 64px 0; border-bottom: 1px solid var(--line); }
  .demo-frame {
    position: relative;
    border-radius: 18px;
    overflow: hidden;
    background: var(--subtle);
    box-shadow: 0 22px 54px -22px rgba(24, 16, 68, 0.16), 0 0 0 1px rgba(17, 17, 24, 0.06);
  }
  .demo-frame video {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 16 / 9;
    background: #ffffff;
  }

  /* Open Editorial Feature Grid (hairline dividers only, ZERO boxes) */
  .features-section { padding: 64px 0; border-bottom: 1px solid var(--line); }
  .sec-head { max-width: 560px; margin-bottom: 42px; }
  .sec-head h2 {
    margin: 0 0 10px;
    font-family: "Newsreader", Georgia, serif;
    font-size: clamp(28px, 4vw, 38px);
    font-weight: 400;
    line-height: 1.1;
    letter-spacing: -0.02em;
  }
  .sec-head p { margin: 0; color: var(--ink-2); font-size: 15px; }

  .feat-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 32px;
  }
  @media (min-width: 720px) {
    .feat-grid { grid-template-columns: repeat(3, 1fr); gap: 36px; }
  }
  .feat { padding-top: 16px; border-top: 1px solid var(--line); }
  .feat-num {
    font-family: "Newsreader", Georgia, serif;
    font-size: 20px;
    color: var(--accent);
    margin-bottom: 10px;
  }
  .feat h3 { margin: 0 0 8px; font-size: 15.5px; font-weight: 600; color: var(--ink); letter-spacing: -0.01em; }
  .feat p { margin: 0; font-size: 14px; color: var(--ink-2); line-height: 1.6; }

  /* Minimal Editorial FAQ (hairline separators only) */
  .faq-section { padding: 64px 0; border-bottom: 1px solid var(--line); }
  .faq-list { max-width: 760px; border-top: 1px solid var(--line); }
  .faq-item { border-bottom: 1px solid var(--line); }
  .faq-item summary {
    list-style: none;
    cursor: pointer;
    padding: 18px 0;
    font-size: 15.5px;
    font-weight: 500;
    color: var(--ink);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .faq-item summary::-webkit-details-marker { display: none; }
  .faq-item summary::after {
    content: "+";
    font-family: "Newsreader", Georgia, serif;
    font-size: 22px;
    font-weight: 400;
    color: var(--muted);
    transition: transform 0.18s ease, color 0.18s ease;
    flex-shrink: 0;
  }
  .faq-item[open] summary::after { content: "−"; color: var(--accent); }
  .faq-item p { margin: 0 0 18px; font-size: 14px; color: var(--ink-2); line-height: 1.65; max-width: 680px; }

  /* Closing Call to Action */
  .closing {
    padding: 64px 0 56px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 18px;
  }
  .closing h2 {
    margin: 0;
    font-family: "Newsreader", Georgia, serif;
    font-size: clamp(30px, 4.5vw, 44px);
    font-weight: 400;
    line-height: 1.08;
    letter-spacing: -0.02em;
    max-width: 560px;
  }

  footer {
    border-top: 1px solid var(--line);
    padding: 24px 0 36px;
    font-size: 12.5px;
    color: var(--muted);
  }
  .foot-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  footer a { color: var(--ink-2); text-decoration: none; }
  footer a:hover { color: var(--ink); }

  /* Subtle Scroll Reveal */
  .reveal { opacity: 0; transform: translateY(14px); transition: opacity 0.55s cubic-bezier(0.16, 1, 0.3, 1), transform 0.55s cubic-bezier(0.16, 1, 0.3, 1); }
  .reveal.in { opacity: 1; transform: translateY(0); }
  @media (prefers-reduced-motion: reduce) {
    .mq-track { animation: none; }
    .reveal { opacity: 1; transform: none; transition: none; }
  }
</style>
</head>
<body>
  <header>
    <div class="container nav">
      <a class="brand" href="/">Hell composer</a>
      <div class="nav-right">
        <div class="lang-switch" role="group" aria-label="Language">
          <button id="bEn" class="on" onclick="setL('en')">EN</button>
          <span class="lang-sep">/</span>
          <button id="bVi" onclick="setL('vi')">VI</button>
        </div>
        <a class="nav-link" href="https://github.com/${repoPath}" target="_blank" rel="noopener">GitHub</a>
        <a class="nav-link" style="color:var(--ink)" href="https://t.me/${botUsername}" target="_blank" rel="noopener" data-en="Open Bot →" data-vi="Mở Bot →">Open Bot →</a>
      </div>
    </div>
  </header>

  <section class="hero-wrap">
    <div class="container hero-grid">
      <div>
        <div class="eyebrow" data-en="Lords Mobile · Telegram Mini App · Free & Open Source" data-vi="Lords Mobile · Telegram Mini App · Miễn phí & Mã nguồn mở">Lords Mobile · Telegram Mini App · Free & Open Source</div>
        <h1 id="heroTitle">Every Hell Event you care about, <em>nothing else.</em></h1>
        <p class="lead" data-en="Select exact tasks, hero medals, talent orbs, or monster chests by real in-game icons inside Telegram. Get clean full-image alerts the moment a matching #Hell drops — no game login required." data-vi="Chọn trực tiếp nhiệm vụ, huy hiệu Watcher, Chaos Dragon, Cổ vật hay Rương quái bằng hình game thật ngay trong Telegram. Nhận nguyên tấm ảnh sự kiện ngay khi có #Hell khớp bộ lọc — không cần đăng nhập game.">Select exact tasks, hero medals, talent orbs, or monster chests by real in-game icons inside Telegram. Get clean full-image alerts the moment a matching #Hell drops — no game login required.</p>
        <div class="cta-row">
          <a class="btn-cta" href="https://t.me/${botUsername}" target="_blank" rel="noopener">
            <span data-en="Start on Telegram" data-vi="Mở ngay trên Telegram">Start on Telegram</span>
            <span class="arr">→</span>
          </a>
          <a class="link-cta" href="https://github.com/${repoPath}" target="_blank" rel="noopener" data-en="Inspect source on GitHub ↗" data-vi="Xem mã nguồn trên GitHub ↗">Inspect source on GitHub ↗</a>
        </div>
        <div class="stats">
          <div>
            <div class="stat-val">500 / 500</div>
            <div class="stat-lbl" data-en="Vision benchmark accuracy" data-vi="Độ chính xác nhận diện ảnh">Vision benchmark accuracy</div>
          </div>
          <div>
            <div class="stat-val">33</div>
            <div class="stat-lbl" data-en="Tasks, rewards & chests" data-vi="Nhiệm vụ, thưởng & rương">Tasks, rewards & chests</div>
          </div>
          <div>
            <div class="stat-val">10s</div>
            <div class="stat-lbl" data-en="Setup, zero coding" data-vi="Cài đặt, không cần code">Setup, zero coding</div>
          </div>
        </div>
      </div>

      <div class="stage">
        <div class="stage-glow"></div>
        <div class="playground">
          <div class="pg-top">
            <span class="pg-title" data-en="Try picking icons" data-vi="Thử chạm chọn icon">Try picking icons</span>
            <span class="pg-hint" data-en="Interactive preview" data-vi="Xem trước trực tiếp">Interactive preview</span>
          </div>
          <div id="pgGrid" class="pg-grid"></div>
          <div id="tgPreview" class="tg-preview">
            <div class="tg-left">
              <div class="tg-app"><span class="tg-dot"></span> Telegram · Hell Composer</div>
              <div class="tg-msg">🔥 HELL</div>
              <div id="tgSub" class="tg-sub"></div>
            </div>
            <div id="tgIcons" class="tg-icons"></div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <div class="marquee-band" aria-label="Supported game icons">
    <div class="mq-track">${marqueeTrack}${marqueeTrack}</div>
  </div>

  <section id="guide" class="demo-section">
    <div class="container">
      <div class="sec-head reveal">
        <h2 data-en="Watch how it works in 10 seconds." data-vi="Xem hướng dẫn sử dụng trong 10 giây.">Watch how it works in 10 seconds.</h2>
        <p data-en="Open Filters in Telegram, tap the game icons you want, and get clean full-image alerts automatically." data-vi="Mở nút Bộ lọc trong Telegram, chạm chọn các icon game bạn muốn và nhận ảnh thông báo tự động.">Open Filters in Telegram, tap the game icons you want, and get clean full-image alerts automatically.</p>
      </div>
      <div class="demo-frame reveal">
        <video src="${demoUrl}" poster="${ogImageUrl}" autoplay loop muted playsinline controls preload="metadata"></video>
      </div>
    </div>
  </section>

  <section class="features-section">
    <div class="container">
      <div class="sec-head reveal">
        <h2 data-en="Built for players who don’t want to watch the clock." data-vi="Dành cho người chơi không muốn ngồi canh từng giờ.">Built for players who don’t want to watch the clock.</h2>
        <p data-en="One OpenCV scan every 15 minutes fans out to everyone’s custom filters on Cloudflare’s global edge." data-vi="Quét ảnh OpenCV tự động mỗi 15 phút rồi phát sóng tức thì theo bộ lọc riêng của từng người qua hạ tầng Cloudflare.">One OpenCV scan every 15 minutes fans out to everyone’s custom filters on Cloudflare’s global edge.</p>
      </div>
      <div class="feat-grid">
        <div class="feat reveal">
          <div class="feat-num">01</div>
          <h3 data-en="Multi-task & combo logic" data-vi="Lọc kết hợp & loại trừ linh hoạt">Multi-task & combo logic</h3>
          <p data-en="Recognizes 1-, 2-, and 3-task Hell Events plus all 26 reward and monster chest icons. Build rules like Watcher excluding Labyrinth & Monster Hunt." data-vi="Nhận diện cả sự kiện gộp 2–3 nhiệm vụ và đủ 26 loại phần thưởng / rương quái. Dễ dàng đặt lọc kiểu Watcher nhưng loại trừ Mê cung và Săn quái.">Recognizes 1-, 2-, and 3-task Hell Events plus all 26 reward and monster chest icons. Build rules like Watcher excluding Labyrinth & Monster Hunt.</p>
        </div>
        <div class="feat reveal">
          <div class="feat-num">02</div>
          <h3 data-en="60 FPS visual Mini App" data-vi="Mini App chọn bằng hình mượt 60 FPS">60 FPS visual Mini App</h3>
          <p data-en="No remembering command codes or chest numbers. Tap real game icons directly inside Telegram in English or Vietnamese, saved privately to Cloudflare D1." data-vi="Không cần nhớ mã lệnh hay số rương. Chạm thẳng vào hình icon game trong Telegram (hỗ trợ Tiếng Việt & English), lưu riêng biệt trên Cloudflare D1.">No remembering command codes or chest numbers. Tap real game icons directly inside Telegram in English or Vietnamese, saved privately to Cloudflare D1.</p>
        </div>
        <div class="feat reveal">
          <div class="feat-num">03</div>
          <h3 data-en="Future-proof & clean alerts" data-vi="Thông báo gọn & tự phát hiện mẫu mới">Future-proof & clean alerts</h3>
          <p data-en="Notifications deliver the full event card cleanly without text clutter. Whenever the game introduces a brand-new banner or chest, the bot flags it automatically." data-vi="Thông báo trên điện thoại hiện nguyên tấm ảnh to rõ, không rối chữ. Khi game ra nhiệm vụ hoặc rương quái mới, hệ thống tự phát hiện để cập nhật kịp thời.">Notifications deliver the full event card cleanly without text clutter. Whenever the game introduces a brand-new banner or chest, the bot flags it automatically.</p>
        </div>
      </div>
    </div>
  </section>

  <section id="faq" class="faq-section">
    <div class="container">
      <div class="sec-head reveal">
        <h2 data-en="Frequently asked questions." data-vi="Câu hỏi thường gặp.">Frequently asked questions.</h2>
        <p data-en="Everything players ask before enabling alerts." data-vi="Giải đáp nhanh về độ an toàn, nền tảng hỗ trợ và cách lọc sự kiện.">Everything players ask before enabling alerts.</p>
      </div>
      <div class="faq-list reveal">
        <details class="faq-item" open>
          <summary data-en="Does this work on iPhone (iOS), Android, and PC as a HephBot alternative?" data-vi="Bot có dùng được trên iPhone (iOS), Android và máy tính không?">Does this work on iPhone (iOS), Android, and PC as a HephBot alternative?</summary>
          <p data-en="Yes. Unlike legacy Android-only Hell Notification APKs or retired bots like HephBot, Hell Composer runs natively as a Telegram Mini App on iOS, Android, macOS, Windows, and Web — nothing extra to install." data-vi="Có. Khác với các app APK chỉ chạy trên Android hay các bot cũ như HephBot đã đóng cửa, Hell Composer chạy trực tiếp trong Telegram trên cả iOS, Android và PC — không cần cài ứng dụng ngoài.">Yes. Unlike legacy Android-only Hell Notification APKs or retired bots like HephBot, Hell Composer runs natively as a Telegram Mini App on iOS, Android, macOS, Windows, and Web — nothing extra to install.</p>
        </details>
        <details class="faq-item">
          <summary data-en="Is it safe? Do I need to log into my Lords Mobile account?" data-vi="Dùng bot có an toàn không? Có cần đăng nhập tài khoản game không?">Is it safe? Do I need to log into my Lords Mobile account?</summary>
          <p data-en="100% safe. The bot never asks for your IGG ID, password, or game access, and never touches the game client. It only reads public #Hell announcements and forwards matching event cards to your Telegram." data-vi="An toàn tuyệt đối. Bot không bao giờ yêu cầu IGG ID, mật khẩu hay can thiệp vào game. Bot chỉ đọc thông báo #Hell công khai và gửi ảnh sự kiện khớp bộ lọc về Telegram của bạn.">100% safe. The bot never asks for your IGG ID, password, or game access, and never touches the game client. It only reads public #Hell announcements and forwards matching event cards to your Telegram.</p>
        </details>
        <details class="faq-item">
          <summary data-en="Can I filter Watcher or Chaos Dragon while excluding Labyrinth or Monster Hunt?" data-vi="Có thể lọc Watcher hoặc Chaos Dragon nhưng loại trừ Mê cung và Săn quái không?">Can I filter Watcher or Chaos Dragon while excluding Labyrinth or Monster Hunt?</summary>
          <p data-en="Yes. Open the visual Mini App, pick Watcher or Chaos Dragon under Priority Rewards, switch Tasks to Exclude, and tap Labyrinth and Monster Hunt. You can save up to 20 independent filter rules." data-vi="Được. Trong Mini App, bạn chạm chọn Watcher hoặc Chaos Dragon ở mục Phần thưởng, chuyển mục Nhiệm vụ sang Loại trừ rồi chọn Mê cung và Săn quái. Bạn có thể lưu tối đa 20 bộ lọc độc lập.">Yes. Open the visual Mini App, pick Watcher or Chaos Dragon under Priority Rewards, switch Tasks to Exclude, and tap Labyrinth and Monster Hunt. You can save up to 20 independent filter rules.</p>
        </details>
        <details class="faq-item">
          <summary data-en="Is it free and open source?" data-vi="Bot có miễn phí và công khai mã nguồn không?">Is it free and open source?</summary>
          <p data-en="Yes — 100% free with zero ads, released under the MIT License on GitHub so anyone can inspect the code or self-host their own instance." data-vi="Có — miễn phí 100%, không quảng cáo và mở mã nguồn theo giấy phép MIT trên GitHub để ai cũng có thể kiểm tra mã nguồn hoặc tự triển khai riêng.">Yes — 100% free with zero ads, released under the MIT License on GitHub so anyone can inspect the code or self-host their own instance.</p>
        </details>
      </div>
    </div>
  </section>

  <section class="container closing reveal">
    <h2 data-en="Ready in ten seconds, free forever." data-vi="Bắt đầu trong 10 giây, miễn phí hoàn toàn.">Ready in ten seconds, free forever.</h2>
    <div class="cta-row" style="margin-bottom:0">
      <a class="btn-cta" href="https://t.me/${botUsername}" target="_blank" rel="noopener">
        <span data-en="Open Hell Composer in Telegram" data-vi="Mở Hell Composer trên Telegram">Open Hell Composer in Telegram</span>
        <span class="arr">→</span>
      </a>
      <a class="link-cta" href="https://github.com/${repoPath}" target="_blank" rel="noopener" data-en="Star on GitHub ↗" data-vi="Tặng Star trên GitHub ↗">Star on GitHub ↗</a>
    </div>
  </section>

  <footer>
    <div class="container foot-row">
      <span data-en="Unofficial fan-made tool. Not affiliated with IGG or Lords Mobile. Event feed credited to t.me/LMEvents." data-vi="Công cụ cộng đồng không chính thức, không liên kết với IGG / Lords Mobile. Nguồn sự kiện: t.me/LMEvents.">Unofficial fan-made tool. Not affiliated with IGG or Lords Mobile. Event feed credited to t.me/LMEvents.</span>
      <span>MIT License · <a href="https://t.me/LMEvents" target="_blank" rel="noopener">t.me/LMEvents</a> · <a href="https://github.com/${repoPath}" target="_blank" rel="noopener">GitHub</a></span>
    </div>
  </footer>

<script>
const DEMO = ${JSON.stringify(demoItems)};
let CUR_LANG = "en";
const SELECTED = new Set(DEMO.filter((d) => d.active).map((d) => d.code));

function renderPlayground() {
  document.getElementById("pgGrid").innerHTML = DEMO.map((d) => {
    const on = SELECTED.has(d.code);
    const art = d.kind === "t"
      ? '<div class="art-t sp-t sp-t-' + d.idx + '"></div>'
      : '<div class="art-r sp-r sp-r-' + d.idx + '"></div>';
    return '<div class="pg-tile' + (on ? ' on' : '') + '" onclick="toggleDemo(\\'' + d.code + '\\')">' +
      art + '<span>' + d[CUR_LANG] + '</span></div>';
  }).join("");

  const picked = DEMO.filter((d) => SELECTED.has(d.code));
  const sub = document.getElementById("tgSub");
  const icons = document.getElementById("tgIcons");
  if (!picked.length) {
    sub.textContent = CUR_LANG === "vi" ? "Chọn ít nhất 1 icon ở trên để xem thử" : "Tap any icon above to preview an alert";
    icons.innerHTML = "";
  } else {
    const prefix = CUR_LANG === "vi" ? "Khớp bộ lọc: " : "Matched: ";
    sub.textContent = prefix + picked.map((d) => d[CUR_LANG]).join(" + ");
    icons.innerHTML = picked.slice(0, 3).map((d) =>
      d.kind === "t"
        ? '<span class="tg-mini-t sp-t sp-t-' + d.idx + '"></span>'
        : '<span class="tg-mini-r sp-r sp-r-' + d.idx + '"></span>'
    ).join("");
  }
}

function toggleDemo(code) {
  if (SELECTED.has(code)) SELECTED.delete(code);
  else SELECTED.add(code);
  renderPlayground();
  const box = document.getElementById("tgPreview");
  box.classList.remove("pulse");
  void box.offsetWidth;
  box.classList.add("pulse");
  setTimeout(() => box.classList.remove("pulse"), 220);
}

function setL(lang) {
  CUR_LANG = lang;
  document.documentElement.lang = lang;
  document.getElementById("bEn").classList.toggle("on", lang === "en");
  document.getElementById("bVi").classList.toggle("on", lang === "vi");
  document.getElementById("heroTitle").innerHTML = lang === "vi"
    ? "Chỉ báo đúng <em>Hell Event</em> bạn cần."
    : "Every Hell Event you care about, <em>nothing else.</em>";
  document.querySelectorAll("[data-en]").forEach((el) => {
    el.textContent = el.getAttribute("data-" + lang) || el.textContent;
  });
  renderPlayground();
}

const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (e.isIntersecting) {
      e.target.classList.add("in");
      io.unobserve(e.target);
    }
  });
}, { threshold: 0.12 });
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

setL((navigator.language || "").toLowerCase().startsWith("vi") ? "vi" : "en");
</script>
</body>
</html>`;
}
