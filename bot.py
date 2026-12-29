"""Personal Lords Mobile #Hell notifier with multi-filter rules, Telegram / commands, and Private Gist state."""
import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import html as html_lib
import json
import os
from pathlib import Path
import re
import time
from urllib.parse import urlparse

from bs4 import BeautifulSoup
import cv2
import numpy as np
import requests

CHANNEL = "LMEvents"
SOURCE = "https://t.me/s/LMEvents"
BASE = Path(__file__).resolve().parent
CATALOG_PATH = BASE / "catalog.json"
GIST_FILENAME = "hell_bot_state.json"

MAX_AGE_MIN = 58  # skip expired posts, even if the GitHub cron queue is delayed
MAX_IMAGE_BYTES = 5 * 1024 * 1024
IMAGE_FETCH_ATTEMPTS = 4
IMAGE_FETCH_BACKOFF_SECONDS = 1
MAX_NOTIFIED_HISTORY = 100
MAX_UNKNOWN_HASHES = 60
UNKNOWN_HASH_MAX_DIST = 6
MAX_RULES = 30
COMMANDS_VERSION = 2

BOT_COMMANDS = [
    {"command": "menu", "description": "🎮 Mở bảng điều khiển giao diện nút bấm"},
    {"command": "test", "description": "🧪 Kiểm tra bài #Hell gần nhất trên kênh gốc"},
    {"command": "filters", "description": "📋 Xem nhanh danh sách bộ lọc đang cài"},
    {"command": "pause", "description": "⏸️ Tạm dừng toàn bộ thông báo Hell"},
    {"command": "resume", "description": "▶️ Bật lại thông báo Hell"},
    {"command": "help", "description": "❓ Hướng dẫn sử dụng nhanh"},
]

# Empirical separation across 500 live #Hell posts:
# - Tasks: intra-cluster >= 0.915, inter-cluster <= 0.459
# - Rewards: intra-cluster >= 0.983, inter-cluster <= 0.709
TASK_THRESHOLD = 0.85
REWARD_THRESHOLD = 0.85

PANEL_BG_BGR = np.array([143.0, 120.0, 72.0], dtype=np.float32)
REWARD_SLOT_XS = (182, 241, 300, 359, 418)
REWARD_SLOT_YS = (73, 145)

HELL_PATTERN = re.compile(r"(?<!\w)#Hell\b", re.I)
HASHTAG_PATTERN = re.compile(r"#\w+", re.U)
PHOTO_PATTERN = re.compile(r"background-image\s*:\s*url\(['\"]?([^)'\"]+)", re.I)
GIST_ID_PATTERN = re.compile(r"^[0-9a-fA-F]{16,64}$")

S = requests.Session()
S.headers.update({"User-Agent": "Mozilla/5.0 (compatible; PersonalHellNotifier/2.0)"})


# ---------------------------------------------------------------------------
# Catalog & Image Classification
# ---------------------------------------------------------------------------

class Catalog:
    def __init__(self, path: Path = CATALOG_PATH):
        data = json.loads(path.read_text(encoding="utf-8"))
        self.tasks = data["tasks"]
        self.rewards = data["rewards"]
        self.task_by_code = {t["code"]: t for t in self.tasks}
        self.reward_by_code = {r["code"]: r for r in self.rewards}
        self.item_by_code = {**self.task_by_code, **self.reward_by_code}

        self.alias_map = {"*": "*", "all": "*", "tatca": "*"}
        self.hashtag_to_code = {}

        for item in self.tasks + self.rewards:
            code = item["code"]
            self.alias_map[code.lower()] = code
            for alias in item.get("aliases", []):
                self.alias_map[alias.lower()] = code
            tag = item.get("hashtag")
            if tag:
                self.hashtag_to_code[tag.lower()] = code
                self.alias_map[tag.lower()] = code
                self.alias_map[tag.lstrip("#").lower()] = code

        self._task_templates = None
        self._reward_templates = None

    def resolve(self, raw_token: str):
        key = raw_token.strip().lower()
        if not key:
            return None
        if key in self.alias_map:
            return self.alias_map[key]
        stripped = key.lstrip("#")
        return self.alias_map.get(stripped)

    def label(self, code: str) -> str:
        if code == "*":
            return "Tất cả (all)"
        item = self.item_by_code.get(code)
        return item["name"] if item else code

    def task_templates(self):
        if self._task_templates is None:
            loaded = {}
            for t in self.tasks:
                img = cv2.imread(str(BASE / t["template"]), cv2.IMREAD_COLOR)
                if img is None:
                    raise RuntimeError(f"Cannot load task template: {t['code']}")
                loaded[t["code"]] = _normalize_vec(img)
            self._task_templates = loaded
        return self._task_templates

    def reward_templates(self):
        if self._reward_templates is None:
            loaded = {}
            for r in self.rewards:
                img = cv2.imread(str(BASE / r["template"]), cv2.IMREAD_COLOR)
                if img is None:
                    raise RuntimeError(f"Cannot load reward template: {r['code']}")
                loaded[r["code"]] = _normalize_vec(img)
            self._reward_templates = loaded
        return self._reward_templates


_CATALOG_CACHE = None


def get_catalog() -> Catalog:
    global _CATALOG_CACHE
    if _CATALOG_CACHE is None:
        _CATALOG_CACHE = Catalog()
    return _CATALOG_CACHE


def _normalize_vec(img: np.ndarray) -> np.ndarray:
    v = img.astype(np.float32).ravel()
    v -= v.mean()
    norm = float(np.linalg.norm(v))
    if norm > 1e-6:
        v /= norm
    return v


def _best_template(crop: np.ndarray, templates: dict):
    vec = _normalize_vec(crop)
    best_code = None
    best_score = -1.0
    for code, tvec in templates.items():
        score = float(np.dot(vec, tvec))
        if score > best_score:
            best_score = score
            best_code = code
    return best_code, best_score


