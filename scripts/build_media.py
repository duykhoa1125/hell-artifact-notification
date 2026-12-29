"""Generate lightweight tutorial video (docs/demo.mp4) and social preview card (docs/og-preview.png).

Uses real in-game task/reward icons from templates/ and a real #Hell sample card from tests/
so both Telegram's /help guide and the SEO Landing Page share a crisp, cohesive visual walkthrough.
"""

from __future__ import annotations

import math
import subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"
TEMPLATES_DIR = ROOT / "templates"
TESTS_DIR = ROOT / "tests"
FONTS_DIR = Path(r"C:\Windows\Fonts")

# Palette matching the light editorial Mini App & Landing Page
BG = (255, 255, 255)
SUBTLE = (246, 246, 249)
LINE = (237, 237, 242)
INK = (16, 16, 20)
INK_2 = (88, 88, 100)
MUTED = (143, 143, 156)
ACCENT = (91, 51, 214)
ACCENT_BG = (244, 240, 255)
ROSE = (225, 29, 72)
ROSE_BG = (255, 241, 244)
DARK_CARD = (20, 21, 28)
PINK = (235, 110, 200)


def load_font(name: str, size: int) -> ImageFont.FreeTypeFont:
    for candidate in (FONTS_DIR / name, FONTS_DIR / "segoeui.ttf", FONTS_DIR / "arial.ttf"):
        if candidate.exists():
            return ImageFont.truetype(str(candidate), size)
    return ImageFont.load_default()


def ease_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3


