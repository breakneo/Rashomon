#!/usr/bin/env python3
"""
《罗生门》本地宣发工厂图形排版引擎（基于本机 Python Pillow + macOS 宋体/黑体）
- 子命令 1: xhs-cards <spec.json>     生成 6 张 1080x1440 (3:4) 古风悬疑小红书推演卡 PNG
- 子命令 2: video-overlays <spec.json> 生成 1080x1920 (9:16) RGBA 视频字幕/人物头像/朱印/断章尾卡图层
"""

import hashlib
import json
import math
import os
import random
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

SONG_CANDIDATES = [
    ("/System/Library/Fonts/Supplemental/Songti.ttc", 0, 1, 4),
    ("/System/Library/Fonts/STSong.ttf", 0, 0, 0),
    ("/System/Library/Fonts/Hiragino Sans GB.ttc", 0, 0, 0),
    ("/System/Library/Fonts/STHeiti Medium.ttc", 0, 0, 0),
    ("/System/Library/Fonts/Supplemental/Arial Unicode.ttf", 0, 0, 0),
]

SANS_CANDIDATES = [
    ("/System/Library/Fonts/STHeiti Medium.ttc", 0),
    ("/System/Library/Fonts/Hiragino Sans GB.ttc", 0),
    ("/System/Library/Fonts/Supplemental/Songti.ttc", 1),
    ("/System/Library/Fonts/Supplemental/Arial Unicode.ttf", 0),
]

KAI_CANDIDATES = [
    ("/System/Library/Fonts/Supplemental/Kaiti.ttc", 0),
    ("/System/Library/Fonts/STKaiti.ttf", 0),
    ("/Library/Fonts/Kaiti.ttc", 0),
    ("/System/Library/Fonts/Supplemental/Songti.ttc", 0),
]

INK_BG = (18, 14, 11, 255)
GOLD = (206, 169, 106, 255)
GOLD_DIM = (206, 169, 106, 145)
GOLD_LIGHT = (234, 206, 152, 255)
PAPER = (245, 236, 218, 255)
PAPER_DIM = (203, 187, 160, 255)
RED_SEAL = (185, 43, 30, 255)
RED_BRIGHT = (224, 72, 54, 255)
CARD_FILL = (20, 15, 11, 224)
CARD_FILL_DARK = (15, 11, 8, 236)
WATERMARK_COLOR = (232, 221, 201, 185)


def load_font(style: str, size: int) -> ImageFont.FreeTypeFont:
    if style == "kai":
        for path, idx in KAI_CANDIDATES:
            if os.path.exists(path):
                try:
                    return ImageFont.truetype(path, size, index=idx)
                except Exception:
                    pass
    if style == "sans":
        for path, idx in SANS_CANDIDATES:
            if os.path.exists(path):
                try:
                    return ImageFont.truetype(path, size, index=idx)
                except Exception:
                    pass
    for path, blk_idx, bold_idx, reg_idx in SONG_CANDIDATES:
        if os.path.exists(path):
            idx = blk_idx if style == "black" else (bold_idx if style == "bold" else reg_idx)
            try:
                return ImageFont.truetype(path, size, index=idx)
            except Exception:
                try:
                    return ImageFont.truetype(path, size, index=0)
                except Exception:
                    pass
    return ImageFont.load_default()


def fit_cover(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    src_w, src_h = img.size
    scale = max(target_w / src_w, target_h / src_h)
    new_w = max(target_w, int(round(src_w * scale)))
    new_h = max(target_h, int(round(src_h * scale)))
    resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    left = (new_w - target_w) // 2
    top = (new_h - target_h) // 2
    return resized.crop((left, top, left + target_w, top + target_h)).convert("RGBA")


def apply_vertical_scrim(canvas: Image.Image, top_alpha: int = 165, mid_alpha: int = 75, bot_alpha: int = 235):
    w, h = canvas.size
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for y in range(h):
        t = y / max(1, h - 1)
        if t < 0.35:
            p = t / 0.35
            a = int(top_alpha * (1 - p) + mid_alpha * p)
        elif t < 0.58:
            a = mid_alpha
        else:
            p = (t - 0.58) / 0.42
            a = int(mid_alpha * (1 - p) + bot_alpha * p)
        draw.line([(0, y), (w, y)], fill=(14, 10, 8, max(0, min(255, a))))
    return Image.alpha_composite(canvas, overlay)


NO_LINE_START = set("，。！？、；：）》」』”’…—")


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_width: int):
    lines = []
    for para in str(text or "").split("\n"):
        if not para:
            lines.append("")
            continue
        cur = ""
        for ch in para:
            trial = cur + ch
            if draw.textlength(trial, font=font) <= max_width or not cur:
                cur = trial
            elif ch in NO_LINE_START and draw.textlength(trial, font=font) <= max_width + 38:
                cur = trial
            else:
                lines.append(cur)
                cur = ch
        if cur:
            lines.append(cur)
    return lines


