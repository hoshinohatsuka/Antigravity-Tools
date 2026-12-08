#!/usr/bin/env python3
"""
Deterministic APNG -> Animated WebP converter, PSNR/alpha-fringe auditor,
and 45-tile (50-file) visual contact-sheet generator for P4 sign-off.
"""
import argparse
import hashlib
import json
import math
import os
import shutil
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SPRITES_ROOT = os.path.join(ROOT, "Antigravity-Dream-Skin", "assets", "gemineko-hive", "sprites")
STAGE_DIR = os.path.join(ROOT, "dist", "webp-qa-stage")

DARK_BG = (24, 24, 34, 255)
LIGHT_BG = (245, 243, 250, 255)


def find_all_apngs(sprites_root):
    items = []
    for dp, dns, fns in os.walk(sprites_root):
        dns.sort()
        for fn in sorted(fns):
            if not fn.lower().endswith(".png"):
                continue
            p = os.path.join(dp, fn)
            try:
                with Image.open(p) as im:
                    n_frames = getattr(im, "n_frames", 1)
                    is_anim = bool(getattr(im, "is_animated", False) and n_frames > 1)
                    size = im.size
            except Exception:
                continue
            if is_anim:
                rel = os.path.relpath(p, sprites_root).replace("\\", "/")
                sha = hashlib.sha256(open(p, "rb").read()).hexdigest()
                items.append({
                    "abs": p,
                    "rel": rel,
                    "bytes": os.path.getsize(p),
                    "frames": n_frames,
                    "width": size[0],
                    "height": size[1],
                    "sha256": sha,
                })
    return items


def extract_frames(img_path):
    frames = []
    durations = []
    with Image.open(img_path) as im:
        n = getattr(im, "n_frames", 1)
        for i in range(n):
            im.seek(i)
            dur = int(im.info.get("duration", 100) or 100)
            frames.append(im.convert("RGBA").copy())
            durations.append(max(20, dur))
    return frames, durations


def composite_on(rgba_img, bg_rgba):
    bg = Image.new("RGBA", rgba_img.size, bg_rgba)
    return Image.alpha_composite(bg, rgba_img).convert("RGB")


def compute_psnr(rgb_a, rgb_b):
    import numpy as np
    a = np.asarray(rgb_a, dtype=np.float64)
    b = np.asarray(rgb_b, dtype=np.float64)
    mse = float(np.mean((a - b) ** 2))
    if mse <= 1e-10:
        return 99.0
    return round(10.0 * math.log10((255.0 ** 2) / mse), 2)


def compute_alpha_psnr(rgba_a, rgba_b):
    import numpy as np
    a = np.asarray(rgba_a.getchannel("A"), dtype=np.float64)
    b = np.asarray(rgba_b.getchannel("A"), dtype=np.float64)
    mse = float(np.mean((a - b) ** 2))
    if mse <= 1e-10:
        return 99.0
    return round(10.0 * math.log10((255.0 ** 2) / mse), 2)


