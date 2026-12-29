# Lords Mobile Hell Event Notifier (Hell Composer)

[![Open on Telegram](https://img.shields.io/badge/Telegram-%40hell__artifact__notification__bot-26A5E4?logo=telegram&logoColor=white)](https://t.me/hell_artifact_notification_bot)
[![Live Landing Page](https://img.shields.io/badge/Live%20Demo-Landing%20Page-5b33d6)](https://hell-artifact-scheduler.duykhoa1125.workers.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-101014.svg)](LICENSE)

> **Use it now (free, 10 seconds, zero coding):**
> 👉 **Telegram Bot:** [https://t.me/hell_artifact_notification_bot](https://t.me/hell_artifact_notification_bot)
> 👉 **Interactive Website & 10s Video Guide:** [https://hell-artifact-scheduler.duykhoa1125.workers.dev/](https://hell-artifact-scheduler.duykhoa1125.workers.dev/)

![Hell Composer — Lords Mobile Hell Event Visual Mini App](docs/og-preview.png)

A zero-cost, serverless, multi-user **Lords Mobile `#Hell` Event** alert bot and visual **Telegram Mini App** — built as a cross-platform (iOS, Android, Desktop) open-source alternative to retired trackers like HephBot and Android-only Hell Notification APKs, sourced from [t.me/s/LMEvents](https://t.me/s/LMEvents).

- **For players (zero coding):** Open [@hell_artifact_notification_bot](https://t.me/hell_artifact_notification_bot) → press **Start** → tap **Filters** → pick exact game icons (Watcher, Chaos Dragon, Artifact, Chaos Core, Brilliant Orb, Monster Chests) in **English** or **Vietnamese**. ([Watch 10s walkthrough video](https://hell-artifact-scheduler.duykhoa1125.workers.dev/demo.mp4))
- **For developers:** Runs 100% on free tiers (**GitHub Actions + OpenCV** for a single shared scan per event, **Cloudflare Workers + D1 SQLite** for multi-user storage & fast fan-out broadcasts, plus a built-in SEO/AI-optimized Landing Page with `/llms.txt`).

> **Disclaimer & Attribution:** This is an unofficial open-source community tool and is not affiliated with or endorsed by IGG or Lords Mobile. It never asks for your game login and never interacts with the game client. All Hell Event data is sourced from and credited to the public channel [t.me/LMEvents](https://t.me/LMEvents).

---

## Architecture

```text
Cloudflare Worker (Cron */15m + Webhook + Mini App)
  ├── Cron (*/15m) ──► GitHub Actions (hell.yml, mode=live)
  │                      ├── Scrape newest #Hell from https://t.me/s/LMEvents
  │                      ├── OpenCV classify 7 tasks + 26 rewards (+ hashtags)
  │                      ├── Read rules & dedupe from Secret GitHub Gist
  │                      ├── Send clean photo alert to Telegram if matched
  │                      └── Alert once with zoomed collage on unknown icons
  │
  ├── Telegram Mini App (/app + /sprite.webp + /api/*)
  │     ├── Verified via Telegram WebApp HMAC-SHA256 initData
  │     ├── 60 FPS single 41 KB edge-cached WebP sprite (33 game icons)
  │     └── Live EN / VI switcher, optimistic toggles, 1-tap presets
  │
  └── Telegram Webhook (/webhook)
        └── Instant slash commands (/menu, /test, /lang, /pause, /resume)
```

---

## Features

- **Multi-Task & Multi-Reward Vision Classification (No OCR required):**
  - **7 Task Banners:** `research`, `merging` (Merging Pacts), `training`, `labyrinth`, `tycoon`, `artifact`, `hunt` (Monster Hunt). Supports 1-, 2-, and 3-task combined events.
  - **13 Priority Rewards:** `watcher`, `chaos_dragon`, `brilliant_orb`, `chaos_core`, `bright_orb`, `talent_orb`, `artifact_coin`, `artifact_book`, `artifact_brush`, `lucky_token`, `holy_star`, `exp_elixir`, `jewel_chest`.
  - **13 Monster Chests:** `gargantua_chest`, `gryphon_chest`, `jade_wyrm_chest`, `frostwing_chest`, `saberfang_chest`, plus `chest_r02`–`chest_r21`.
  - **Hashtag Cross-Check:** Merges `#Watcher`, `#ChaosDragon`, `#BrilliantOrb`, and `#ChaosCore` from post captions.
  - Benchmarked across **500 live `#Hell` posts** with **100% precision and recall** (`0` false positives, `0` false negatives).
- **Visual Telegram Mini App (`VI` / `EN`):**
  - Responsive light editorial UI with real game icon cards, one-tap presets, include/exclude task modes, and instant optimistic rule switches.
  - Single 41 KB WebP sprite served from the Cloudflare Edge (`Cache-Control: immutable`) for instant rendering.
- **Flexible Rule Engine:**
  - Multiple independent rules (`OR` across rules).
  - Inside each rule: `AND` (`+` or space), `OR` groups (`|` or `/`), and exclusions (`-`).
  - Example: `research|merging + watcher -labyrinth -hunt`.
- **Automatic Unknown-Icon Alerts:**
  - If the game introduces a new Hell task banner or monster chest not in the 33 templates, the bot sends a one-time alert with red highlight boxes and a 2× zoomed crop strip (deduplicated via 64-bit perceptual `aHash` stored in the Secret Gist).
- **Clean Mobile Notifications:**
  - Sends the full event image with a single concise `🔥 HELL` caption and a direct `🎮 VIEW HELL` / `🎮 XEM HELL NGAY` button.
- **Automatic Cloudflare Deploys:**
  - Pushing changes under `cloudflare/` or `wrangler.toml` automatically deploys the Worker via `.github/workflows/deploy-worker.yml` while preserving all Cloudflare Dashboard variables and secrets (`keep_vars = true`).

---

## Project Structure

```text
.
├── bot.py                          # OpenCV classifier, rule engine, Gist sync & Telegram notifier
├── catalog.json                    # Bilingual catalog (7 tasks, 26 rewards, aliases, hashtags)
├── requirements.txt                # Pinned Python dependencies
├── wrangler.toml                   # Cloudflare Worker config (cron + keep_vars)
├── cloudflare/
│   ├── worker.js                   # Worker router, HMAC-SHA256 auth, webhook, /api/broadcast & cron
│   ├── db.js                       # Multi-user Cloudflare D1 storage (with Gist single-user fallback)
│   ├── schema.sql                  # Cloudflare D1 SQLite schema
│   ├── catalog.js                  # Shared catalog, EN/VI i18n, state schema & rule engine
│   ├── miniapp.js                  # Bilingual responsive Telegram Mini App (with Share & Support)
│   ├── landing.js                  # Bilingual SEO Landing Page served at GET /
│   └── sprite.js                   # Auto-generated 41 KB WebP sprite sheet module
├── docs/
│   ├── index.html                  # Standalone static Landing Page for Cloudflare Pages / GitHub Pages
│   ├── demo.mp4                    # Lightweight 10s visual walkthrough video (167 KB H.264)
│   └── og-preview.png              # 1200x630 OpenGraph social preview card
├── LICENSE                         # MIT License
├── templates/
│   ├── tasks/                      # 7 normalized 80x36 task banner templates
│   └── rewards/                    # 26 normalized 53x53 reward icon templates
├── scripts/
│   ├── build_sprite.py             # Regenerates cloudflare/sprite.js from templates/
│   ├── build_media.py              # Regenerates docs/demo.mp4 and docs/og-preview.png
│   └── setup-webhook.ps1           # One-line PowerShell helper to register Telegram webhook
├── tests/
│   ├── test_bot.py                 # Unit tests (vision, unknown icons, rules, i18n, Gist store)
│   └── hell_sample_*.{png,jpg}     # Local image fixtures
└── .github/workflows/
    ├── hell.yml                    # Main #Hell inspection & notification workflow
    └── deploy-worker.yml           # Auto-deploys Cloudflare Worker on push to main
```

---

## Setup Guide

### 1. Create a Telegram Bot & Find Your Chat ID
1. Message [@BotFather](https://t.me/BotFather) → `/newbot` → copy your **`TELEGRAM_BOT_TOKEN`**.
2. Send `/start` to your new bot.
3. Get your numeric **`TELEGRAM_CHAT_ID`** (e.g., via [@userinfobot](https://t.me/userinfobot)).

### 2. Create a Private GitHub Gist for Persistent State
1. Open [gist.github.com](https://gist.github.com/) and create a **Secret Gist**:
   - Filename: `hell_bot_state.json`
   - Content: `{}`
2. Copy the **`GIST_ID`** from the Gist URL (`https://gist.github.com/<user>/<GIST_ID>`).
3. Create a GitHub Personal Access Token with **only** the `gist` permission → save as **`GIST_TOKEN`**.

### 3. Configure GitHub Repository Secrets
Keep the repository **Public** (for unlimited free GitHub Actions minutes on `ubuntu-latest`). Under **Settings → Secrets and variables → Actions**, add:

| Secret | Purpose |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | Telegram Bot API token |
| `TELEGRAM_CHAT_ID` | Your numeric Telegram user ID |
| `GIST_TOKEN` | GitHub PAT with `gist` scope |
| `GIST_ID` | Secret Gist ID storing `hell_bot_state.json` |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Account ID (for auto-deploy) |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token using the *Edit Cloudflare Workers* template |
| `WORKER_URL` *(multi-user)* | Your Worker HTTPS URL (e.g. `https://hell-artifact-scheduler.<subd>.workers.dev`) |
| `BROADCAST_SECRET` *(multi-user)* | Same value as `WEBHOOK_SECRET` on Cloudflare Worker |

### 4. Configure Cloudflare Worker & Multi-User D1 Database
1. In **Cloudflare Dashboard → Storage & Databases → D1 SQLite → Create database**, create a free database named `hell-bot-db` and copy its **`database_id`**.
2. Uncomment the `[[d1_databases]]` block in `wrangler.toml` and paste your `database_id` (tables auto-create on first request).
3. In **Workers & Pages → `hell-artifact-scheduler` → Settings → Variables and Secrets**, add:

| Name | Recommended Type | Value |
| --- | --- | --- |
| `GH_TOKEN` (or `GITHUB_TOKEN`) | Secret | GitHub PAT with *Actions: Read & Write* (to trigger `workflow_dispatch`) |
| `GITHUB_REPO` | Variable | `<owner>/<repo>` (e.g. `duykhoa1125/hell-artifact-notification`) |
| `GIST_TOKEN` *(optional fallback)* | Secret | GitHub PAT with `gist` scope (only needed if D1 is not attached) |
| `GIST_ID` *(optional fallback)* | Variable | Secret Gist ID |
| `TELEGRAM_BOT_TOKEN` | Secret | Telegram Bot API token |
| `TELEGRAM_CHAT_ID` | Variable | Admin Telegram numeric chat ID (receives unknown-icon alerts & runs live test) |
| `WEBHOOK_SECRET` | Secret | Random 24–32 character alphanumeric string |
| `BOT_USERNAME` *(optional)* | Variable | Public bot username without `@` (used for Share & Landing Page links) |
| `DONATE_URL` *(optional)* | Variable | Voluntary support link (e.g. Buy Me a Coffee / Ko-fi); hidden if unset |

Run the **`Deploy Cloudflare Worker`** workflow once from GitHub Actions (subsequent pushes to `cloudflare/` or `wrangler.toml` deploy automatically).

### 5. Register the Telegram Webhook & Global Mini App Button
Copy `.env.example` to `.env` (gitignored), fill in `WORKER_URL` and `WEBHOOK_SECRET`, then run:

```powershell
.\scripts\setup-webhook.ps1
```

This registers the webhook, command suggestions, and sets the global **Filters** Mini App menu button for all users.

### 6. Landing Page & SEO
- Your Cloudflare Worker automatically serves the bilingual EN/VI SEO Landing Page at **`GET /`** along with `/robots.txt` and `/sitemap.xml`.
- For a custom domain on **Cloudflare Pages** (or GitHub Pages), deploy the static `docs/` directory directly (`docs/index.html`, zero build step).
- Recommended GitHub repository topics: `lords-mobile`, `telegram-bot`, `telegram-mini-app`, `cloudflare-workers`, `cloudflare-d1`, `opencv`, `hell-event`, `python`.
- **Private Admin Analytics:** Only the owner matching `TELEGRAM_CHAT_ID` can view live usage statistics via `/admin` in Telegram chat or the hidden **Admin** tab inside the Mini App (`/api/admin/stats` returns `403 Forbidden` to all other users).

---

## Telegram Commands & Filter Syntax

| Command | Description |
| --- | --- |
| `/menu` | Open the control panel and Mini App links |
| `/test` | Classify the newest `#Hell` post from `LMEvents` and send a test alert (~25s) |
| `/lang en` / `/lang vi` | Switch language between English and Vietnamese |
| `/pause` / `/resume` | Pause or resume all Hell Event alerts |
| `/add <expr>` | Add a filter rule by text (e.g. `/add research\|merging + watcher -hunt`) |
| `/del <id>` | Delete a rule by ID |
| `/on <id>` / `/off <id>` | Enable or disable a specific rule |
| `/reset` | Restore default filter (`artifact`) |
| `/admin` *(owner only)* | View private user, growth, language, top-filter, and broadcast analytics |
| `/help` | Show quick usage guide |

**Filter expression operators:**
- `+` or space → **AND** (`research + watcher`)
- `|` or `/` → **OR** (`research|merging + watcher|chaos_dragon`)
- `-` → **NOT / Exclude** (`watcher -labyrinth -hunt`)

---

## Local Development & Testing

```bash
# Install Python dependencies
python -m pip install -r requirements.txt

# Run all unit tests (vision, unknown-icon collage/dedupe, rules, i18n, state store)
python -m unittest discover -s tests -v

# Classify a local image and test a filter expression
python bot.py test-image --file tests/hell_sample_1.png --rule "artifact"
python bot.py test-image --file tests/hell_sample_merging_training_chaoscore.jpg --hashtags "#Hell #ChaosCore" --rule "merging + chaos_core"

# Test slash commands offline with a local state file
python bot.py test-cmd --cmd "/lang en" --state-file local_state.json
python bot.py test-cmd --cmd "/add research|merging + watcher -labyrinth" --state-file local_state.json

# Rebuild the 33-icon WebP sprite sheet after adding new templates to catalog.json
python scripts/build_sprite.py

# Syntax-check Cloudflare Worker ES modules
node --check cloudflare/worker.js cloudflare/catalog.js cloudflare/miniapp.js cloudflare/sprite.js
```

---

## Security & Free-Tier Notes

- **Least privilege:** Both GitHub Actions workflows only request `contents: read` and pin all third-party actions to full 40-character commit SHAs.
- **No secret leakage:** Tokens, chat IDs, Gist IDs, and raw API responses are never printed to Actions logs.
- **Strict authorization:** Telegram Webhook verifies `X-Telegram-Bot-Api-Secret-Token` and `TELEGRAM_CHAT_ID`; the Mini App API verifies Telegram's official `initData` HMAC-SHA256 signature and user ID; image downloads enforce an HTTPS Telegram CDN host allowlist and a 5 MB cap.
- **Free tier headroom:** Uses < 1% of Cloudflare Workers Free limits (~100–300 requests/day out of 100,000/day) and stays 100% free on GitHub Actions as long as the repository remains **Public**.