def draw_wrapped_text(
    draw: ImageDraw.ImageDraw,
    text: str,
    x: int,
    y: int,
    max_width: int,
    font: ImageFont.FreeTypeFont,
    fill,
    line_gap: int = 14,
    max_lines: int = 10,
    align: str = "left",
    shadow: bool = False,
):
    lines = wrap_text(draw, text, font, max_width)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        if len(lines[-1]) > 2:
            lines[-1] = lines[-1][:-1] + "…"
    bbox = font.getbbox("汉")
    line_h = (bbox[3] - bbox[1]) + line_gap
    cy = y
    for line in lines:
        lw = draw.textlength(line, font=font)
        if align == "center":
            lx = int(x + (max_width - lw) / 2)
        elif align == "right":
            lx = int(x + max_width - lw)
        else:
            lx = x
        if shadow:
            draw.text((lx + 2, cy + 3), line, font=font, fill=(0, 0, 0, 195))
        draw.text((lx, cy), line, font=font, fill=fill)
        cy += line_h
    return cy


def draw_seal(draw: ImageDraw.ImageDraw, x: int, y: int, size: int, label: str):
    draw.rounded_rectangle([x, y, x + size, y + size], radius=8, fill=RED_SEAL, outline=(245, 214, 196, 220), width=3)
    draw.rounded_rectangle([x + 6, y + 6, x + size - 6, y + size - 6], radius=4, outline=(248, 222, 206, 160), width=1)
    chars = [ch for ch in str(label or "") if not ch.isspace()][:4]
    if len(chars) <= 2:
        f = load_font("black", int(size * 0.42))
        text = "".join(chars)
        tw = draw.textlength(text, font=f)
        tb = f.getbbox(text)
        th = tb[3] - tb[1]
        draw.text((x + (size - tw) / 2, y + (size - th) / 2 - tb[1]), text, font=f, fill=(255, 245, 232, 255))
    else:
        f = load_font("black", int(size * 0.34))
        grid = [(0, 0), (1, 0), (0, 1), (1, 1)]
        cell = (size - 16) / 2
        for ch, (gx, gy) in zip(chars, grid):
            tw = draw.textlength(ch, font=f)
            tb = f.getbbox(ch)
            th = tb[3] - tb[1]
            cx = x + 8 + gx * cell + (cell - tw) / 2
            cy = y + 8 + gy * cell + (cell - th) / 2 - tb[1]
            draw.text((cx, cy), ch, font=f, fill=(255, 245, 232, 255))


def draw_antique_frame(draw: ImageDraw.ImageDraw, w: int, h: int, page_label: str, series_label: str, watermark: str):
    draw.rectangle([28, 28, w - 28, h - 28], outline=GOLD_DIM, width=2)
    draw.rectangle([38, 38, w - 38, h - 38], outline=(206, 169, 106, 85), width=1)
    f_head = load_font("sans", 24)
    draw.text((64, 58), series_label, font=f_head, fill=GOLD_LIGHT)
    pw = draw.textlength(page_label, font=f_head)
    draw.text((w - 64 - pw, 58), page_label, font=f_head, fill=PAPER_DIM)
    draw.line([(64, 102), (w - 64, 102)], fill=(206, 169, 106, 95), width=1)

    # 右下角合规 AI 辅助水印
    f_wm = load_font("sans", 20)
    ww = draw.textlength(watermark, font=f_wm)
    wx = w - 60 - ww
    wy = h - 76
    draw.rounded_rectangle([wx - 14, wy - 6, w - 48, wy + 30], radius=6, fill=(14, 10, 8, 165), outline=(206, 169, 106, 75), width=1)
    draw.text((wx, wy), watermark, font=f_wm, fill=WATERMARK_COLOR)


def draw_pill(draw: ImageDraw.ImageDraw, x: int, y: int, text: str, bg=(185, 43, 30, 230), fg=PAPER, size: int = 24):
    f = load_font("sans", size)
    tw = draw.textlength(text, font=f)
    tb = f.getbbox(text)
    th = tb[3] - tb[1]
    pad_x, pad_y = 20, 10
    w = int(tw + pad_x * 2)
    h = int(th + pad_y * 2)
    draw.rounded_rectangle([x, y, x + w, y + h], radius=8, fill=bg, outline=(234, 206, 152, 130), width=1)
    draw.text((x + pad_x, y + pad_y - tb[1]), text, font=f, fill=fg)
    return w, h


def load_bg(art_path: str, w: int, h: int) -> Image.Image:
    if art_path and os.path.exists(art_path):
        with Image.open(art_path) as im:
            return fit_cover(im, w, h)
    return Image.new("RGBA", (w, h), INK_BG)


def paste_framed_image(canvas: Image.Image, img_path: str, x: int, y: int, w: int, h: int, border_color=GOLD):
    if not img_path or not os.path.exists(img_path):
        return
    with Image.open(img_path) as im:
        cropped = fit_cover(im, w, h)
    canvas.paste(cropped, (x, y), cropped)
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([x, y, x + w, y + h], outline=border_color, width=3)
    draw.rectangle([x + 6, y + 6, x + w - 6, y + h - 6], outline=(234, 206, 152, 110), width=1)


def draw_horizontal_seal(draw: ImageDraw.ImageDraw, x: int, y: int, w: int, h: int, label: str):
    """横排清晰朱砂勘印（杜绝 2x2 念序歧义）"""
    draw.rounded_rectangle([x, y, x + w, y + h], radius=8, fill=RED_SEAL, outline=(245, 214, 196, 225), width=3)
    draw.rounded_rectangle([x + 6, y + 6, x + w - 6, y + h - 6], radius=4, outline=(248, 222, 206, 175), width=1)
    text = "".join(ch for ch in str(label or "实录院勘印") if not ch.isspace())
    f = load_font("black", int(min(h * 0.44, (w - 28) / max(1, len(text)) * 0.92)))
    tw = draw.textlength(text, font=f)
    tb = f.getbbox(text)
    th = tb[3] - tb[1]
    draw.text((x + (w - tw) / 2, y + (h - th) / 2 - tb[1]), text, font=f, fill=(255, 245, 232, 255))