def ease_in_out(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def load_icon(rel_path: str, size: tuple[int, int], radius: int = 8) -> Image.Image:
    im = Image.open(TEMPLATES_DIR / rel_path).convert("RGBA").resize(size, Image.Resampling.LANCZOS)
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=255)
    out = Image.new("RGBA", size, (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def make_soft_canvas(w: int, h: int) -> Image.Image:
    base = Image.new("RGBA", (w, h), BG + (255,))
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((int(w * 0.42), int(-h * 0.15), int(w * 1.05), int(h * 0.72)), fill=(109, 68, 216, 26))
    gd.ellipse((int(w * 0.58), int(h * 0.35), int(w * 1.12), int(h * 1.15)), fill=(235, 110, 200, 24))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=min(w, h) // 7))
    return Image.alpha_composite(base, glow).convert("RGB")


def draw_gradient_pill(
    img: Image.Image,
    box: tuple[int, int, int, int],
    radius: int,
    c1: tuple[int, int, int] = (39, 21, 127),
    c2: tuple[int, int, int] = (109, 68, 216),
    c3: tuple[int, int, int] = (235, 110, 200),
) -> None:
    x0, y0, x1, y1 = box
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    grad = Image.new("RGBA", (w, h))
    px = grad.load()
    for x in range(w):
        f = x / max(1, w - 1)
        if f < 0.55:
            u = f / 0.55
            r = int(lerp(c1[0], c2[0], u))
            g = int(lerp(c1[1], c2[1], u))
            b = int(lerp(c1[2], c2[2], u))
        else:
            u = (f - 0.55) / 0.45
            r = int(lerp(c2[0], c3[0], u))
            g = int(lerp(c2[1], c3[1], u))
            b = int(lerp(c2[2], c3[2], u))
        for y in range(h):
            px[x, y] = (r, g, b, 255)
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=255)
    img.paste(grad, (x0, y0), mask)


def draw_tap_ripple(img: Image.Image, cx: int, cy: int, progress: float, color: tuple[int, int, int] = ACCENT) -> None:
    if not (0.0 <= progress <= 1.0):
        return
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    r = int(lerp(8, 34, ease_out_cubic(progress)))
    alpha = int(lerp(180, 0, progress))
    od.ellipse((cx - r, cy - r, cx + r, cy + r), outline=color + (alpha,), width=3)
    dot_r = int(lerp(9, 4, progress))
    od.ellipse((cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r), fill=color + (int(alpha * 0.7),))
    merged = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    img.paste(merged)


def build_og_image() -> Path:
    W, H = 1200, 630
    img = make_soft_canvas(W, H)
    d = ImageDraw.Draw(img)

    f_eyebrow = load_font("segoeuib.ttf", 18)
    f_h1 = load_font("georgia.ttf", 58)
    f_h1_i = load_font("georgiai.ttf", 58)
    f_lead = load_font("segoeui.ttf", 20)
    f_cta = load_font("segoeuib.ttf", 19)
    f_card_title = load_font("georgia.ttf", 24)
    f_small = load_font("segoeui.ttf", 15)
    f_small_b = load_font("segoeuib.ttf", 15)
    f_tg = load_font("segoeuib.ttf", 18)

    # Top brand bar
    d.text((70, 52), "Hell composer", font=load_font("georgia.ttf", 28), fill=INK)
    d.line((70, 96, W - 70, 96), fill=LINE, width=1)

    # Left editorial copy
    d.text((70, 128), "LORDS MOBILE · TELEGRAM MINI APP · FREE & OPEN SOURCE", font=f_eyebrow, fill=ACCENT)
    d.text((70, 170), "Every Hell Event", font=f_h1, fill=INK)
    d.text((70, 236), "you care about,", font=f_h1, fill=INK)
    d.text((70, 302), "nothing else.", font=f_h1_i, fill=ACCENT)

    d.text((70, 392), "Filter Watcher, Artifact, Chaos Dragon, Orbs & Monster Chests", font=f_lead, fill=INK_2)
    d.text((70, 424), "by real in-game icons. Clean full-image alerts, zero game login.", font=f_lead, fill=INK_2)

    # Dark CTA button (generic self-host GitHub link, no private bot handle)
    d.rounded_rectangle((70, 488, 390, 544), radius=12, fill=INK)
    d.text((96, 504), "Self-host free on GitHub  →", font=f_cta, fill=(255, 255, 255))

    # Right preview card (Mini App look)
    cx0, cy0, cx1, cy1 = 682, 128, 1130, 558
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((cx0, cy0 + 12, cx1, cy1 + 12), radius=22, fill=(24, 16, 68, 28))
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    img = Image.alpha_composite(img.convert("RGBA"), shadow).convert("RGB")
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=22, fill=(255, 255, 255), outline=(228, 228, 238), width=2)

    d.text((cx0 + 24, cy0 + 20), "Pick game icons", font=f_card_title, fill=INK)
    d.text((cx1 - 122, cy0 + 27), "33 templates", font=f_small, fill=MUTED)

    tiles = [
        ("tasks/artifact.png", "Artifact", True, True),
        ("rewards/watcher.png", "Watcher", False, True),
        ("rewards/chaos_dragon.png", "Chaos Dragon", False, False),
        ("rewards/brilliant_orb.png", "Brilliant Orb", False, False),
        ("rewards/chaos_core.png", "Chaos Core", False, False),
        ("rewards/gryphon_chest.png", "Gryphon", False, False),
    ]
    tw, th, gap = 124, 102, 14
    for idx, (path, label, is_task, on) in enumerate(tiles):
        col, row = idx % 3, idx // 3
        tx = cx0 + 24 + col * (tw + gap)
        ty = cy0 + 68 + row * (th + gap)
        d.rounded_rectangle(
            (tx, ty, tx + tw, ty + th),
            radius=13,
            fill=ACCENT_BG if on else SUBTLE,
            outline=ACCENT if on else (238, 238, 244),
            width=2 if on else 1,
        )
        if is_task:
            ic = load_icon(path, (92, 42), radius=7)
            img.paste(ic, (tx + (tw - 92) // 2, ty + 18), ic)
        else:
            ic = load_icon(path, (54, 54), radius=9)
            img.paste(ic, (tx + (tw - 54) // 2, ty + 12), ic)
        bbox = d.textbbox((0, 0), label, font=f_small_b if on else f_small)
        lw = bbox[2] - bbox[0]
        d.text((tx + (tw - lw) // 2, ty + 73), label, font=f_small_b if on else f_small, fill=INK if on else INK_2)

    # Dark simulated notification at card bottom
    nx0, ny0, nx1, ny1 = cx0 + 24, cy1 - 92, cx1 - 24, cy1 - 22
    d.rounded_rectangle((nx0, ny0, nx1, ny1), radius=14, fill=DARK_CARD)
    d.ellipse((nx0 + 16, ny0 + 17, nx0 + 24, ny0 + 25), fill=PINK)
    d.text((nx0 + 32, ny0 + 12), "Telegram · Hell Composer", font=load_font("segoeui.ttf", 13), fill=(154, 154, 176))
    d.text((nx0 + 16, ny0 + 32), "HELL  ·  Artifact + Watcher", font=f_tg, fill=(255, 255, 255))

    ic1 = load_icon("tasks/artifact.png", (56, 26), radius=5)
    ic2 = load_icon("rewards/watcher.png", (36, 36), radius=7)
    img.paste(ic1, (nx1 - 112, ny0 + 22), ic1)
    img.paste(ic2, (nx1 - 50, ny0 + 17), ic2)

    out_path = DOCS_DIR / "og-preview.png"
    img.save(out_path, optimize=True)
    return out_path


def build_demo_video() -> Path:
    W, H = 768, 432
    FPS = 24
    DURATION = 11.5
    TOTAL_FRAMES = int(FPS * DURATION)

    base_bg = make_soft_canvas(W, H)

    # Preload assets
    ic_tasks = [
        ("artifact", "Artifact", load_icon("tasks/artifact.png", (78, 35), 6)),
        ("research", "Research", load_icon("tasks/research.png", (78, 35), 6)),
        ("training", "Training", load_icon("tasks/training.png", (78, 35), 6)),
        ("labyrinth", "Labyrinth", load_icon("tasks/labyrinth.png", (78, 35), 6)),
    ]
    ic_rewards = [
        ("watcher", "Watcher", load_icon("rewards/watcher.png", (44, 44), 8)),
        ("chaos_dragon", "Chaos Dr.", load_icon("rewards/chaos_dragon.png", (44, 44), 8)),
        ("brilliant_orb", "Bril. Orb", load_icon("rewards/brilliant_orb.png", (44, 44), 8)),
        ("chaos_core", "Chaos Core", load_icon("rewards/chaos_core.png", (44, 44), 8)),
    ]
    sample_hell = Image.open(TESTS_DIR / "hell_sample_1.png").convert("RGB")
    sample_w = 278
    sample_h = int(sample_hell.height * (sample_w / sample_hell.width))
    sample_hell_small = sample_hell.resize((sample_w, min(sample_h, 198)), Image.Resampling.LANCZOS)

    # Fonts
    f_step_num = load_font("georgia.ttf", 20)
    f_title = load_font("georgia.ttf", 34)
    f_title_i = load_font("georgiai.ttf", 34)
    f_sub = load_font("segoeui.ttf", 15)
    f_pill = load_font("segoeuib.ttf", 12)
    f_phone_h = load_font("georgia.ttf", 20)
    f_ui = load_font("segoeui.ttf", 12)
    f_ui_b = load_font("segoeuib.ttf", 12)
    f_tiny = load_font("segoeui.ttf", 11)
    f_tiny_b = load_font("segoeuib.ttf", 11)
    f_btn = load_font("segoeuib.ttf", 13)

    # Phone geometry (right half of 768x432 canvas)
    PX0, PY0, PX1, PY1 = 382, 22, 728, 410
    PW, PH = PX1 - PX0, PY1 - PY0

    steps_meta = [
        ("01", "Open Filters", "Tap the Filters button in Telegram.", 0.0, 2.8),
        ("02", "Pick game icons", "Tap tasks, rewards & exclusions.", 2.8, 7.6),
        ("03", "Get clean alerts", "Full event image when #Hell matches.", 7.6, DURATION),
    ]

    def draw_left_sidebar(img: Image.Image, t_sec: float) -> None:
        d = ImageDraw.Draw(img)
        d.text((38, 34), "Hell composer", font=load_font("georgia.ttf", 21), fill=INK)
        d.text((38, 62), "10-second guide", font=f_tiny, fill=MUTED)

        # Active step heading
        active_idx = 0 if t_sec < 2.8 else (1 if t_sec < 7.6 else 2)
        if active_idx == 0:
            d.text((38, 106), "Start inside", font=f_title, fill=INK)
            d.text((38, 144), "Telegram.", font=f_title_i, fill=ACCENT)
        elif active_idx == 1:
            d.text((38, 106), "Tap the icons", font=f_title, fill=INK)
            d.text((38, 144), "you want.", font=f_title_i, fill=ACCENT)
        else:
            d.text((38, 106), "Never miss", font=f_title, fill=INK)
            d.text((38, 144), "another Hell.", font=f_title_i, fill=ACCENT)

        # 3-step progress list
        y = 212
        for i, (num, title, desc, s0, s1) in enumerate(steps_meta):
            is_cur = i == active_idx
            is_done = i < active_idx
            d.line((38, y, 336, y), fill=ACCENT if is_cur else LINE, width=2 if is_cur else 1)
            d.text((38, y + 10), num, font=f_step_num, fill=ACCENT if (is_cur or is_done) else MUTED)
            d.text((72, y + 10), title, font=f_ui_b if is_cur else f_ui, fill=INK if is_cur else INK_2)
            d.text((72, y + 28), desc, font=f_tiny, fill=INK_2 if is_cur else MUTED)
            y += 62

        # Bottom progress hairline
        bar_w = int(298 * (t_sec / DURATION))
        d.rounded_rectangle((38, 404, 336, 408), radius=2, fill=LINE)
        if bar_w > 4:
            draw_gradient_pill(img, (38, 404, 38 + bar_w, 408), radius=2)

    def draw_phone_shell(img: Image.Image) -> ImageDraw.ImageDraw:
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((PX0 + 4, PY0 + 8, PX1 + 4, PY1 + 8), radius=26, fill=(232, 232, 240))
        d.rounded_rectangle((PX0, PY0, PX1, PY1), radius=26, fill=(255, 255, 255), outline=(222, 222, 234), width=2)
        return d

    def render_scene_chat(img: Image.Image, t_sec: float) -> None:
        d = draw_phone_shell(img)
        # Telegram chat header
        d.rounded_rectangle((PX0 + 2, PY0 + 2, PX1 - 2, PY0 + 50), radius=24, fill=(250, 250, 253))
        d.rectangle((PX0 + 2, PY0 + 30, PX1 - 2, PY0 + 50), fill=(250, 250, 253))
        d.line((PX0 + 2, PY0 + 50, PX1 - 2, PY0 + 50), fill=LINE, width=1)
        d.ellipse((PX0 + 16, PY0 + 12, PX0 + 44, PY0 + 40), fill=ACCENT)
        d.text((PX0 + 24, PY0 + 17), "H", font=f_btn, fill=(255, 255, 255))
        d.text((PX0 + 54, PY0 + 12), "Hell Event Notifier", font=f_ui_b, fill=INK)
        d.text((PX0 + 54, PY0 + 28), "bot · private self-hosted instance", font=f_tiny, fill=MUTED)

        # Chat welcome bubble
        bx0, by0, bx1, by1 = PX0 + 16, PY0 + 68, PX1 - 36, PY0 + 190
        d.rounded_rectangle((bx0, by0, bx1, by1), radius=14, fill=SUBTLE)
        d.text((bx0 + 14, by0 + 12), "HELL EVENT CONTROL PANEL", font=f_ui_b, fill=INK)
        d.text((bx0 + 14, by0 + 34), "Status: Active  ·  Rules: 1", font=f_tiny, fill=INK_2)
        d.text((bx0 + 14, by0 + 54), "Tap Filters below to pick tasks,", font=f_tiny, fill=INK_2)
        d.text((bx0 + 14, by0 + 70), "Watcher, Artifact & Monster Chests.", font=f_tiny, fill=INK_2)

        # Bottom Telegram input bar + pulsing Filters button
        iy0 = PY1 - 54
        d.line((PX0 + 2, iy0, PX1 - 2, iy0), fill=LINE, width=1)
        pulse = 1.0 + 0.04 * math.sin(t_sec * 8.0)
        fw, fh = int(84 * pulse), int(30 * pulse)
        fx = PX0 + 14 + (84 - fw) // 2
        fy = iy0 + 11 + (30 - fh) // 2
        draw_gradient_pill(img, (fx, fy, fx + fw, fy + fh), radius=9)
        d.text((PX0 + 34, iy0 + 18), "Filters", font=f_btn, fill=(255, 255, 255))
        d.rounded_rectangle((PX0 + 108, iy0 + 11, PX1 - 14, iy0 + 41), radius=10, fill=SUBTLE)
        d.text((PX0 + 120, iy0 + 18), "Message...", font=f_ui, fill=MUTED)

        # Tap ripple on Filters at t=1.6..2.3
        if 1.6 <= t_sec <= 2.4:
            draw_tap_ripple(img, PX0 + 56, iy0 + 26, (t_sec - 1.6) / 0.8, color=ACCENT)

    def draw_badge(draw_obj: ImageDraw.ImageDraw, cx: int, cy: int, is_inc: bool) -> None:
        bc = ACCENT if is_inc else ROSE
        draw_obj.ellipse((cx - 7, cy - 7, cx + 7, cy + 7), fill=bc)
        if is_inc:
            draw_obj.line([(cx - 3, cy), (cx - 1, cy + 3), (cx + 4, cy - 3)], fill=(255, 255, 255), width=2)
        else:
            draw_obj.line([(cx - 3, cy - 3), (cx + 3, cy + 3)], fill=(255, 255, 255), width=2)
            draw_obj.line([(cx - 3, cy + 3), (cx + 3, cy - 3)], fill=(255, 255, 255), width=2)

    def render_scene_miniapp(img: Image.Image, t_sec: float, slide_y: int = 0) -> None:
        d = draw_phone_shell(img)
        oy = PY0 + slide_y

        # Mini App header
        d.text((PX0 + 18, oy + 16), "Hell composer", font=f_phone_h, fill=INK)
        d.text((PX1 - 86, oy + 20), "VI / EN", font=f_tiny_b, fill=INK)
        d.line((PX0 + 16, oy + 46, PX1 - 16, oy + 46), fill=LINE, width=1)

        # Tabs
        d.text((PX0 + 18, oy + 54), "Compose", font=f_ui_b, fill=INK)
        d.line((PX0 + 18, oy + 72, PX0 + 72, oy + 72), fill=INK, width=2)
        d.text((PX0 + 92, oy + 54), "Active (1)", font=f_ui, fill=MUTED)
        d.text((PX0 + 164, oy + 54), "Presets", font=f_ui, fill=MUTED)

        # Selection timeline inside scene 2 (t = 2.8 .. 7.6)
        sel_artifact = t_sec >= 3.55
        sel_watcher = t_sec >= 4.55
        mode_exc = t_sec >= 5.25
        sel_lab_exc = t_sec >= 5.75
        saved = t_sec >= 6.75

        # Tasks section header
        d.text((PX0 + 18, oy + 84), "Tasks · empty = any", font=f_tiny_b, fill=MUTED)
        inc_col = ACCENT if not mode_exc else MUTED
        exc_col = ROSE if mode_exc else MUTED
        d.text((PX1 - 114, oy + 84), "Include", font=f_tiny_b, fill=inc_col)
        d.text((PX1 - 62, oy + 84), "Exclude", font=f_tiny_b, fill=exc_col)

        # 2x2 Task grid (real icons)
        tw, th, gx, gy = 148, 52, 12, 8
        task_centers: dict[str, tuple[int, int]] = {}
        for idx, (code, label, ic) in enumerate(ic_tasks):
            col, row = idx % 2, idx // 2
            tx = PX0 + 18 + col * (tw + gx)
            ty = oy + 104 + row * (th + gy)
            task_centers[code] = (tx + tw // 2, ty + th // 2)
            is_inc = code == "artifact" and sel_artifact
            is_exc = code == "labyrinth" and sel_lab_exc
            bg_c = ACCENT_BG if is_inc else (ROSE_BG if is_exc else SUBTLE)
            bd_c = ACCENT if is_inc else (ROSE if is_exc else (242, 242, 247))
            d.rounded_rectangle((tx, ty, tx + tw, ty + th), radius=10, fill=bg_c, outline=bd_c, width=2 if (is_inc or is_exc) else 1)
            img.paste(ic, (tx + 8, ty + 8), ic)
            d.text((tx + 92, ty + 18), label, font=f_tiny_b if (is_inc or is_exc) else f_tiny, fill=ROSE if is_exc else INK)
            if is_inc or is_exc:
                draw_badge(d, tx + tw - 12, ty + 12, is_inc)

        # Rewards section
        d.text((PX0 + 18, oy + 226), "Priority rewards", font=f_tiny_b, fill=MUTED)
        rw, rh, rg = 71, 70, 8
        rew_centers: dict[str, tuple[int, int]] = {}
        for idx, (code, label, ic) in enumerate(ic_rewards):
            rx = PX0 + 18 + idx * (rw + rg)
            ry = oy + 245
            rew_centers[code] = (rx + rw // 2, ry + rh // 2)
            is_inc = code == "watcher" and sel_watcher
            d.rounded_rectangle(
                (rx, ry, rx + rw, ry + rh),
                radius=10,
                fill=ACCENT_BG if is_inc else SUBTLE,
                outline=ACCENT if is_inc else (242, 242, 247),
                width=2 if is_inc else 1,
            )
            img.paste(ic, (rx + (rw - 44) // 2, ry + 7), ic)
            bb = d.textbbox((0, 0), label, font=f_tiny)
            d.text((rx + (rw - (bb[2] - bb[0])) // 2, ry + 53), label, font=f_tiny_b if is_inc else f_tiny, fill=INK)
            if is_inc:
                draw_badge(d, rx + rw - 10, ry + 11, True)

        # Sticky bottom composer bar
        by0 = PY1 - 62
        d.line((PX0 + 2, by0, PX1 - 2, by0), fill=LINE, width=1)
        # Animated 3-segment meter bar
        d.rounded_rectangle((PX0 + 18, by0 + 9, PX1 - 18, by0 + 14), radius=3, fill=(240, 238, 246))
        mx = PX0 + 18
        if sel_artifact:
            d.rounded_rectangle((mx, by0 + 9, mx + 72, by0 + 14), radius=3, fill=(39, 21, 127))
            mx += 75
        if sel_watcher:
            d.rounded_rectangle((mx, by0 + 9, mx + 72, by0 + 14), radius=3, fill=(109, 68, 216))
            mx += 75
        if sel_lab_exc:
            d.rounded_rectangle((mx, by0 + 9, mx + 52, by0 + 14), radius=3, fill=ROSE)

        # Preview text
        parts = []
        if sel_artifact:
            parts.append("Artifact")
        if sel_watcher:
            parts.append("Watcher")
        prev_txt = " + ".join(parts) if parts else "Tap icons above..."
        if sel_lab_exc:
            prev_txt += " · excl. Labyrinth"
        d.text((PX0 + 18, by0 + 22), prev_txt, font=f_ui_b if parts else f_ui, fill=INK if parts else MUTED)

        # Save button
        sbx0, sby0, sbx1, sby1 = PX1 - 102, by0 + 20, PX1 - 16, by0 + 50
        d.rounded_rectangle((sbx0, sby0, sbx1, sby1), radius=9, fill=INK if parts else (232, 232, 239))
        btn_lbl = "Saved!" if saved else "Save filter"
        bb_btn = d.textbbox((0, 0), btn_lbl, font=f_pill)
        d.text((sbx0 + ((sbx1 - sbx0) - (bb_btn[2] - bb_btn[0])) // 2, sby0 + 7), btn_lbl, font=f_pill, fill=(255, 255, 255) if parts else MUTED)

        # Saved toast (cleanly below tab bar, never colliding with title)
        if saved:
            tp = ease_out_cubic((t_sec - 6.75) / 0.25)
            ty = int(lerp(oy + 42, oy + 52, tp))
            d.rounded_rectangle((PX0 + 102, ty, PX1 - 102, ty + 26), radius=8, fill=INK)
            msg = "Filter saved"
            bb_m = d.textbbox((0, 0), msg, font=f_tiny_b)
            d.text((PX0 + (PW - (bb_m[2] - bb_m[0])) // 2, ty + 5), msg, font=f_tiny_b, fill=(255, 255, 255))

        # Tap ripples on each action
        if 3.45 <= t_sec <= 4.05:
            draw_tap_ripple(img, *task_centers["artifact"], (t_sec - 3.45) / 0.6, ACCENT)
        if 4.45 <= t_sec <= 5.05:
            draw_tap_ripple(img, *rew_centers["watcher"], (t_sec - 4.45) / 0.6, ACCENT)
        if 5.15 <= t_sec <= 5.55:
            draw_tap_ripple(img, PX1 - 42, oy + 90, (t_sec - 5.15) / 0.4, ROSE)
        if 5.65 <= t_sec <= 6.25:
            draw_tap_ripple(img, *task_centers["labyrinth"], (t_sec - 5.65) / 0.6, ROSE)
        if 6.65 <= t_sec <= 7.25:
            draw_tap_ripple(img, (sbx0 + sbx1) // 2, (sby0 + sby1) // 2, (t_sec - 6.65) / 0.6, ACCENT)

    def render_scene_alert(img: Image.Image, t_sec: float) -> None:
        d = draw_phone_shell(img)
        # Telegram chat header
        d.rounded_rectangle((PX0 + 2, PY0 + 2, PX1 - 2, PY0 + 48), radius=24, fill=(250, 250, 253))
        d.rectangle((PX0 + 2, PY0 + 28, PX1 - 2, PY0 + 48), fill=(250, 250, 253))
        d.line((PX0 + 2, PY0 + 48, PX1 - 2, PY0 + 48), fill=LINE, width=1)
        d.ellipse((PX0 + 16, PY0 + 11, PX0 + 42, PY0 + 37), fill=ACCENT)
        d.text((PX0 + 23, PY0 + 16), "H", font=f_btn, fill=(255, 255, 255))
        d.text((PX0 + 52, PY0 + 12), "Hell Event Notifier", font=f_ui_b, fill=INK)
        d.text((PX0 + 52, PY0 + 27), "Just now · Matched Artifact", font=f_tiny, fill=ACCENT)

        # Slide-in clean full-image alert card
        p = ease_out_cubic((t_sec - 7.6) / 0.55)
        dy = int(lerp(36, 0, p))
        card_x0 = PX0 + (PW - sample_hell_small.width) // 2
        card_y0 = PY0 + 66 + dy
        card_x1 = card_x0 + sample_hell_small.width
        card_y1 = card_y0 + sample_hell_small.height + 74

        d.rounded_rectangle((card_x0 - 6, card_y0 - 6, card_x1 + 6, card_y1), radius=14, fill=SUBTLE, outline=LINE, width=1)
        img.paste(sample_hell_small, (card_x0, card_y0))

        # Single crisp caption: HELL
        cap_y = card_y0 + sample_hell_small.height + 10
        d.ellipse((card_x0 + 4, cap_y + 4, card_x0 + 12, cap_y + 12), fill=PINK)
        d.text((card_x0 + 18, cap_y), "HELL", font=f_btn, fill=INK)
        d.text((card_x1 - 52, cap_y + 2), "15:02", font=f_tiny, fill=MUTED)

        # Inline button: VIEW HELL
        btn_y0 = cap_y + 24
        draw_gradient_pill(img, (card_x0, btn_y0, card_x1, btn_y0 + 32), radius=9)
        lbl = "VIEW HELL  →"
        bb = d.textbbox((0, 0), lbl, font=f_btn)
        d.text((card_x0 + (sample_hell_small.width - (bb[2] - bb[0])) // 2, btn_y0 + 7), lbl, font=f_btn, fill=(255, 255, 255))

        if 9.2 <= t_sec <= 9.9:
            draw_tap_ripple(img, (card_x0 + card_x1) // 2, btn_y0 + 16, (t_sec - 9.2) / 0.7, PINK)

    out_path = DOCS_DIR / "demo.mp4"
    ffmpeg_exe = None
    try:
        import imageio_ffmpeg  # type: ignore

        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        ffmpeg_exe = None

    proc = None
    writer = None
    if ffmpeg_exe:
        proc = subprocess.Popen(
            [
                ffmpeg_exe,
                "-y",
                "-f", "rawvideo",
                "-vcodec", "rawvideo",
                "-s", f"{W}x{H}",
                "-pix_fmt", "rgb24",
                "-r", str(FPS),
                "-i", "-",
                "-an",
                "-c:v", "libx264",
                "-pix_fmt", "yuv420p",
                "-profile:v", "main",
                "-crf", "26",
                "-preset", "slow",
                "-movflags", "+faststart",
                str(out_path),
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        writer = cv2.VideoWriter(str(out_path), cv2.CAP_MSMF, cv2.VideoWriter_fourcc(*"H264"), FPS, (W, H))
        if not writer.isOpened():
            raise RuntimeError("Failed to open MSMF H.264 VideoWriter")

    for frame_idx in range(TOTAL_FRAMES):
        t_sec = frame_idx / FPS
        frame = base_bg.copy()
        draw_left_sidebar(frame, t_sec)

        if t_sec < 2.4:
            render_scene_chat(frame, t_sec)
        elif t_sec < 2.85:
            # Smooth crossfade + Mini App slide-up transition
            u = ease_in_out((t_sec - 2.4) / 0.45)
            f1 = frame.copy()
            f2 = frame.copy()
            render_scene_chat(f1, t_sec)
            render_scene_miniapp(f2, 2.85, slide_y=int(lerp(42, 0, u)))
            frame = Image.blend(f1, f2, u)
        elif t_sec < 7.6:
            render_scene_miniapp(frame, t_sec)
        elif t_sec < 8.0:
            u = ease_in_out((t_sec - 7.6) / 0.4)
            f1 = frame.copy()
            f2 = frame.copy()
            render_scene_miniapp(f1, 7.55)
            render_scene_alert(f2, t_sec)
            frame = Image.blend(f1, f2, u)
        elif t_sec > DURATION - 0.5:
            # Smooth loop fade back to Scene 1
            u = ease_in_out((t_sec - (DURATION - 0.5)) / 0.5)
            f1 = frame.copy()
            f2 = base_bg.copy()
            draw_left_sidebar(f2, 0.0)
            render_scene_alert(f1, t_sec)
            render_scene_chat(f2, 0.0)
            frame = Image.blend(f1, f2, u)
        else:
            render_scene_alert(frame, t_sec)

        if proc is not None and proc.stdin is not None:
            proc.stdin.write(frame.tobytes())
        elif writer is not None:
            bgr = cv2.cvtColor(np.array(frame), cv2.COLOR_RGB2BGR)
            writer.write(bgr)

    if proc is not None:
        if proc.stdin is not None:
            proc.stdin.close()
        rc = proc.wait()
        if rc != 0:
            raise RuntimeError(f"ffmpeg exited with code {rc}")
    elif writer is not None:
        writer.release()
    return out_path


def main() -> None:
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    og = build_og_image()
    vid = build_demo_video()
    print(f"Generated {og.relative_to(ROOT)} ({og.stat().st_size / 1024:.1f} KB)")
    print(f"Generated {vid.relative_to(ROOT)} ({vid.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
