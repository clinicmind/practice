#!/usr/bin/env python3
"""
Turns the owner-approved illustration PNGs into the WebP files the app serves (public/img/) and writes the size list
the app reads (src/illustrations/manifest.ts).

    python3 scripts/make-illustrations.py <folder with the approved PNGs>

Needs Python 3 with Pillow and numpy (pip install pillow numpy). Run it again after adding a picture to IMAGES below;
it rewrites every file it makes. The source PNGs are not kept in the repo.

Each picture gets 2-3 widths for srcset. Metadata is not copied. The level icons were drawn on the paper colour;
the background that touches the edges is keyed out with a soft edge, and the three are cropped to one shared square
so the stones keep the same scale next to each other.
"""
import io
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'img'
MANIFEST = ROOT / 'src' / 'illustrations' / 'manifest.ts'

THUMB_WIDTHS = [192, 384]

# Module slugs (content/<lang>/stages/*/<slug>), in course order. src/illustrations/Illustration.tsx maps slug -> picture.
MODULES = [
    'ethics', 'ethics-boundaries', 'ethics-care', 'ethics-culture', 'ethics-judgement', 'ethics-records', 'ethics-risk',
    'virtues', 'intake', 'alliance', 'assessment', 'formulation', 'planning', 'intervention', 'rupture', 'termination',
    'eft-attunement', 'eft-emotion-types', 'eft-focusing', 'eft-two-chair', 'eft-empty-chair', 'eft-transformation',
    'dbt-validation', 'dbt-commitment', 'dbt-chain', 'dbt-solutions', 'dbt-dialectics', 'dbt-tib',
]

# name: (widths, quality). The order here is the order in the manifest.
IMAGES = {
    'landing-hero': ([800, 1600, 2400], 84),
    'how-walkthrough': ([480, 960], 84),
    'how-practice': ([480, 960], 84),
    'how-reflect': ([480, 960], 84),
    'fiction-note': ([480, 960], 84),
    'stage-foundations': ([600, 1200], 84),
    'stage-eft': ([600, 1200], 84),
    'stage-dbt': ([600, 1200], 84),
    'stage-foundations-thumb': (THUMB_WIDTHS, 84),
    'stage-eft-thumb': (THUMB_WIDTHS, 84),
    'stage-dbt-thumb': (THUMB_WIDTHS, 84),
    'level-1': ([96, 192], 90),
    'level-2': ([96, 192], 90),
    'level-3': ([96, 192], 90),
    'level-complete': ([480, 960], 84),
    'empty-progress': ([480, 960], 84),
    'empty-cohort': ([480, 960], 84),
    'login': ([480, 960], 84),
    'not-found': ([480, 960], 84),
    # Second batch (2026-12-14). The 20 module pictures are small transparent icons; the rest sit on the paper colour.
    **{f'module-{slug}': ([96, 192], 88) for slug in MODULES},
    'reflect-header': ([480, 960], 84),
    'join': ([480, 960], 84),
    'self-study': ([480, 960], 84),
    'compare-check': ([480, 960], 84),
    # Third batch (2026-12-15, Muse task M-012): the prologue and the practice pages. module-ethics is in MODULES.
    'prologue-hero': ([480, 960, 1440], 84),
    'prologue-voice': ([480, 960, 1440], 84),
    'prologue-letter': ([480, 960, 1440], 84),
    'practice-guide': ([480, 960], 84),
    'practice-log': ([480, 960], 84),
}
ICONS = ['level-1', 'level-2', 'level-3']
# Small 3:2 crops around the drawing, for the entry page's stage list (the full covers have wide margins).
THUMBS = {'stage-foundations-thumb': 'stage-foundations', 'stage-eft-thumb': 'stage-eft', 'stage-dbt-thumb': 'stage-dbt'}
THUMB_PAD = 0.14
PAPER = np.array([0xF3, 0xF5, 0xF2], dtype=np.float32)  # --paper in src/styles.css
BG_TOLERANCE = 26  # colour distance from the sampled paper colour that still counts as background
RAMP_FROM = 18  # paper texture reaches about 16
PAD = 0.06  # margin kept around the icons' shared crop, as a share of its side


def paper_colour(a: np.ndarray) -> np.ndarray:
    edge = np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3), a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)])
    return np.median(edge, axis=0)


def key_out_background(im: Image.Image) -> Image.Image:
    """RGBA copy with the paper-coloured background connected to the edges made transparent (soft edge)."""
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    dist = np.sqrt(((a - paper_colour(a)) ** 2).sum(axis=2))
    cand = Image.fromarray(np.where(dist < BG_TOLERANCE, 255, 0).astype(np.uint8))
    # Flood from a 1-pixel frame of background so every edge-touching region is reached in one fill.
    framed = Image.new('L', (cand.width + 2, cand.height + 2), 255)
    framed.paste(cand, (1, 1))
    ImageDraw.floodfill(framed, (0, 0), 128, thresh=0)
    bg = np.asarray(framed)[1:-1, 1:-1] == 128
    # Soft edge: inside the keyed background, pixels that are part of a line's anti-aliasing keep some opacity
    # (paper texture stays below RAMP_FROM and goes fully clear); then the mask is feathered by about a pixel.
    alpha = np.where(bg, np.clip((dist - RAMP_FROM) / (BG_TOLERANCE - RAMP_FROM), 0, 1), 1.0)
    alpha_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    out = im.convert('RGBA')
    out.putalpha(alpha_img)
    return out