ROTATE_VERT_CHARS = set("「」『』《》（）—…·")
RIGHT_SHIFT_PUNCT = set("。、，；：！？")


def draw_vertical_glyph(canvas: Image.Image, ch: str, cx: float, cy: float, font: ImageFont.FreeTypeFont, fill):
    """在竖排朱丝栏格心精确居中绘制单字（标点自动旋转或右上偏移，绝不碰线）"""
    if ch in ROTATE_VERT_CHARS:
        box = 96
        tmp = Image.new("RGBA", (box, box), (0, 0, 0, 0))
        td = ImageDraw.Draw(tmp)
        tb = font.getbbox(ch)
        tw = tb[2] - tb[0]
        th = tb[3] - tb[1]
        td.text(((box - tw) / 2 - tb[0], (box - th) / 2 - tb[1]), ch, font=font, fill=fill)
        rot = tmp.rotate(-90, resample=Image.Resampling.BICUBIC)
        canvas.alpha_composite(rot, (int(round(cx - box / 2)), int(round(cy - box / 2))))
        return
    draw = ImageDraw.Draw(canvas)
    tb = font.getbbox(ch)
    tw = tb[2] - tb[0]
    th = tb[3] - tb[1]
    ox = cx - tw / 2 - tb[0]
    oy = cy - th / 2 - tb[1]
    if ch in RIGHT_SHIFT_PUNCT:
        ox += font.size * 0.24
        oy -= font.size * 0.14
    draw.text((ox, oy), ch, font=font, fill=fill)


def draw_organic_vertical_ink_smear(
    canvas: Image.Image,
    cx: float,
    y_start: float,
    y_end: float,
    col_w: float,
    seed_key: str,
):
    """绘制真实毛笔挥毫浓墨涂抹（非圆角矩形黑块：不规则起伏边缘 + 干笔飞白收锋 + 墨晕）"""
    h = max(36.0, y_end - y_start)
    max_half_w = min(col_w * 0.37, 29.0)
    seed_int = int(hashlib.md5(seed_key.encode("utf-8")).hexdigest()[:8], 16)
    rng = random.Random(seed_int)

    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)

    # 1) 柔和宣纸洇墨外缘（浅一层墨晕）
    steps = max(14, int(h / 7))
    left_pts = []
    right_pts = []
    phase1 = rng.uniform(0, math.tau)
    phase2 = rng.uniform(0, math.tau)
    drift_bias = rng.uniform(-2.2, 2.2)

    for i in range(steps + 1):
        t = i / steps
        yy = y_start + t * h
        # 笔锋入纸微尖、中段饱满、收笔斜挑
        taper = 1.0
        if t < 0.08:
            taper = 0.55 + 0.45 * (t / 0.08)
        elif t > 0.90:
            taper = 0.45 + 0.55 * ((1.0 - t) / 0.10)
        wobble = (
            math.sin(t * math.pi * 3.2 + phase1) * 3.1
            + math.cos(t * math.pi * 6.5 + phase2) * 1.6
            + rng.uniform(-1.5, 1.5)
        )
        half_w = max(8.0, (max_half_w + wobble) * taper)
        center_shift = drift_bias * math.sin(t * math.pi) + rng.uniform(-1.4, 1.4)
        left_pts.append((cx + center_shift - half_w, yy))
        right_pts.append((cx + center_shift + half_w, yy))

    # 外层微晕墨（稍宽、柔化）
    halo_poly = [(x - 2.5, y) for x, y in left_pts] + [(x + 2.5, y) for x, y in reversed(right_pts)]
    ld.polygon(halo_poly, fill=(32, 24, 18, 125))
    layer = layer.filter(ImageFilter.GaussianBlur(radius=1.6))

    # 2) 主体浓墨笔触（碳黑带极细暖棕调，贴合古籍徽墨质感）
    core_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    cd = ImageDraw.Draw(core_layer)
    core_poly = left_pts + list(reversed(right_pts))
    cd.polygon(core_poly, fill=(21, 16, 13, 246))

    # 3) 中腹二次复涂重墨层（增强真实毛笔浓淡层次）
    inner_left = [(x + rng.uniform(2.5, 5.2), y) for x, y in left_pts[1:-1]]
    inner_right = [(x - rng.uniform(2.5, 5.2), y) for x, y in right_pts[1:-1]]
    if len(inner_left) >= 3:
        cd.polygon(inner_left + list(reversed(inner_right)), fill=(12, 9, 7, 255))

    # 4) 收笔处 3–4 丝微飞白笔锋与极细墨点（克制不杂乱）
    for _ in range(4):
        bx = cx + rng.uniform(-max_half_w * 0.55, max_half_w * 0.55)
        by0 = y_end - rng.uniform(6, 18)
        by1 = y_end + rng.uniform(4, 14)
        cd.line([(bx, by0), (bx + rng.uniform(-2.5, 2.5), by1)], fill=(24, 18, 14, rng.randint(150, 225)), width=rng.randint(2, 4))
    for _ in range(3):
        sx = cx + rng.uniform(-max_half_w - 5, max_half_w + 5)
        sy = rng.uniform(y_start + 8, y_end - 8)
        sr = rng.uniform(1.0, 2.2)
        cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(24, 18, 14, rng.randint(110, 180)))

    canvas.alpha_composite(layer)
    canvas.alpha_composite(core_layer)