def compute_ahash(img: np.ndarray) -> str:
    """64-bit perceptual average hash (16 hex chars), robust to JPEG re-encoding."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    small = cv2.resize(gray, (8, 8), interpolation=cv2.INTER_AREA)
    bits = (small >= small.mean()).ravel()
    val = 0
    for b in bits:
        val = (val << 1) | int(bool(b))
    return f"{val:016x}"


def hamming_hex(a: str, b: str) -> int:
    try:
        return (int(a, 16) ^ int(b, 16)).bit_count()
    except ValueError:
        return 64


def is_seen_unknown(sig: str, seen_hashes: list) -> bool:
    return any(hamming_hex(sig, old) <= UNKNOWN_HASH_MAX_DIST for old in seen_hashes)


def render_unknown_collage(raw_image: bytes, unknown_crops: list) -> bytes:
    """Draw red highlight boxes around unknown icons on the original image + 2x zoom strip below."""
    img = cv2.imdecode(np.frombuffer(raw_image, dtype=np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise RuntimeError("Cannot decode image for unknown collage")
    if (img.shape[1], img.shape[0]) != (500, 249):
        img = cv2.resize(img, (500, 249), interpolation=cv2.INTER_AREA)

    annotated = img.copy()
    for idx, item in enumerate(unknown_crops, 1):
        x, y, w, h = item["bbox"]
        cv2.rectangle(annotated, (max(0, x - 2), max(0, y - 2)), (min(499, x + w + 1), min(248, y + h + 1)), (60, 60, 245), 2)
        cv2.putText(annotated, f"#{idx}", (max(2, x), max(14, y - 4)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, (60, 60, 245), 1, cv2.LINE_AA)

    # Bottom zoom strip showing each unknown crop enlarged cleanly
    strip_h = 128
    strip = np.full((strip_h, 500, 3), (30, 34, 42), dtype=np.uint8)
    cx = 12
    for idx, item in enumerate(unknown_crops[:4], 1):
        crop = item["crop"]
        ch, cw = crop.shape[:2]
        scale = min(110 / cw, 78 / ch)
        nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
        if cx + nw + 12 > 500:
            break
        zoomed = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_NEAREST)
        cy = 12 + (78 - nh) // 2
        strip[cy:cy + nh, cx:cx + nw] = zoomed
        cv2.rectangle(strip, (cx - 1, cy - 1), (cx + nw, cy + nh), (90, 100, 120), 1)
        kind_lbl = "Task" if item["kind"] == "task" else "Reward"
        cv2.putText(strip, f"#{idx} {kind_lbl}", (cx, 108),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.40, (235, 240, 248), 1, cv2.LINE_AA)
        cv2.putText(strip, f"max {item['best_score']:.2f}", (cx, 122),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.36, (165, 178, 198), 1, cv2.LINE_AA)
        cx += max(nw, 96) + 14

    combined = np.vstack([annotated, strip])
    ok, encoded = cv2.imencode(".jpg", combined, [cv2.IMWRITE_JPEG_QUALITY, 90])
    if not ok:
        raise RuntimeError("Failed to encode unknown collage")
    return encoded.tobytes()


def classify_hell_image(raw: bytes, hashtags=None, catalog: Catalog = None):
    """Classify task banners and reward icons from a t.me/LMEvents #Hell image."""
    catalog = catalog or get_catalog()
    hashtags = list(hashtags or [])
    image = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise RuntimeError("Cannot decode Telegram image")

    h, w = image.shape[:2]
    if not h or abs(w / h - 500 / 249) > 0.07:
        return {
            "valid": False,
            "tasks": [],
            "rewards": [],
            "hashtags": hashtags,
            "task_details": [],
            "reward_details": [],
            "unknown_tasks": 0,
            "unknown_rewards": 0,
            "unknown_crops": [],
        }

    if (w, h) != (500, 249):
        image = cv2.resize(image, (500, 249), interpolation=cv2.INTER_AREA)

    # 1. Task banners in top strip (y=4..46, x=155..500)
    top = image[4:46, 155:500]
    diff_top = np.linalg.norm(top.astype(np.float32) - PANEL_BG_BGR, axis=2)
    col_has = ((diff_top > 18).sum(axis=0) > 15).astype(np.uint8)
    runs = []
    in_run = False
    start = 0
    for x, val in enumerate(col_has):
        if val and not in_run:
            in_run = True
            start = x
        elif not val and in_run:
            in_run = False
            if x - start >= 40:
                runs.append((start + 155, x + 155))
    if in_run and len(col_has) - start >= 40:
        runs.append((start + 155, len(col_has) + 155))

    tasks = []
    task_details = []
    unknown_tasks = 0
    unknown_crops = []
    t_templates = catalog.task_templates()

    for x1, x2 in runs:
        strip = image[2:47, x1:x2]
        sdiff = np.linalg.norm(strip.astype(np.float32) - PANEL_BG_BGR, axis=2)
        ys = np.where((sdiff > 18).mean(axis=1) > 0.5)[0]
        if len(ys) < 20:
            continue
        y1 = int(ys[0]) + 2
        y2 = int(ys[-1]) + 3
        inner = image[y1 + 2:y2 - 2, x1 + 2:x2 - 2]
        if inner.size == 0:
            continue
        norm_crop = cv2.resize(inner, (80, 36), interpolation=cv2.INTER_AREA)
        code, score = _best_template(norm_crop, t_templates)
        if score >= TASK_THRESHOLD:
            if code not in tasks:
                tasks.append(code)
            task_details.append((code, round(score, 4)))
        else:
            unknown_tasks += 1
            task_details.append(("unknown_task", round(score, 4)))
            unknown_crops.append({
                "kind": "task",
                "bbox": (x1, y1, x2 - x1, y2 - y1),
                "crop": norm_crop,
                "best_code": code,
                "best_score": round(score, 4),
                "hash": compute_ahash(norm_crop),
            })

    # 2. Reward icons in fixed 2x5 grid
    rewards = []
    reward_details = []
    unknown_rewards = 0
    r_templates = catalog.reward_templates()

    for y0 in REWARD_SLOT_YS:
        for x0 in REWARD_SLOT_XS:
            patch = image[y0:y0 + 57, x0:x0 + 57]
            occ = float((np.linalg.norm(patch.astype(np.float32) - PANEL_BG_BGR, axis=2) > 22).mean())
            if occ <= 0.40:
                continue
            inner = image[y0 + 2:y0 + 55, x0 + 2:x0 + 55]
            code, score = _best_template(inner, r_templates)
            if score >= REWARD_THRESHOLD:
                if code not in rewards:
                    rewards.append(code)
                reward_details.append((code, round(score, 4)))
            else:
                unknown_rewards += 1
                reward_details.append(("unknown_reward", round(score, 4)))
                unknown_crops.append({
                    "kind": "reward",
                    "bbox": (x0, y0, 57, 57),
                    "crop": inner.copy(),
                    "best_code": code,
                    "best_score": round(score, 4),
                    "hash": compute_ahash(inner),
                })

    # 3. Merge explicit text hashtags as belt-and-suspenders fallback
    for tag in hashtags:
        mapped = catalog.hashtag_to_code.get(tag.lower())
        if mapped and mapped not in rewards:
            rewards.append(mapped)

    return {
        "valid": True,
        "tasks": tasks,
        "rewards": rewards,
        "hashtags": hashtags,
        "task_details": task_details,
        "reward_details": reward_details,
        "unknown_tasks": unknown_tasks,
        "unknown_rewards": unknown_rewards,
        "unknown_crops": unknown_crops,
    }