def shared_icon_box(icons: dict) -> tuple:
    boxes = [np.argwhere(np.asarray(i.getchannel('A')) > 24) for i in icons.values()]
    y0 = min(b[:, 0].min() for b in boxes); y1 = max(b[:, 0].max() for b in boxes)
    x0 = min(b[:, 1].min() for b in boxes); x1 = max(b[:, 1].max() for b in boxes)
    w, h = icons[ICONS[0]].size
    side = max(x1 - x0, y1 - y0) * (1 + 2 * PAD)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    left = int(max(0, min(w - side, cx - side / 2))); top = int(max(0, min(h - side, cy - side / 2)))
    return left, top, left + int(side), top + int(side)


def match_paper(im: Image.Image) -> Image.Image:
    """Shifts the colours so the drawing's background is exactly the page's paper colour, with no visible box."""
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    if not on_paper(a):
        return im.convert('RGB')  # a full-bleed picture (the foundations landscape) keeps its colours
    a = np.clip(a + (PAPER - paper_colour(a)), 0, 255).astype(np.uint8)
    return Image.fromarray(a)


def on_paper(a: np.ndarray) -> bool:
    return float(np.sqrt(((paper_colour(a) - PAPER) ** 2).sum())) < 12


def content_crop(im: Image.Image, ratio: float = 1.5) -> Image.Image:
    """A crop of `ratio` (w/h) around everything that is not background, with THUMB_PAD margin."""
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    if not on_paper(a):
        return im  # full bleed: the whole picture is the drawing
    ys, xs = np.nonzero(np.sqrt(((a - paper_colour(a)) ** 2).sum(axis=2)) > BG_TOLERANCE * 1.5)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    w, h = (x1 - x0) * (1 + 2 * THUMB_PAD), (y1 - y0) * (1 + 2 * THUMB_PAD)
    w, h = max(w, h * ratio), max(h, w / ratio)
    w, h = min(w, im.width, im.height * ratio), min(h, im.height, im.width / ratio)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    left = max(0, min(im.width - w, cx - w / 2)); top = max(0, min(im.height - h, cy - h / 2))
    return im.crop((int(left), int(top), int(left + w), int(top + h)))


def module_icon(im: Image.Image) -> Image.Image:
    """A transparent module picture, cropped to a square around what is drawn (they come with wide empty margins)."""
    im = im.convert('RGBA')
    ys, xs = np.nonzero(np.asarray(im.getchannel('A')) > 24)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    side = max(x1 - x0, y1 - y0) * (1 + 2 * PAD)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    left = int(max(0, min(im.width - side, cx - side / 2))); top = int(max(0, min(im.height - side, cy - side / 2)))
    return im.crop((left, top, left + int(side), top + int(side)))


def save_webp(im: Image.Image, path: Path, quality: int) -> int:
    im = im.copy()
    im.info = {}
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=quality, method=6, alpha_quality=95, exact=False)
    path.write_bytes(buf.getvalue())
    return len(buf.getvalue())


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    # The source PNGs are not kept in the repo, so a folder may hold only the newest batch. A picture whose PNG is
    # missing keeps its files in public/img/ and its line in the manifest as they are.
    kept = {n for n in IMAGES if not (src / f'{n}.png').exists() and n not in THUMBS}
    kept |= {t for t, c in THUMBS.items() if c in kept}
    if {n for n in ICONS if n in kept} not in (set(), set(ICONS)):
        sys.exit('The three level icons are cropped together: give all three PNGs or none.')
    old = dict(re.findall(r"^  '([^']+)': (\{.*\}),$", MANIFEST.read_text(), re.M)) if kept else {}
    missing = [n for n in kept if n not in old]
    if missing:
        sys.exit(f'No PNG and no manifest entry for: {", ".join(missing)}')
    sources = {n: Image.open(src / f'{n}.png') for n in IMAGES if n not in THUMBS and n not in kept}
    sources = {n: (im.convert('RGBA') if n in ICONS else module_icon(im) if n.startswith('module-') else match_paper(im)) for n, im in sources.items()}
    for thumb, cover in THUMBS.items():
        if thumb in kept: continue
        sources[thumb] = content_crop(sources[cover])
    if 'self-study' in sources:  # a small picture on its own row: crop the wide margins so the drawing is not tiny
        sources['self-study'] = content_crop(sources['self-study'], 1.0)
    if not kept & set(ICONS):
        icons = {n: key_out_background(sources[n]) for n in ICONS}
        box = shared_icon_box(icons)
        for n in ICONS:
            sources[n] = icons[n].crop(box)

    entries = []
    total = 0
    for name, (widths, quality) in IMAGES.items():
        if name in kept:
            entries.append(f"  '{name}': {old[name]},")
            continue
        im = sources[name]
        for w in widths:
            h = round(im.height * w / im.width)
            size = save_webp(im.resize((w, h), Image.LANCZOS), OUT / f'{name}-{w}.webp', quality)
            total += size
            print(f'{name}-{w}.webp {w}x{h} {size / 1024:.1f} KB')
        entries.append(f"  '{name}': {{ widths: [{', '.join(map(str, widths))}], width: {im.width}, height: {im.height} }},")
    MANIFEST.write_text(
        '// GENERATED by scripts/make-illustrations.py. Do not edit by hand.\n'
        '// Each picture is served as /img/<name>-<width>.webp; width and height are the source size (for the aspect ratio).\n'
        'export const ILLUSTRATIONS = {\n' + '\n'.join(entries) + '\n} as const;\n\n'
        'export type IllustrationName = keyof typeof ILLUSTRATIONS;\n'
    )
    print(f'total {total / 1024:.1f} KB')


if __name__ == '__main__':
    main()