def draw_vertical_redacted_chronicle(
    canvas: Image.Image,
    title: str,
    clauses: list,
    frame_left: int,
    frame_top: int,
    frame_right: int,
    frame_bottom: int,
):
    """在宣纸朱丝栏内绘制右向左竖排毛笔楷书与真实毛笔浓墨涂抹（零红线穿字！）"""
    draw = ImageDraw.Draw(canvas)
    frame_w = frame_right - frame_left
    frame_h = frame_bottom - frame_top

    # 严格等分 11 列朱丝栏（右起第 0 列为篇题，第 1..10 列为四条悬念卷宗正文）
    num_cols = 11
    col_w = frame_w / num_cols

    # 外双框朱丝栏
    draw.rectangle([frame_left - 6, frame_top - 6, frame_right + 6, frame_bottom + 6], outline=(168, 56, 44, 125), width=2)
    draw.rectangle([frame_left, frame_top, frame_right, frame_bottom], outline=(168, 56, 44, 210), width=3)

    # 仅在列与列之间画朱丝栏竖线，文字严格居中于格心，绝不穿字
    for k in range(1, num_cols):
        lx = int(round(frame_right - k * col_w))
        draw.line([(lx, frame_top), (lx, frame_bottom)], fill=(168, 56, 44, 118), width=2)

    # 列 0（最右列）：竖排大字篇题
    col0_cx = frame_right - col_w * 0.5
    clean_title = str(title or "").strip()
    title_chars = list(clean_title)
    title_step = min(64, int((frame_h - 68) / max(1, len(title_chars))))
    f_title = load_font("kai", min(54, max(36, int(title_step * 0.86))))
    ty = frame_top + 48
    for ch in title_chars:
        draw_vertical_glyph(canvas, ch, col0_cx, ty, f_title, (22, 14, 9, 255))
        ty += title_step

    # 组装正文逐字流（带浓墨涂抹标记，每条之间用微空行或新列区分）
    stream = []
    for idx, item in enumerate(clauses[:4]):
        text = str(item.get("clause", "")).strip()
        redact = str(item.get("redact", "")).strip()
        if redact and redact in text:
            pos = text.index(redact)
            for i, ch in enumerate(text):
                stream.append((ch, pos <= i < pos + len(redact), f"c{idx}"))
        else:
            for ch in text:
                stream.append((ch, False, f"c{idx}"))

    # 计算列步进，确保全部 4 条悬念句优雅铺满第 1..10 列（不溢格、不压底边）
    avail_cols = num_cols - 1
    rows_per_col = max(13, math.ceil(len(stream) / avail_cols))
    usable_h = frame_h - 56
    char_step = min(46.0, usable_h / max(1, rows_per_col))
    font_size = min(40, max(28, int(char_step * 0.84)))
    f_body = load_font("kai", font_size)

    # 分列（带竖排避头点，避免标点落在新列第一字）
    columns = []
    cursor = 0
    while cursor < len(stream) and len(columns) < avail_cols:
        end = min(len(stream), cursor + rows_per_col)
        if end < len(stream) and stream[end][0] in NO_LINE_START and end - cursor > 2 and len(columns) < avail_cols - 1:
            end -= 1
        columns.append(stream[cursor:end])
        cursor = end

    # 逐列渲染：先画明文楷书，再把连续涂黑区间以有机毛笔浓墨彻底遮盖（绝不画出底字）
    start_y = frame_top + 38
    for col_idx, col_chars in enumerate(columns):
        cx = frame_right - (col_idx + 1) * col_w - col_w * 0.5
        run_start = None
        run_key = ""
        for r, (ch, is_red, tag) in enumerate(col_chars):
            cy = start_y + r * char_step
            if is_red:
                if run_start is None:
                    run_start = r
                    run_key = f"{title}-{col_idx}-{r}-{tag}"
            else:
                if run_start is not None:
                    y0 = start_y + run_start * char_step - char_step * 0.48
                    y1 = start_y + (r - 1) * char_step + char_step * 0.48
                    draw_organic_vertical_ink_smear(canvas, cx, y0, y1, col_w, run_key)
                    run_start = None
                draw_vertical_glyph(canvas, ch, cx, cy, f_body, (28, 19, 12, 255))
        if run_start is not None:
            y0 = start_y + run_start * char_step - char_step * 0.48
            y1 = start_y + (len(col_chars) - 1) * char_step + char_step * 0.48
            draw_organic_vertical_ink_smear(canvas, cx, y0, y1, col_w, run_key)