# ---------------------------------------------------------------------------
# Filter Rule Engine
# ---------------------------------------------------------------------------

def parse_rule_expr(expr: str, catalog: Catalog = None):
    """
    Parse a compact rule expression into CNF form:
      - space or '+' separates AND terms
      - '|' or '/' separates OR alternatives inside an AND term
      - prefix '-' marks an excluded code (NOT)
    Examples:
      'artifact'
      'research + watcher'
      'research|merging + watcher -labyrinth -hunt'
    """
    catalog = catalog or get_catalog()
    cleaned = expr.strip()
    if not cleaned:
        raise ValueError("Biểu thức bộ lọc đang trống.")

    # Normalize '+' as spaces so 'research+watcher' works just like 'research + watcher'
    normalized = re.sub(r"\s*\+\s*", " ", cleaned)
    # Normalize '|' and '/' spacing so 'research | merging' stays a single OR group
    normalized = re.sub(r"\s*([|/])\s*", "|", normalized)
    raw_tokens = normalized.split()
    if not raw_tokens:
        raise ValueError("Biểu thức bộ lọc đang trống.")

    include_groups = []
    exclude_codes = []
    invalid_tokens = []

    for tok in raw_tokens:
        if tok.startswith("-"):
            neg_raw = tok[1:]
            if not neg_raw:
                invalid_tokens.append(tok)
                continue
            for part in neg_raw.split("|"):
                code = catalog.resolve(part)
                if not code or code == "*":
                    invalid_tokens.append(f"-{part}")
                elif code not in exclude_codes:
                    exclude_codes.append(code)
        else:
            group = []
            for part in tok.split("|"):
                code = catalog.resolve(part)
                if not code:
                    invalid_tokens.append(part)
                elif code not in group:
                    group.append(code)
            if group:
                if "*" in group:
                    group = ["*"]
                if group not in include_groups:
                    include_groups.append(group)

    if invalid_tokens:
        bad = ", ".join(invalid_tokens)
        raise ValueError(f"Mã không hợp lệ: {bad}. Gõ /catalog để xem danh sách mã.")

    if not include_groups and exclude_codes:
        include_groups = [["*"]]
    if not include_groups:
        raise ValueError("Cần ít nhất 1 điều kiện lọc.")

    # Format canonical readable expression
    parts = ["|".join(g) for g in include_groups]
    canonical = " + ".join(parts)
    if exclude_codes:
        canonical += " " + " ".join(f"-{c}" for c in exclude_codes)

    return {
        "expr": canonical,
        "include": include_groups,
        "exclude": exclude_codes,
    }


def rule_matches(rule: dict, classification: dict) -> bool:
    if not rule.get("enabled", True):
        return False
    if not classification.get("valid", False):
        return False
    detected = set(classification.get("tasks", [])) | set(classification.get("rewards", []))
    for code in rule.get("exclude", []):
        if code in detected:
            return False
    for group in rule.get("include", []):
        if "*" in group:
            continue
        if not any(code in detected for code in group):
            return False
    return True


def evaluate_rules(rules: list, classification: dict) -> list:
    return [r for r in rules if rule_matches(r, classification)]


# ---------------------------------------------------------------------------
# Persistent State (Private GitHub Gist or Local File)
# ---------------------------------------------------------------------------

def default_state() -> dict:
    return {
        "version": 2,
        "commands_version": 0,
        "paused": False,
        "last_update_id": 0,
        "notified_ids": [],
        "seen_unknown_hashes": [],
        "last_checked": {"post_id": 0, "rules_hash": ""},
        "rules": [
            {
                "id": 1,
                "expr": "artifact",
                "include": [["artifact"]],
                "exclude": [],
                "enabled": True,
            }
        ],
    }


def normalize_state(raw_state: dict) -> dict:
    base = default_state()
    if not isinstance(raw_state, dict):
        return base
    state = {
        "version": 2,
        "commands_version": int(raw_state.get("commands_version", 0) or 0),
        "paused": bool(raw_state.get("paused", False)),
        "last_update_id": int(raw_state.get("last_update_id", 0) or 0),
        "notified_ids": [int(x) for x in raw_state.get("notified_ids", []) if str(x).isdigit()][-MAX_NOTIFIED_HISTORY:],
        "seen_unknown_hashes": [
            str(x).lower() for x in raw_state.get("seen_unknown_hashes", [])
            if isinstance(x, str) and re.fullmatch(r"[0-9a-fA-F]{16}", x)
        ][-MAX_UNKNOWN_HASHES:],
        "last_checked": raw_state.get("last_checked") if isinstance(raw_state.get("last_checked"), dict) else {"post_id": 0, "rules_hash": ""},
        "rules": [],
    }
    raw_rules = raw_state.get("rules")
    if isinstance(raw_rules, list):
        next_id = 1
        for r in raw_rules[:MAX_RULES]:
            if not isinstance(r, dict):
                continue
            rid = int(r.get("id", next_id) or next_id)
            next_id = max(next_id, rid + 1)
            include = r.get("include", [])
            exclude = r.get("exclude", [])
            expr = str(r.get("expr", "")).strip()
            if not include or not expr:
                continue
            state["rules"].append({
                "id": rid,
                "expr": expr,
                "include": include,
                "exclude": exclude,
                "enabled": bool(r.get("enabled", True)),
            })
    else:
        state["rules"] = base["rules"]
    return state