def fit_box(img, box_w, box_h):
    w, h = img.size
    scale = min(box_w / max(1, w), box_h / max(1, h))
    nw = max(1, int(round(w * scale)))
    nh = max(1, int(round(h * scale)))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (box_w, box_h), img.getpixel((0, 0)))
    canvas.paste(resized, ((box_w - nw) // 2, (box_h - nh) // 2))
    return canvas


def head_zoom_crop(rgba_img, out_w, out_h):
    """2.4x zoom on upper-center face/hair/eye alpha boundary over split dark/light background."""
    w, h = rgba_img.size
    # Find non-empty alpha bounding box so crop always hits the character's head & eyes
    bbox = rgba_img.getchannel("A").getbbox() or (0, 0, w, h)
    bw = max(32, bbox[2] - bbox[0])
    bh = max(32, bbox[3] - bbox[1])
    crop_w = max(48, int(bw * 0.48))
    crop_h = max(48, int(crop_w * (out_h / out_w)))
    cx = (bbox[0] + bbox[2]) // 2
    cy = bbox[1] + int(bh * 0.28)
    x0 = max(0, min(w - crop_w, cx - crop_w // 2))
    y0 = max(0, min(h - crop_h, cy - crop_h // 2))
    sub = rgba_img.crop((x0, y0, min(w, x0 + crop_w), min(h, y0 + crop_h)))

    bg = Image.new("RGBA", sub.size, DARK_BG)
    right_half = Image.new("RGBA", (sub.size[0] // 2, sub.size[1]), LIGHT_BG)
    bg.paste(right_half, (sub.size[0] - right_half.size[0], 0))
    comp = Image.alpha_composite(bg, sub).convert("RGB")
    return comp.resize((out_w, out_h), Image.Resampling.NEAREST)


def error_heatmap(rgba_orig, rgba_webp, out_w, out_h):
    import numpy as np
    a = np.asarray(composite_on(rgba_orig, DARK_BG), dtype=np.int16)
    b = np.asarray(composite_on(rgba_webp, DARK_BG), dtype=np.int16)
    diff = np.clip(np.abs(a - b) * 8, 0, 255).astype(np.uint8)
    im = Image.fromarray(diff, mode="RGB")
    return fit_box(im, out_w, out_h)


def render_contact_sheets(unique_records, sheet_dir):
    os.makedirs(sheet_dir, exist_ok=True)
    font = ImageFont.load_default()
    per_sheet = 9
    cols = 3
    tile_w, tile_h = 620, 470
    pad = 14
    header_h = 46
    sheet_paths = []

    for s_idx in range(0, len(unique_records), per_sheet):
        batch = unique_records[s_idx:s_idx + per_sheet]
        rows = math.ceil(len(batch) / cols)
        sw = pad + cols * (tile_w + pad)
        sh = header_h + pad + rows * (tile_h + pad)
        sheet = Image.new("RGB", (sw, sh), (15, 16, 24))
        draw = ImageDraw.Draw(sheet)
        sheet_num = (s_idx // per_sheet) + 1
        total_sheets = math.ceil(len(unique_records) / per_sheet)
        draw.text(
            (pad, 14),
            f"Antigravity P4 APNG -> Animated WebP (Q92) Visual Sign-Off Sheet {sheet_num}/{total_sheets}  |  "
            f"Items {s_idx + 1}-{s_idx + len(batch)} of {len(unique_records)} unique animations (50 files total)",
            fill=(230, 232, 248),
            font=font,
        )

        for idx, rec in enumerate(batch):
            r = idx // cols
            c = idx % cols
            tx = pad + c * (tile_w + pad)
            ty = header_h + pad + r * (tile_h + pad)
            draw.rectangle([tx, ty, tx + tile_w, ty + tile_h], fill=(26, 28, 40), outline=(68, 74, 104), width=1)

            orig_kb = rec["origBytes"] / 1024.0
            webp_kb = rec["webpBytes"] / 1024.0
            pct = (1.0 - rec["webpBytes"] / max(1, rec["origBytes"])) * 100.0
            title = (
                f"#{rec['index']:02d} {rec['rel']} ({rec['frames']}f {rec['width']}x{rec['height']})  "
                f"{orig_kb:.0f}KB -> {webp_kb:.0f}KB (-{pct:.1f}%)"
            )
            sub = (
                f"Dark PSNR: {rec['minDarkPsnr']:.1f}dB | Light PSNR: {rec['minLightPsnr']:.1f}dB | "
                f"Alpha PSNR: {rec['minAlphaPsnr']:.1f}dB | aliases: {len(rec['Duplicates'])}"
            )
            draw.text((tx + 8, ty + 6), title, fill=(242, 244, 255), font=font)
            draw.text((tx + 8, ty + 22), sub, fill=(156, 224, 184), font=font)

            o_frames = rec["_origFrames"]
            w_frames = rec["_webpFrames"]
            mid = len(o_frames) // 2

            # Row 1: 4 full-frame panels (145x188)
            pw, ph = 145, 188
            top_y = ty + 42
            panels_top = [
                ("Orig Dark f0", fit_box(composite_on(o_frames[0], DARK_BG), pw, ph)),
                ("WebP Dark f0", fit_box(composite_on(w_frames[0], DARK_BG), pw, ph)),
                (f"Orig Light f{mid}", fit_box(composite_on(o_frames[mid], LIGHT_BG), pw, ph)),
                (f"WebP Light f{mid}", fit_box(composite_on(w_frames[mid], LIGHT_BG), pw, ph)),
            ]
            for pi, (lbl, pim) in enumerate(panels_top):
                px = tx + 8 + pi * (pw + 8)
                sheet.paste(pim, (px, top_y))
                draw.rectangle([px, top_y, px + pw, top_y + 15], fill=(12, 13, 20))
                draw.text((px + 4, top_y + 2), lbl, fill=(220, 224, 245), font=font)

            # Row 2: 3 zoom/error panels (194x214)
            zw, zh = 194, 214
            bot_y = top_y + ph + 10
            panels_bot = [
                ("2.4x Orig Face/Alpha Split", head_zoom_crop(o_frames[0], zw, zh)),
                ("2.4x WebP Face/Alpha Split", head_zoom_crop(w_frames[0], zw, zh)),
                ("8x Abs Error Heatmap", error_heatmap(o_frames[0], w_frames[0], zw, zh)),
            ]
            for zi, (lbl, zim) in enumerate(panels_bot):
                zx = tx + 8 + zi * (zw + 11)
                sheet.paste(zim, (zx, bot_y))
                draw.rectangle([zx, bot_y, zx + zw, bot_y + 15], fill=(12, 13, 20))
                draw.text((zx + 4, bot_y + 2), lbl, fill=(255, 224, 150) if zi == 2 else (220, 224, 245), font=font)

        out_p = os.path.join(sheet_dir, f"apng-webp-sheet-{sheet_num}.png")
        sheet.save(out_p, format="PNG", optimize=True)
        sheet_paths.append(out_p)
    return sheet_paths


def stage_and_audit(quality=92, sheet_dir=None):
    apngs = find_all_apngs(SPRITES_ROOT)
    if not apngs:
        raise RuntimeError(f"No APNG files found in {SPRITES_ROOT}")

    if os.path.exists(STAGE_DIR):
        shutil.rmtree(STAGE_DIR)
    os.makedirs(STAGE_DIR, exist_ok=True)

    by_sha = {}
    for item in apngs:
        by_sha.setdefault(item["sha256"], []).append(item)

    unique_records = []
    all_files_report = []

    for u_idx, (sha, group) in enumerate(sorted(by_sha.items(), key=lambda kv: kv[1][0]["rel"]), 1):
        primary = group[0]
        o_frames, durations = extract_frames(primary["abs"])
        rel_webp = primary["rel"][:-4] + ".webp"
        out_webp = os.path.join(STAGE_DIR, rel_webp.replace("/", os.sep))
        os.makedirs(os.path.dirname(out_webp), exist_ok=True)

        o_frames[0].save(
            out_webp,
            format="WEBP",
            save_all=True,
            append_images=o_frames[1:],
            duration=durations,
            loop=0,
            quality=quality,
            method=4,
            exact=True,
        )

        w_frames, w_durations = extract_frames(out_webp)
        assert len(w_frames) == len(o_frames), f"Frame count mismatch on {primary['rel']}"

        dark_psnrs = []
        light_psnrs = []
        alpha_psnrs = []
        for of, wf in zip(o_frames, w_frames):
            dark_psnrs.append(compute_psnr(composite_on(of, DARK_BG), composite_on(wf, DARK_BG)))
            light_psnrs.append(compute_psnr(composite_on(of, LIGHT_BG), composite_on(wf, LIGHT_BG)))
            alpha_psnrs.append(compute_alpha_psnr(of, wf))

        webp_bytes = os.path.getsize(out_webp)
        # Copy identical duplicates into stage
        for dup in group[1:]:
            dup_webp = os.path.join(STAGE_DIR, (dup["rel"][:-4] + ".webp").replace("/", os.sep))
            os.makedirs(os.path.dirname(dup_webp), exist_ok=True)
            shutil.copy2(out_webp, dup_webp)

        rec = {
            "index": u_idx,
            "rel": primary["rel"],
            "webpRel": rel_webp,
            "frames": primary["frames"],
            "width": primary["width"],
            "height": primary["height"],
            "origBytes": primary["bytes"],
            "webpBytes": webp_bytes,
            "minDarkPsnr": min(dark_psnrs),
            "minLightPsnr": min(light_psnrs),
            "minAlphaPsnr": min(alpha_psnrs),
            "durationsMs": durations,
            "Duplicates": [g["rel"] for g in group],
            "_origFrames": o_frames,
            "_webpFrames": w_frames,
        }
        unique_records.append(rec)
        for g in group:
            all_files_report.append({
                "origRel": g["rel"],
                "webpRel": g["rel"][:-4] + ".webp",
                "origBytes": g["bytes"],
                "webpBytes": webp_bytes,
                "frames": g["frames"],
                "minDarkPsnr": min(dark_psnrs),
                "minLightPsnr": min(light_psnrs),
                "minAlphaPsnr": min(alpha_psnrs),
            })

    sheets = []
    if sheet_dir:
        sheets = render_contact_sheets(unique_records, sheet_dir)

    total_orig = sum(x["origBytes"] for x in all_files_report)
    total_webp = sum(x["webpBytes"] for x in all_files_report)
    summary = {
        "quality": quality,
        "totalFiles": len(all_files_report),
        "uniqueAnimations": len(unique_records),
        "totalOrigBytes": total_orig,
        "totalWebpBytes": total_webp,
        "savedBytes": total_orig - total_webp,
        "savedMB": round((total_orig - total_webp) / 1048576.0, 2),
        "compressionRatioPct": round((total_webp / max(1, total_orig)) * 100.0, 2),
        "worstDarkPsnr": min(x["minDarkPsnr"] for x in all_files_report),
        "worstLightPsnr": min(x["minLightPsnr"] for x in all_files_report),
        "worstAlphaPsnr": min(x["minAlphaPsnr"] for x in all_files_report),
        "contactSheets": sheets,
        "files": all_files_report,
    }
    report_path = os.path.join(STAGE_DIR, "report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2, ensure_ascii=False)
    print(json.dumps({k: v for k, v in summary.items() if k != "files"}, indent=2, ensure_ascii=False))
    return summary


def apply_staged():
    report_path = os.path.join(STAGE_DIR, "report.json")
    if not os.path.exists(report_path):
        raise RuntimeError("Run --stage first and complete visual sign-off before --apply")
    report = json.load(open(report_path, "r", encoding="utf-8"))
    replaced = 0
    for item in report["files"]:
        src_webp = os.path.join(STAGE_DIR, item["webpRel"].replace("/", os.sep))
        dst_webp = os.path.join(SPRITES_ROOT, item["webpRel"].replace("/", os.sep))
        old_png = os.path.join(SPRITES_ROOT, item["origRel"].replace("/", os.sep))
        if not os.path.exists(src_webp):
            raise RuntimeError(f"Missing staged WebP: {src_webp}")
        shutil.copy2(src_webp, dst_webp)
        if os.path.exists(old_png):
            os.remove(old_png)
        replaced += 1
    print(json.dumps({"applied": replaced, "savedMB": report["savedMB"]}, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--stage", action="store_true")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--quality", type=int, default=92)
    parser.add_argument("--sheet-dir", type=str, default="")
    args = parser.parse_args()
    if args.stage:
        stage_and_audit(quality=args.quality, sheet_dir=args.sheet_dir or None)
    elif args.apply:
        apply_staged()
    else:
        parser.print_help()
        sys.exit(1)