def draw_candles_row(draw: ImageDraw.ImageDraw, cx: int, y: int, left_count: int = 2, total: int = 10):
    """在视频断章尾卡绘制 10 支烛火（8 支已熄 + 最后 2 支燃烛）"""
    gap = 28
    wax_w = 24
    total_w = total * wax_w + (total - 1) * gap
    start_x = cx - total_w // 2
    for i in range(total):
        x0 = start_x + i * (wax_w + gap)
        lit = i < left_count
        if lit:
            # 燃烛暖金光晕 + 火苗 + 蜡身
            draw.ellipse([x0 - 16, y - 48, x0 + wax_w + 16, y + 6], fill=(240, 152, 42, 72))
            draw.polygon([(x0 + wax_w // 2, y - 34), (x0 + 4, y - 6), (x0 + wax_w - 4, y - 6)], fill=(255, 194, 72, 255))
            draw.polygon([(x0 + wax_w // 2, y - 22), (x0 + 8, y - 7), (x0 + wax_w - 8, y - 7)], fill=(255, 248, 214, 255))
            draw.rounded_rectangle([x0, y, x0 + wax_w, y + 68], radius=4, fill=(242, 220, 174, 255), outline=GOLD, width=1)
        else:
            # 已熄短烛残蜡
            draw.line([(x0 + wax_w // 2, y + 26), (x0 + wax_w // 2, y + 34)], fill=(86, 74, 62, 220), width=3)
            draw.rounded_rectangle([x0 + 2, y + 34, x0 + wax_w - 2, y + 68], radius=3, fill=(84, 72, 60, 185), outline=(120, 104, 86, 120), width=1)


def render_xhs_card(card: dict, meta: dict):
    W, H = 1080, 1440
    kind = card.get("kind", "cover")
    if kind == "cover_b_ink":
        # 宣纸右向左竖排朱丝栏 + 真实毛笔浓墨涂抹（严禁任何红竖线贯穿文字！）
        canvas = Image.new("RGBA", (W, H), (239, 227, 202, 255))
        # 温和古籍宣纸纸纹暗角渐变
        paper_overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        po_draw = ImageDraw.Draw(paper_overlay)
        for y in range(H):
            t = y / max(1, H - 1)
            shade = int(16 * abs(t - 0.35))
            po_draw.line([(0, y), (W, y)], fill=(150, 118, 72, shade))
        canvas = Image.alpha_composite(canvas, paper_overlay)

        bg_draw = ImageDraw.Draw(canvas)
        # 外缘古籍边框
        bg_draw.rectangle([28, 28, W - 28, H - 28], outline=(168, 56, 44, 210), width=4)
        bg_draw.rectangle([40, 40, W - 40, H - 40], outline=(168, 56, 44, 120), width=2)

        f_head = load_font("sans", 24)
        series_label = meta.get("seriesLabel", "羅生門 · 历史公案推理")
        watermark = meta.get("watermark", "画面/配音含 AI 辅助")
        page_label = card.get("pageLabel", "01B / 06")
        bg_draw.text((68, 58), series_label, font=f_head, fill=(116, 36, 24, 255))
        pw = bg_draw.textlength(page_label, font=f_head)
        bg_draw.text((W - 68 - pw, 58), page_label, font=f_head, fill=(86, 62, 38, 220))
        bg_draw.line([(68, 102), (W - 68, 102)], fill=(168, 56, 44, 155), width=2)

        # 顶栏横排卷宗签与年号（位于朱丝栏格心上方，绝无红线穿字）
        draw_pill(bg_draw, 68, 124, card.get("docHeader", "秘阁实录 · 墨涂秘档"), bg=RED_SEAL, fg=(255, 246, 232, 255), size=25)
        f_era = load_font("bold", 28)
        era_txt = str(card.get("eraCode", "")).strip()
        if era_txt:
            ew = bg_draw.textlength(era_txt, font=f_era)
            bg_draw.text((W - 186 - ew, 134), era_txt, font=f_era, fill=(128, 40, 26, 255))
        draw_seal(bg_draw, W - 166, 114, 96, card.get("seal", "墨涂\n秘档"))

        # 中央朱丝栏：严格右向左竖排毛笔楷书 + 有机毛笔浓墨涂抹（零红线穿字、零剧透）
        draw_vertical_redacted_chronicle(
            canvas,
            card.get("title", ""),
            card.get("redactedClauses", []),
            frame_left=74,
            frame_top=226,
            frame_right=W - 74,
            frame_bottom=964,
        )

        # 底部深漆钩子牌记
        bg_draw = ImageDraw.Draw(canvas)
        bg_draw.rounded_rectangle([54, 992, W - 54, H - 100], radius=16, fill=(20, 14, 10, 248), outline=GOLD, width=3)
        draw_pill(bg_draw, 88, 1020, card.get("hookTag", "浓墨涂黑关键定论 · 你能当堂问出真相吗？"), bg=RED_SEAL, fg=(255, 246, 236, 255), size=24)
        f_hook = load_font("bold", 40)
        ny = draw_wrapped_text(
            bg_draw,
            card.get("headline", ""),
            88,
            1086,
            W - 176,
            f_hook,
            GOLD_LIGHT,
            line_gap=14,
            max_lines=2,
            shadow=True,
        )
        f_sub = load_font("regular", 27)
        draw_wrapped_text(
            bg_draw,
            card.get("subline", ""),
            88,
            ny + 14,
            W - 176,
            f_sub,
            PAPER_DIM,
            line_gap=12,
            max_lines=2,
        )

        # 右下角合规 AI 水印
        f_wm = load_font("sans", 20)
        ww = bg_draw.textlength(watermark, font=f_wm)
        wx = W - 64 - ww
        wy = H - 74
        bg_draw.rounded_rectangle([wx - 14, wy - 6, W - 50, wy + 30], radius=6, fill=(20, 14, 10, 210), outline=GOLD_DIM, width=1)
        bg_draw.text((wx, wy), watermark, font=f_wm, fill=WATERMARK_COLOR)

        out_path = card["outPath"]
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        canvas.convert("RGB").save(out_path, format="PNG", optimize=True)
        return

    canvas = load_bg(card.get("bgArt", ""), W, H)
    if kind == "cover":
        canvas = apply_vertical_scrim(canvas, top_alpha=150, mid_alpha=45, bot_alpha=245)
    else:
        canvas = canvas.filter(ImageFilter.GaussianBlur(radius=3))
        canvas = apply_vertical_scrim(canvas, top_alpha=195, mid_alpha=165, bot_alpha=245)

    draw = ImageDraw.Draw(canvas)
    series_label = meta.get("seriesLabel", "羅生門 · 历史公案推理")
    watermark = meta.get("watermark", "画面/配音含 AI 辅助")
    page_label = card.get("pageLabel", "01 / 06")
    draw_antique_frame(draw, W, H, page_label, series_label, watermark)

    if kind == "cover":
        draw_pill(draw, 72, 134, card.get("badge", "北宋 · 开宝九年"), bg=(28, 21, 15, 225), fg=GOLD_LIGHT, size=26)
        draw_seal(draw, W - 178, 128, 108, card.get("seal", "秘档"))

        # 底部主视觉文案区
        draw.rounded_rectangle([58, 790, W - 58, H - 108], radius=16, fill=(15, 11, 8, 220), outline=GOLD_DIM, width=2)
        draw_pill(draw, 92, 824, card.get("hookTag", "千古疑案 · 当堂对质"), bg=RED_SEAL, fg=(255, 246, 236, 255), size=24)

        f_title = load_font("black", 96)
        draw.text((92, 888), card.get("title", ""), font=f_title, fill=PAPER)
        draw.line([(92, 1006), (W - 92, 1006)], fill=GOLD_DIM, width=2)

        f_hook = load_font("bold", 42)
        next_y = draw_wrapped_text(
            draw,
            card.get("headline", ""),
            92,
            1030,
            W - 184,
            f_hook,
            GOLD_LIGHT,
            line_gap=16,
            max_lines=3,
            shadow=True,
        )
        f_sub = load_font("regular", 30)
        draw_wrapped_text(
            draw,
            card.get("subline", ""),
            92,
            next_y + 18,
            W - 184,
            f_sub,
            PAPER_DIM,
            line_gap=12,
            max_lines=3,
        )

    elif kind == "witness":
        # 人物头像 + 身份卡
        draw.rounded_rectangle([58, 128, W - 58, 520], radius=16, fill=CARD_FILL, outline=GOLD_DIM, width=2)
        paste_framed_image(canvas, card.get("portraitArt", ""), 86, 158, 280, 330)
        draw = ImageDraw.Draw(canvas)

        draw_pill(draw, 396, 162, card.get("slotTag", "证言"), bg=(58, 34, 24, 235), fg=GOLD_LIGHT, size=24)
        draw_seal(draw, W - 166, 152, 86, card.get("seal", "供词"))

        f_name = load_font("black", 58)
        draw.text((396, 230), card.get("speakerName", ""), font=f_name, fill=PAPER)
        f_role = load_font("bold", 30)
        draw.text((396, 306), card.get("speakerTitle", ""), font=f_role, fill=GOLD_LIGHT)
        f_desc = load_font("regular", 26)
        draw_wrapped_text(draw, card.get("speakerDesc", ""), 396, 358, W - 480, f_desc, PAPER_DIM, line_gap=10, max_lines=4)

        # 供词卡片
        draw.rounded_rectangle([58, 548, W - 58, 868], radius=16, fill=CARD_FILL_DARK, outline=GOLD_DIM, width=2)
        draw_pill(draw, 86, 574, card.get("quoteLabel", "当堂口供"), bg=(42, 32, 23, 240), fg=GOLD_LIGHT, size=24)
        f_quote = load_font("bold", 36)
        draw_wrapped_text(
            draw,
            card.get("quoteText", ""),
            86,
            644,
            W - 172,
            f_quote,
            PAPER,
            line_gap=18,
            max_lines=4,
        )

        # 冲突/物证反击块
        draw.rounded_rectangle([58, 896, W - 58, H - 108], radius=16, fill=(38, 16, 14, 232), outline=(217, 74, 56, 210), width=2)
        draw_pill(draw, 86, 924, card.get("clashTag", "致命破绽"), bg=RED_SEAL, fg=(255, 245, 235, 255), size=24)
        ev_art = card.get("evidenceArt", "")
        text_left = 86
        text_width = W - 172
        if ev_art and os.path.exists(ev_art):
            paste_framed_image(canvas, ev_art, 86, 994, 230, 230, border_color=(217, 74, 56, 220))
            draw = ImageDraw.Draw(canvas)
            text_left = 342
            text_width = W - 428
        f_ctitle = load_font("bold", 34)
        cy = draw_wrapped_text(draw, card.get("clashTitle", ""), text_left, 996, text_width, f_ctitle, GOLD_LIGHT, line_gap=12, max_lines=2)
        f_cbody = load_font("regular", 28)
        draw_wrapped_text(draw, card.get("clashBody", ""), text_left, cy + 12, text_width, f_cbody, PAPER, line_gap=13, max_lines=5)

    elif kind == "dilemma":
        draw_pill(draw, 64, 134, card.get("badge", "四大疑点 · 当堂拷问"), bg=RED_SEAL, fg=PAPER, size=26)
        draw_seal(draw, W - 168, 126, 96, card.get("seal", "勘问"))

        f_h = load_font("black", 54)
        cy = draw_wrapped_text(draw, card.get("headline", ""), 64, 214, W - 240, f_h, PAPER, line_gap=16, max_lines=2, shadow=True)
        f_sub = load_font("regular", 28)
        cy = draw_wrapped_text(draw, card.get("subline", ""), 64, cy + 12, W - 128, f_sub, GOLD_LIGHT, line_gap=12, max_lines=2)

        questions = card.get("questions", [])[:4]
        card_top = cy + 28
        card_h = 186
        gap = 22
        f_num = load_font("black", 42)
        f_q = load_font("bold", 33)
        f_hint = load_font("regular", 24)
        for idx, item in enumerate(questions):
            y0 = card_top + idx * (card_h + gap)
            draw.rounded_rectangle([64, y0, W - 64, y0 + card_h], radius=14, fill=CARD_FILL_DARK, outline=GOLD_DIM, width=2)
            draw.rounded_rectangle([88, y0 + 28, 152, y0 + 92], radius=8, fill=RED_SEAL)
            num_txt = ["壹", "贰", "叁", "肆"][idx]
            nw = draw.textlength(num_txt, font=f_num)
            draw.text((88 + (64 - nw) / 2, y0 + 36), num_txt, font=f_num, fill=PAPER)
            qy = draw_wrapped_text(draw, item.get("question", ""), 176, y0 + 28, W - 266, f_q, PAPER, line_gap=12, max_lines=2)
            draw_wrapped_text(draw, item.get("note", ""), 176, qy + 8, W - 266, f_hint, PAPER_DIM, line_gap=8, max_lines=2)

        f_foot = load_font("bold", 32)
        draw_wrapped_text(draw, card.get("footerHook", ""), 64, H - 156, W - 128, f_foot, GOLD_LIGHT, align="center", max_lines=2)

    elif kind == "ending":
        draw_pill(draw, 64, 136, card.get("badge", "罗生门结局 · 落笔成史"), bg=(35, 25, 17, 230), fg=GOLD_LIGHT, size=26)
        draw_seal(draw, W - 172, 126, 102, card.get("seal", "定稿"))

        draw.rounded_rectangle([64, 260, W - 64, 960], radius=18, fill=CARD_FILL_DARK, outline=GOLD, width=2)
        f_quote_lead = load_font("bold", 30)
        draw_wrapped_text(draw, card.get("historyNote", ""), 104, 308, W - 208, f_quote_lead, GOLD_LIGHT, line_gap=14, max_lines=3)
        draw.line([(104, 450), (W - 104, 450)], fill=GOLD_DIM, width=2)

        f_big = load_font("black", 58)
        cy = draw_wrapped_text(draw, card.get("headline", ""), 104, 488, W - 208, f_big, PAPER, line_gap=20, max_lines=3, shadow=True)
        f_body = load_font("regular", 32)
        draw_wrapped_text(draw, card.get("body", ""), 104, cy + 26, W - 208, f_body, PAPER_DIM, line_gap=16, max_lines=5)

        # 底部纯互动 + 横排清晰朱砂勘印牌记（零外链、零二维码、零内部词）
        draw.rounded_rectangle([64, 996, W - 64, H - 110], radius=16, fill=(38, 17, 14, 236), outline=GOLD, width=2)
        f_cta_title = load_font("bold", 36)
        cy2 = draw_wrapped_text(draw, card.get("ctaHeadline", ""), 96, 1028, W - 192, f_cta_title, GOLD_LIGHT, line_gap=12, max_lines=2, align="left")
        f_cta_sub = load_font("regular", 26)
        cy3 = draw_wrapped_text(draw, card.get("ctaSubline", ""), 96, cy2 + 12, W - 192, f_cta_sub, PAPER, line_gap=12, max_lines=3, align="left")
        footer_y = max(cy3 + 18, H - 196)
        f_seal_cap = load_font("bold", 25)
        draw.text((96, footer_y + 18), card.get("pureSealFooter", "羅生門 · 实录院勘印"), font=f_seal_cap, fill=GOLD)
        draw_horizontal_seal(draw, W - 328, footer_y, 232, 66, card.get("pureSealText", "实录院勘印"))

    out_path = card["outPath"]
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)


def render_video_overlay(beat: dict, meta: dict):
    W, H = 1080, 1920
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    mode = beat.get("mode", "dialogue")
    watermark = meta.get("watermark", "画面/配音含 AI 辅助")

    if mode == "cliffhanger":
        # 全屏深墨蒙层，突出最后 2 支烛火拷问与互动钩子
        draw.rectangle([0, 0, W, H], fill=(12, 9, 7, 218))
        draw.rectangle([38, 38, W - 38, H - 38], outline=GOLD_DIM, width=2)
        draw.rectangle([50, 50, W - 50, H - 50], outline=(206, 169, 106, 85), width=1)

        draw_seal(draw, (W - 124) // 2, 270, 124, beat.get("seal", "落笔\n成史"))
        f_case = load_font("bold", 36)
        draw_wrapped_text(draw, beat.get("topLabel", ""), 90, 424, W - 180, f_case, GOLD_LIGHT, align="center", max_lines=2)

        # 绘制最后 2 支烛火视觉焦点
        candles_left = int(beat.get("candlesLeft", 2))
        candles_total = int(beat.get("candlesTotal", 10))
        draw_candles_row(draw, W // 2, 546, left_count=candles_left, total=candles_total)
        f_candle_lbl = load_font("bold", 30)
        draw_wrapped_text(
            draw,
            f"余烛仅剩 {candles_left} / {candles_total} 支 · 烛尽即须落笔",
            90,
            636,
            W - 180,
            f_candle_lbl,
            RED_BRIGHT,
            align="center",
            max_lines=1,
        )

        f_big = load_font("black", 66)
        cy = draw_wrapped_text(draw, beat.get("headline", ""), 84, 718, W - 168, f_big, PAPER, line_gap=24, max_lines=4, align="center", shadow=True)

        draw.line([(180, cy + 36), (W - 180, cy + 36)], fill=GOLD_DIM, width=2)
        f_cta = load_font("bold", 38)
        cy2 = draw_wrapped_text(draw, beat.get("subline", ""), 90, cy + 78, W - 180, f_cta, GOLD_LIGHT, line_gap=18, max_lines=3, align="center")

        draw.rounded_rectangle([130, cy2 + 54, W - 130, cy2 + 160], radius=14, fill=RED_SEAL, outline=GOLD_LIGHT, width=2)
        f_btn = load_font("bold", 36)
        draw_wrapped_text(draw, beat.get("ctaPill", "评论区写下你的落笔选择 ↓"), 150, cy2 + 84, W - 300, f_btn, PAPER, align="center", max_lines=1)
    else:
        # 顶部渐变遮罩
        for y in range(360):
            a = int(195 * (1 - y / 360))
            draw.line([(0, y), (W, y)], fill=(12, 9, 7, a))
        # 底部渐变遮罩（字幕安全区，避开抖音/B站底部 220px 交互区）
        for y in range(1060, H):
            p = (y - 1060) / (H - 1060)
            a = int(238 * min(1.0, p * 1.15))
            draw.line([(0, y), (W, y)], fill=(12, 9, 7, a))

        # 顶栏标题徽章
        f_top = load_font("bold", 30)
        top_text = meta.get("headerLabel", "羅生門 · 历史公案")
        tw = draw.textlength(top_text, font=f_top)
        draw.rounded_rectangle([54, 86, 54 + int(tw) + 46, 146], radius=10, fill=(18, 14, 10, 205), outline=GOLD_DIM, width=2)
        draw.text((77, 98), top_text, font=f_top, fill=GOLD_LIGHT)

        if beat.get("eraTag"):
            f_era = load_font("sans", 24)
            draw.text((58, 162), beat["eraTag"], font=f_era, fill=PAPER_DIM)

        # 反转/矛盾冲击朱印（中段戳穿改口时加盖醒目红印）
        if beat.get("stamp"):
            draw_pill(draw, 54, 224, beat["stamp"], bg=(185, 43, 30, 238), fg=(255, 246, 236, 255), size=30)
        if beat.get("bigRedSeal"):
            draw_seal(draw, W - 200, 106, 136, beat["bigRedSeal"])

        # 字幕面板（位于 y=1260..1680，完美适配 9:16 竖屏安全区）
        panel_top = 1250
        panel_bot = 1665
        draw.rounded_rectangle([48, panel_top, W - 48, panel_bot], radius=18, fill=(17, 13, 10, 222), outline=GOLD_DIM, width=2)

        portrait = beat.get("portraitArt", "")
        text_x = 84
        text_w = W - 168
        if portrait and os.path.exists(portrait):
            paste_framed_image(canvas, portrait, 78, panel_top + 36, 178, 220, border_color=GOLD)
            draw = ImageDraw.Draw(canvas)
            text_x = 286
            text_w = W - 364

        speaker = beat.get("speakerLabel", "")
        if speaker:
            badge_bg = RED_SEAL if beat.get("highlightSpeaker") else (54, 38, 24, 240)
            draw_pill(draw, text_x, panel_top + 36, speaker, bg=badge_bg, fg=PAPER, size=26)
            sub_y = panel_top + 104
        else:
            sub_y = panel_top + 48

        f_sub = load_font("bold", 40)
        draw_wrapped_text(
            draw,
            beat.get("subtitle", ""),
            text_x,
            sub_y,
            text_w,
            f_sub,
            PAPER,
            line_gap=18,
            max_lines=5,
            shadow=True,
        )

    # 右下角低打扰 AI 合规角标
    f_wm = load_font("sans", 22)
    ww = draw.textlength(watermark, font=f_wm)
    wx = W - 56 - ww
    wy = H - 110
    draw.rounded_rectangle([wx - 14, wy - 6, W - 42, wy + 34], radius=6, fill=(14, 10, 8, 175), outline=(206, 169, 106, 90), width=1)
    draw.text((wx, wy), watermark, font=f_wm, fill=WATERMARK_COLOR)

    out_path = beat["overlayPath"]
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    canvas.save(out_path, format="PNG")


def main():
    if len(sys.argv) < 3:
        print("Usage: _pil_renderer.py <xhs-cards|video-overlays> <spec.json>", file=sys.stderr)
        sys.exit(2)
    cmd = sys.argv[1]
    spec_path = sys.argv[2]
    with open(spec_path, "r", encoding="utf-8") as f:
        spec = json.load(f)

    meta = spec.get("meta", {})
    if cmd == "xhs-cards":
        for card in spec.get("cards", []):
            render_xhs_card(card, meta)
        print(f"Rendered {len(spec.get('cards', []))} XHS cards")
    elif cmd == "video-overlays":
        for beat in spec.get("beats", []):
            render_video_overlay(beat, meta)
        print(f"Rendered {len(spec.get('beats', []))} video overlays")
    else:
        print(f"Unknown command: {cmd}", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