def rules_hash(state: dict) -> str:
    payload = json.dumps(
        {"paused": state.get("paused", False), "rules": state.get("rules", [])},
        sort_keys=True,
        ensure_ascii=False,
    ).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()[:12]


class StateStore:
    def __init__(self, local_path: str = None):
        self.local_path = Path(local_path) if local_path else None
        self.gist_token = os.getenv("GIST_TOKEN", "").strip()
        self.gist_id = os.getenv("GIST_ID", "").strip()
        self.using_gist = False
        if not self.local_path and self.gist_token and self.gist_id:
            if not GIST_ID_PATTERN.fullmatch(self.gist_id):
                raise RuntimeError("Invalid GIST_ID format")
            self.using_gist = True

    def load(self) -> dict:
        if self.local_path:
            if not self.local_path.exists():
                return default_state()
            return normalize_state(json.loads(self.local_path.read_text(encoding="utf-8")))
        if not self.using_gist:
            return default_state()
        try:
            resp = S.get(
                f"https://api.github.com/gists/{self.gist_id}",
                headers={
                    "Authorization": f"Bearer {self.gist_token}",
                    "Accept": "application/vnd.github+json",
                    "X-GitHub-Api-Version": "2022-11-28",
                },
                timeout=(10, 20),
                allow_redirects=False,
            )
        except requests.RequestException:
            raise RuntimeError("Failed to read state from GitHub Gist (details hidden)") from None
        if resp.status_code != 200:
            raise RuntimeError(f"GitHub Gist read failed (HTTP {resp.status_code})")
        try:
            files = resp.json().get("files", {})
            entry = files.get(GIST_FILENAME)
            if not entry or not entry.get("content", "").strip():
                return default_state()
            return normalize_state(json.loads(entry["content"]))
        except (ValueError, KeyError, TypeError):
            return default_state()

    def save(self, state: dict):
        content = json.dumps(state, ensure_ascii=False, indent=2) + "\n"
        if self.local_path:
            self.local_path.parent.mkdir(parents=True, exist_ok=True)
            self.local_path.write_text(content, encoding="utf-8")
            return
        if not self.using_gist:
            return
        try:
            resp = S.patch(
                f"https://api.github.com/gists/{self.gist_id}",
                headers={
                    "Authorization": f"Bearer {self.gist_token}",
                    "Accept": "application/vnd.github+json",
                    "X-GitHub-Api-Version": "2022-11-28",
                },
                json={"files": {GIST_FILENAME: {"content": content}}},
                timeout=(10, 20),
                allow_redirects=False,
            )
        except requests.RequestException:
            raise RuntimeError("Failed to write state to GitHub Gist (details hidden)") from None
        if resp.status_code != 200:
            raise RuntimeError(f"GitHub Gist write failed (HTTP {resp.status_code})")


# ---------------------------------------------------------------------------
# Telegram Public Channel Preview Scraping
# ---------------------------------------------------------------------------

def safe_photo_url(url: str) -> str:
    p = urlparse(url)
    host = (p.hostname or "").lower()
    # Explicit allowlist against SSRF. Fail closed if Telegram changes hosts.
    good = (
        re.fullmatch(r"cdn\d+\.telesco\.pe", host)
        or re.fullmatch(r"cdn\d*\.telegram-cdn\.org", host)
        or re.fullmatch(r"cdn\d*\.cdn-telegram\.org", host)
    )
    if p.scheme != "https" or not good or p.username or p.password:
        raise ValueError("Unexpected media host; inspect Telegram HTML safely")
    return url


def parse_latest_hell(html: str, now=None, enforce_age: bool = True):
    """Only the most recent #Hell in public preview; never scan past pages."""
    now = now or datetime.now(timezone.utc)
    soup = BeautifulSoup(html, "html.parser")
    posts = []
    for node in soup.select("[data-post]"):
        ref = node.get("data-post", "")
        match = re.fullmatch(r"LMEvents/(\d+)", ref, re.I)
        if not match:
            continue
        message_text = node.select_one(".tgme_widget_message_text")
        caption = message_text.get_text(" ", strip=True) if message_text else ""
        if not HELL_PATTERN.search(caption):
            continue
        time_tag = node.select_one("time[datetime]")
        if not time_tag:
            continue  # no timestamp = no alert
        try:
            when = datetime.fromisoformat(time_tag["datetime"].replace("Z", "+00:00"))
            if not when.tzinfo:
                continue
            age = now - when.astimezone(timezone.utc)
        except ValueError:
            continue
        if enforce_age and not timedelta(0) <= age <= timedelta(minutes=MAX_AGE_MIN):
            continue
        photo = node.select_one(".tgme_widget_message_photo_wrap")
        style = photo.get("style", "") if photo else ""
        url_match = PHOTO_PATTERN.search(style)
        if not url_match:
            continue
        try:
            photo_url = safe_photo_url(url_match.group(1).replace("&amp;", "&"))
        except ValueError:
            continue
        mid = int(match.group(1))
        hashtags = HASHTAG_PATTERN.findall(caption)
        posts.append({
            "id": mid,
            "photo": photo_url,
            "hashtags": hashtags,
            "link": f"https://t.me/{CHANNEL}/{mid}",
            "timestamp": when.isoformat(),
        })
    return max(posts, key=lambda post: post["id"]) if posts else None


def download_image(url: str) -> bytes:
    safe_photo_url(url)
    last_error = None
    for attempt in range(1, IMAGE_FETCH_ATTEMPTS + 1):
        try:
            with S.get(url, timeout=(10, 20), stream=True, allow_redirects=False) as response:
                if response.status_code == 200:
                    data = bytearray()
                    for chunk in response.iter_content(65536):
                        data.extend(chunk)
                        if len(data) > MAX_IMAGE_BYTES:
                            raise RuntimeError("Image too large")
                    return bytes(data)

                last_error = RuntimeError(f"Image fetch failed (HTTP {response.status_code})")
                retryable = 500 <= response.status_code < 600
        except requests.RequestException:
            last_error = RuntimeError("Image fetch failed (network error)")
            retryable = True

        if not retryable or attempt == IMAGE_FETCH_ATTEMPTS:
            raise last_error

        delay = IMAGE_FETCH_BACKOFF_SECONDS * (2 ** (attempt - 1))
        print(f"Image fetch attempt {attempt}/{IMAGE_FETCH_ATTEMPTS} failed; retrying in {delay}s")
        time.sleep(delay)

    raise last_error


def get_latest(enforce_age: bool = True):
    response = S.get(SOURCE, timeout=(10, 20), allow_redirects=False)
    if response.status_code != 200:
        raise RuntimeError(f"Channel preview unavailable (HTTP {response.status_code})")
    return parse_latest_hell(response.text, enforce_age=enforce_age)


# ---------------------------------------------------------------------------
# Telegram Bot API Helpers (never leak token, chat_id, or raw responses)
# ---------------------------------------------------------------------------

def _require_telegram_secrets():
    token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()
    if not token or not chat_id:
        raise RuntimeError("Missing Telegram secrets")
    return token, chat_id


def tg_send_message(token: str, chat_id: str, text: str):
    try:
        response = S.post(
            f"https://api.telegram.org/bot{token}/sendMessage",
            data={"chat_id": chat_id, "text": text, "disable_web_page_preview": "true"},
            timeout=(10, 25),
        )
    except requests.RequestException:
        raise RuntimeError("Telegram sendMessage failed (details hidden)") from None
    if response.status_code != 200:
        raise RuntimeError(f"Telegram sendMessage failed (HTTP {response.status_code}; response hidden)")
    try:
        ok = response.json().get("ok")
    except ValueError:
        ok = False
    if not ok:
        raise RuntimeError("Telegram API rejected message (response hidden)")


def tg_send_photo(token: str, chat_id: str, raw_image: bytes, caption: str, post_url: str = None, parse_mode: str = "HTML"):
    image = cv2.imdecode(np.frombuffer(raw_image, dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise RuntimeError("Invalid Telegram image")
    valid, encoded = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 88])
    if not valid:
        raise RuntimeError("JPEG encoding failed")
    payload = {
        "chat_id": chat_id,
        "caption": caption[:1024],
        "disable_notification": "false",
    }
    if parse_mode:
        payload["parse_mode"] = parse_mode
    if post_url:
        payload["reply_markup"] = json.dumps({
            "inline_keyboard": [[{"text": "🎮 XEM HELL NGAY", "url": post_url}]]
        })
    try:
        response = S.post(
            f"https://api.telegram.org/bot{token}/sendPhoto",
            data=payload,
            files={"photo": ("hell.jpg", encoded.tobytes(), "image/jpeg")},
            timeout=(10, 25),
        )
    except requests.RequestException:
        raise RuntimeError("Telegram sendPhoto failed (details hidden)") from None
    if response.status_code != 200:
        raise RuntimeError(f"Telegram sendPhoto failed (HTTP {response.status_code}; response hidden)")
    try:
        ok = response.json().get("ok")
    except ValueError:
        ok = False
    if not ok:
        raise RuntimeError("Telegram API rejected photo (response hidden)")


def tg_set_my_commands(token: str):
    try:
        response = S.post(
            f"https://api.telegram.org/bot{token}/setMyCommands",
            json={"commands": BOT_COMMANDS},
            timeout=(10, 20),
        )
    except requests.RequestException:
        raise RuntimeError("Telegram setMyCommands failed (details hidden)") from None
    if response.status_code != 200:
        raise RuntimeError(f"Telegram setMyCommands failed (HTTP {response.status_code}; response hidden)")
    try:
        ok = response.json().get("ok")
    except ValueError:
        ok = False
    if not ok:
        raise RuntimeError("Telegram API rejected setMyCommands (response hidden)")


def tg_get_updates(token: str, offset: int) -> list:
    params = {"timeout": 0, "limit": 50, "allowed_updates": json.dumps(["message"])}
    if offset > 0:
        params["offset"] = offset
    try:
        response = S.get(
            f"https://api.telegram.org/bot{token}/getUpdates",
            params=params,
            timeout=(10, 25),
        )
    except requests.RequestException:
        raise RuntimeError("Telegram getUpdates failed (details hidden)") from None
    if response.status_code == 409:
        # Webhook is active (e.g. Cloudflare Worker); polling is intentionally disabled.
        return None
    if response.status_code != 200:
        raise RuntimeError(f"Telegram getUpdates failed (HTTP {response.status_code}; response hidden)")
    try:
        data = response.json()
    except ValueError:
        raise RuntimeError("Invalid Telegram getUpdates response (hidden)") from None
    if not data.get("ok"):
        raise RuntimeError("Telegram getUpdates rejected (response hidden)")
    return data.get("result", [])


# ---------------------------------------------------------------------------
# Telegram '/' Command Processor
# ---------------------------------------------------------------------------

def format_catalog(catalog: Catalog, section: str = "") -> str:
    sec = section.strip().lower()
    if sec in ("chest", "chests", "ruong"):
        lines = ["📦 NHÓM RƯƠNG QUÁI (13 loại):"]
        for r in catalog.rewards:
            if r.get("group") == "chest":
                lines.append(f"• {r['code']} — {r['name']}")
        lines.append("\nVí dụ: /add gryphon_chest hoặc /add research + frostwing_chest")
        return "\n".join(lines)

    lines = ["🎯 NHIỆM VỤ (7 loại):"]
    for t in catalog.tasks:
        lines.append(f"• {t['code']} — {t['name']}")

    lines.append("\n🎁 PHẦN THƯỞNG ƯU TIÊN (13 loại):")
    for r in catalog.rewards:
        if r.get("group") == "priority":
            tag = f" ({r['hashtag']})" if r.get("hashtag") else ""
            lines.append(f"• {r['code']} — {r['name']}{tag}")

    if sec == "all":
        lines.append("\n📦 RƯƠNG QUÁI (13 loại):")
        for r in catalog.rewards:
            if r.get("group") == "chest":
                lines.append(f"• {r['code']} — {r['name']}")
    else:
        lines.append("\n👉 Gõ /catalog chests để xem thêm 13 loại rương quái.")
    return "\n".join(lines)


def format_filters(state: dict) -> str:
    status = "⏸️ ĐANG TẠM DỪNG (/resume để bật lại)" if state.get("paused") else "🟢 ĐANG HOẠT ĐỘNG"
    rules = state.get("rules", [])
    lines = [f"⚙️ BỘ LỌC HELL EVENT — {status}"]
    if not rules:
        lines.append("\n(Chưa có rule nào. Gõ /add artifact hoặc /help để xem hướng dẫn.)")
    else:
        lines.append("")
        for r in rules:
            icon = "✅" if r.get("enabled", True) else "⬜"
            lines.append(f"{icon} #{r['id']}: {r['expr']}")
        lines.append("\nLệnh nhanh: /add <dk> | /del <số> | /on <số> | /off <số>")
    return "\n".join(lines)


def format_help() -> str:
    return (
        "🤖 HƯỚNG DẪN LỆNH BỘ LỌC HELL\n\n"
        "• /filters — xem các rule đang cài\n"
        "• /catalog — xem mã nhiệm vụ & phần thưởng ưu tiên\n"
        "• /catalog chests — xem mã 13 loại rương quái\n"
        "• /add <điều kiện> — thêm 1 rule lọc mới\n"
        "• /del <số> — xóa rule theo số thứ tự\n"
        "• /on <số> | /off <số> — bật/tắt tạm 1 rule\n"
        "• /pause | /resume — tạm dừng/bật toàn bộ thông báo\n"
        "• /reset — khôi phục rule mặc định (artifact)\n"
        "• /status — xem trạng thái bot\n"
        "• /test — thử đọc & phân tích bài #Hell mới nhất\n\n"
        "📌 Cú pháp /add (OR giữa các rule, AND với '+', OR nhánh với '|', loại trừ với '-'):\n"
        "• /add artifact\n"
        "• /add watcher\n"
        "• /add research + watcher\n"
        "• /add research|merging + chaos_dragon\n"
        "• /add watcher -labyrinth -hunt\n\n"
        "⏱️ Lưu ý: Bot chạy theo chu kỳ GitHub Actions (~15 phút/lần) nên lệnh / sẽ được phản hồi ở lượt chạy kế tiếp."
    )


def format_hell_summary(post: dict, info: dict, matched_rules: list, catalog: Catalog, is_test: bool = False) -> str:
    if not is_test:
        return "🔥 <b>HELL</b>"
    if matched_rules:
        rules_str = ", ".join(f"#{r['id']} ({r['expr']})" for r in matched_rules)
    else:
        rules_str = "không khớp rule nào"
    return f"🧪 <b>TEST HELL</b> · Rule: {html_lib.escape(rules_str)}"


def handle_command(text: str, state: dict, catalog: Catalog = None):
    """
    Process a single Telegram '/' command string.
    Returns (reply_text, mutated_bool, action_dict_or_none).
    """
    catalog = catalog or get_catalog()
    stripped = text.strip()
    if not stripped.startswith("/"):
        return None, False, None

    parts = stripped.split(None, 1)
    cmd = parts[0].split("@")[0].lower()
    arg = parts[1].strip() if len(parts) > 1 else ""

    if cmd in ("/start", "/help"):
        return format_help(), False, None

    if cmd == "/catalog":
        return format_catalog(catalog, arg), False, None

    if cmd in ("/filters", "/list"):
        return format_filters(state), False, None

    if cmd == "/status":
        enabled_cnt = sum(1 for r in state.get("rules", []) if r.get("enabled", True))
        total_cnt = len(state.get("rules", []))
        last_id = state.get("last_checked", {}).get("post_id", 0)
        notified_cnt = len(state.get("notified_ids", []))
        status = "⏸️ Tạm dừng" if state.get("paused") else "🟢 Đang chạy"
        return (
            f"📊 TRẠNG THÁI BOT\n"
            f"• Trạng thái: {status}\n"
            f"• Số rule đang bật: {enabled_cnt}/{total_cnt}\n"
            f"• Bài #Hell kiểm tra gần nhất: {last_id or 'chưa có'}\n"
            f"• Đã lưu lịch sử chống trùng: {notified_cnt} bài"
        ), False, None

    if cmd == "/add":
        if len(state["rules"]) >= MAX_RULES:
            return f"⚠️ Đã đạt giới hạn {MAX_RULES} rule. Hãy xóa bớt bằng /del <số>.", False, None
        try:
            parsed = parse_rule_expr(arg, catalog)
        except ValueError as err:
            return f"❌ {err}", False, None
        for existing in state["rules"]:
            if existing["expr"] == parsed["expr"]:
                if not existing.get("enabled", True):
                    existing["enabled"] = True
                    return f"✅ Rule #{existing['id']} ({existing['expr']}) đã có sẵn và vừa được bật lại.", True, None
                return f"ℹ️ Rule #{existing['id']} ({existing['expr']}) đã tồn tại.", False, None
        next_id = max((r["id"] for r in state["rules"]), default=0) + 1
        rule = {"id": next_id, **parsed, "enabled": True}
        state["rules"].append(rule)
        return f"✅ Đã thêm rule #{next_id}: {rule['expr']}\n\n{format_filters(state)}", True, None

    if cmd in ("/del", "/remove"):
        if not arg.isdigit():
            return "❌ Cú pháp: /del <số thứ tự rule>. Gõ /filters để xem số.", False, None
        target = int(arg)
        before = len(state["rules"])
        state["rules"] = [r for r in state["rules"] if r["id"] != target]
        if len(state["rules"]) == before:
            return f"❌ Không tìm thấy rule #{target}.", False, None
        return f"🗑️ Đã xóa rule #{target}.\n\n{format_filters(state)}", True, None

    if cmd in ("/on", "/off"):
        if not arg.isdigit():
            return f"❌ Cú pháp: {cmd} <số thứ tự rule>. Gõ /filters để xem số.", False, None
        target = int(arg)
        want = cmd == "/on"
        for r in state["rules"]:
            if r["id"] == target:
                r["enabled"] = want
                verb = "bật" if want else "tắt"
                return f"✅ Đã {verb} rule #{target} ({r['expr']}).", True, None
        return f"❌ Không tìm thấy rule #{target}.", False, None

    if cmd == "/pause":
        state["paused"] = True
        return "⏸️ Đã tạm dừng thông báo Hell Event. Gõ /resume khi muốn bật lại.", True, None

    if cmd == "/resume":
        state["paused"] = False
        return f"🟢 Đã bật lại thông báo Hell Event.\n\n{format_filters(state)}", True, None

    if cmd == "/clear":
        state["rules"] = []
        return "🗑️ Đã xóa toàn bộ rule lọc. Gõ /add <mã> để thêm mới hoặc /reset để về mặc định.", True, None

    if cmd == "/reset":
        state["rules"] = default_state()["rules"]
        state["paused"] = False
        return f"🔄 Đã khôi phục về rule mặc định.\n\n{format_filters(state)}", True, None

    if cmd == "/test":
        return None, False, {"type": "test_latest"}

    return "❓ Lệnh không được hỗ trợ. Gõ /help để xem danh sách lệnh.", False, None


def sync_commands(store: StateStore):
    token, chat_id = _require_telegram_secrets()
    if not store.using_gist and not store.local_path:
        print("Gist secrets not configured; skipping Telegram command sync.")
        return

    catalog = get_catalog()
    state = store.load()
    state_changed = False

    if state.get("commands_version", 0) != COMMANDS_VERSION:
        tg_set_my_commands(token)
        state["commands_version"] = COMMANDS_VERSION
        state_changed = True
        print(f"Registered {len(BOT_COMMANDS)} Telegram / commands menu entries.")

    offset = state["last_update_id"] + 1 if state["last_update_id"] > 0 else 0
    updates = tg_get_updates(token, offset)
    if updates is None:
        if state_changed:
            store.save(state)
        print("Telegram webhook is active; skipping getUpdates polling.")
        return
    if not updates:
        if state_changed:
            store.save(state)
        print("No pending Telegram commands.")
        return

    processed = 0
    max_uid = state["last_update_id"]
    run_test = False

    for upd in updates:
        uid = int(upd.get("update_id", 0))
        if uid > max_uid:
            max_uid = uid
        msg = upd.get("message") or {}
        msg_chat = msg.get("chat") or {}
        if str(msg_chat.get("id", "")) != str(chat_id):
            continue
        text = msg.get("text", "")
        if not isinstance(text, str) or not text.strip().startswith("/"):
            continue

        reply, mutated, action = handle_command(text, state, catalog)
        processed += 1
        if mutated:
            state_changed = True
        if reply:
            tg_send_message(token, chat_id, reply)
        if action and action.get("type") == "test_latest":
            run_test = True

    if max_uid > state["last_update_id"]:
        state["last_update_id"] = max_uid
        state_changed = True

    if state_changed:
        store.save(state)

    if run_test:
        post = get_latest(enforce_age=False)
        if not post:
            tg_send_message(token, chat_id, "⚠️ Không tìm thấy bài #Hell nào trên preview t.me/s/LMEvents.")
        else:
            raw = download_image(post["photo"])
            info = classify_hell_image(raw, post.get("hashtags", []), catalog)
            matched = evaluate_rules(state["rules"], info)
            caption = format_hell_summary(post, info, matched, catalog, is_test=True)
            tg_send_photo(token, chat_id, raw, caption, post_url=post.get("link"))

    enabled_cnt = sum(1 for r in state["rules"] if r.get("enabled", True))
    print(f"Processed {processed} Telegram command(s); active_rules={enabled_cnt}; paused={state['paused']}")


# ---------------------------------------------------------------------------
# Notification Pipeline
# ---------------------------------------------------------------------------

def write_cache_marker(post_id: int):
    state_dir = BASE / ".state"
    state_dir.mkdir(parents=True, exist_ok=True)
    (state_dir / "last-id").write_text(f"{post_id}\n", encoding="utf-8")


def notify(post: dict, store: StateStore):
    catalog = get_catalog()
    state = store.load()
    mid = int(post["id"])

    if not store.using_gist and not store.local_path:
        print("Gist secrets not configured; using default read-only filter (artifact).")

    if state.get("paused"):
        print(f"Bot is paused. Skipping #Hell id={mid}.")
        return

    if mid in state.get("notified_ids", []):
        print(f"#Hell id={mid} already notified (Gist dedupe). Skipping.")
        write_cache_marker(mid)
        return

    cur_hash = rules_hash(state)
    last_checked = state.get("last_checked", {})
    if last_checked.get("post_id") == mid and last_checked.get("rules_hash") == cur_hash:
        print(f"#Hell id={mid} already evaluated with unchanged rules. Skipping.")
        return

    raw = download_image(post["photo"])
    info = classify_hell_image(raw, post.get("hashtags", []), catalog)
    print(
        f"Latest #Hell id={mid}; tasks={info['tasks']}; rewards={info['rewards']}; "
        f"unknown=({info['unknown_tasks']},{info['unknown_rewards']})"
    )

    # Alert once per brand-new unrecognized task banner or reward icon (independent of filter rules)
    seen_hashes = list(state.get("seen_unknown_hashes", []))
    fresh_unknowns = []
    for item in info.get("unknown_crops", []):
        if not is_seen_unknown(item["hash"], seen_hashes):
            fresh_unknowns.append(item)
            seen_hashes.append(item["hash"])

    if fresh_unknowns:
        token, chat_id = _require_telegram_secrets()
        collage = render_unknown_collage(raw, fresh_unknowns)
        n_t = sum(1 for u in fresh_unknowns if u["kind"] == "task")
        n_r = sum(1 for u in fresh_unknowns if u["kind"] == "reward")
        parts = []
        if n_t:
            parts.append(f"{n_t} nhiệm vụ mới")
        if n_r:
            parts.append(f"{n_r} phần thưởng mới")
        u_caption = (
            f"🆕 <b>PHÁT HIỆN BIỂU TƯỢNG HELL MỚI</b>\n"
            f"Chưa có trong bộ lọc: {', '.join(parts)} (đã khoanh đỏ + phóng to bên dưới).\n"
            f"Gửi ảnh này nếu bạn muốn thêm vào bộ mẫu!"
        )
        tg_send_photo(token, chat_id, collage, u_caption, post_url=post.get("link"))
        state["seen_unknown_hashes"] = seen_hashes[-MAX_UNKNOWN_HASHES:]
        print(f"Sent new unknown-icon alert ({len(fresh_unknowns)} new item(s))")

    matched = evaluate_rules(state.get("rules", []), info)
    state["last_checked"] = {"post_id": mid, "rules_hash": cur_hash}

    if not matched:
        print("No filter rule matched. No notification.")
        if store.using_gist or store.local_path:
            store.save(state)
        else:
            # Fallback mode without Gist: write Actions cache marker to avoid repeated checks
            write_cache_marker(mid)
        return

    token, chat_id = _require_telegram_secrets()
    caption = format_hell_summary(post, info, matched, catalog, is_test=False)
    tg_send_photo(token, chat_id, raw, caption, post_url=post.get("link"))
    print(f"Telegram notification delivered (matched rules: {[r['id'] for r in matched]})")

    state["notified_ids"] = (state.get("notified_ids", []) + [mid])[-MAX_NOTIFIED_HISTORY:]
    if store.using_gist or store.local_path:
        store.save(state)
    write_cache_marker(mid)


def test_notify(file_path: str, catalog: Catalog = None):
    """Local fixture only: test classifier + real Telegram delivery, without scraping or touching dedupe."""
    catalog = catalog or get_catalog()
    raw = Path(file_path).read_bytes()
    info = classify_hell_image(raw, ["#Hell"], catalog)
    print(f"TEST image tasks={info['tasks']}; rewards={info['rewards']}")
    if not info["valid"] or not info["tasks"]:
        raise RuntimeError("TEST sample did not match any known Hell task banner")
    token, chat_id = _require_telegram_secrets()
    caption = "🧪 <b>TEST HELL</b>"
    tg_send_photo(token, chat_id, raw, caption)
    print("Telegram test notification delivered")


# ---------------------------------------------------------------------------
# CLI Entrypoint
# ---------------------------------------------------------------------------

def test_live(store: StateStore, catalog: Catalog = None):
    """Fetch latest #Hell (ignoring age), classify it, evaluate rules, and send test photo without updating dedupe."""
    catalog = catalog or get_catalog()
    token, chat_id = _require_telegram_secrets()
    state = store.load()
    post = get_latest(enforce_age=False)
    if not post:
        tg_send_message(token, chat_id, "⚠️ Không tìm thấy bài #Hell nào trên preview t.me/s/LMEvents.")
        return
    raw = download_image(post["photo"])
    info = classify_hell_image(raw, post.get("hashtags", []), catalog)
    matched = evaluate_rules(state.get("rules", []), info)
    caption = format_hell_summary(post, info, matched, catalog, is_test=True)
    tg_send_photo(token, chat_id, raw, caption, post_url=post.get("link"))
    print(f"Sent live test for #Hell id={post['id']} (matched rules: {[r['id'] for r in matched]})")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["inspect", "sync-commands", "notify", "test-image", "test-notify", "test-live", "test-cmd"])
    ap.add_argument("--file", help="Path to latest.json or local test image")
    ap.add_argument("--state-file", help="Optional local JSON state file (for offline testing)")
    ap.add_argument("--hashtags", default="#Hell", help="Space-separated hashtags for test-image")
    ap.add_argument("--rule", help="Optional rule expression to test against test-image")
    ap.add_argument("--cmd", help="Telegram '/' command string for offline test-cmd")
    args = ap.parse_args()

    catalog = get_catalog()
    store = StateStore(local_path=args.state_file)

    if args.mode == "test-live":
        test_live(store, catalog)
        return

    if args.mode == "test-notify":
        if not args.file:
            raise SystemExit("--file is required for test-notify")
        test_notify(args.file, catalog)
        return

    if args.mode == "test-image":
        if not args.file:
            raise SystemExit("--file is required for test-image")
        tags = HASHTAG_PATTERN.findall(args.hashtags)
        info = classify_hell_image(Path(args.file).read_bytes(), tags, catalog)
        printable = {k: v for k, v in info.items() if k != "unknown_crops"}
        print(json.dumps(printable, ensure_ascii=False, indent=2))
        if args.rule:
            parsed = parse_rule_expr(args.rule, catalog)
            matched = rule_matches({"id": 1, **parsed, "enabled": True}, info)
            print(f"Rule '{parsed['expr']}' -> MATCH={matched}")
        return

    if args.mode == "test-cmd":
        if not args.cmd:
            raise SystemExit("--cmd is required for test-cmd")
        state = store.load()
        reply, mutated, action = handle_command(args.cmd, state, catalog)
        if mutated and args.state_file:
            store.save(state)
        print(reply or f"(action={action})")
        return

    if args.mode == "sync-commands":
        sync_commands(store)
        return

    if args.mode == "inspect":
        post = get_latest(enforce_age=True)
        if post:
            Path("latest.json").write_text(json.dumps(post, ensure_ascii=False), encoding="utf-8")
            # Only digits from Telegram data-post. Avoid injecting untrusted HTML into workflow outputs.
            if os.getenv("GITHUB_OUTPUT"):
                with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
                    f.write(f"post_id={post['id']}\n")
            print(f"Latest active #Hell: {post['id']} (tags={post['hashtags']})")
        else:
            print("No active #Hell found in preview")
        return

    post = json.loads(Path(args.file or "latest.json").read_text(encoding="utf-8"))
    notify(post, store)


if __name__ == "__main__":
    main()
