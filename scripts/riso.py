"""Turn a food image on a plain background into a cut-out + risograph-style print.

Usage:
  python3 scripts/riso.py <input.png> <output_dir> <id> <dark_ink_hex> <light_ink_hex>

Example:
  python3 scripts/riso.py raw/japanese.png src/designs/delivery-riso/cuisines japanese 3A1A06 FFF1DC

Writes <id>-cutout.png and <id>-riso.png (transparent PNGs).
Needs: pip install pillow numpy scipy
Works best when the source image has a flat, plain, light grey background.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def cutout(img):
    a = np.asarray(img).astype(np.float32)
    corners = np.concatenate([a[:8, :8].reshape(-1, 3), a[:8, -8:].reshape(-1, 3), a[-8:, :8].reshape(-1, 3), a[-8:, -8:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    dist = np.sqrt(((a - bg) ** 2).sum(-1))
    sat = a.max(-1) - a.min(-1)
    cand = (dist < 26) & (sat < 14)
    lab, _ = ndimage.label(cand)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    fg = ~np.isin(lab, list(border))
    fg = ndimage.binary_opening(fg, iterations=1)
    lab2, n2 = ndimage.label(fg)
    if n2 > 1:
        sizes = ndimage.sum(fg, lab2, range(1, n2 + 1))
        fg = np.isin(lab2, [i + 1 for i, s in enumerate(sizes) if s > 400])
    fg = ndimage.binary_erosion(fg, iterations=1)
    alpha = Image.fromarray((fg * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))
    rgba = img.convert('RGBA')
    rgba.putalpha(alpha)
    return rgba.crop(alpha.getbbox())


def halftone(value, cell, angle_deg, shape):
    h, w = shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    t = np.deg2rad(angle_deg)
    u = xx * np.cos(t) + yy * np.sin(t)
    v = -xx * np.sin(t) + yy * np.cos(t)
    d = np.sqrt(((u % cell) - cell / 2) ** 2 + ((v % cell) - cell / 2) ** 2)
    return d < np.sqrt(np.clip(value, 0, 1)) * cell * 0.62


def riso(rgba, dark_ink, light_ink, seed=0, light_boost=0.0):
    rng = np.random.default_rng(seed)
    w, h = rgba.size
    rgba = rgba.resize((int(w * 1.4), int(h * 1.4)), Image.LANCZOS)
    arr = np.asarray(rgba).astype(np.float32) / 255
    mask = arr[..., 3] > 0.5
    lum = 0.2126 * arr[..., 0] + 0.7152 * arr[..., 1] + 0.0722 * arr[..., 2]
    lum = ndimage.gaussian_filter(lum, 1.2)
    lo, hi = lum[mask].min(), np.percentile(lum[mask], 99)
    lum = np.clip((lum - lo) / (hi - lo + 1e-6), 0, 1)
    dark_v = np.clip((0.62 - lum) / 0.62, 0, 1) ** 0.9
    light_v = np.clip((lum - (0.42 - light_boost)) / (0.58 + light_boost), 0, 1) ** 0.85
    shape = lum.shape
    dark = halftone(dark_v, 6.0, 22, shape) & mask
    light_shift = ndimage.shift(light_v, (2, 3), order=0)
    mask_shift = ndimage.shift(mask.astype(np.float32), (2, 3), order=0) > 0.5
    light = halftone(light_shift, 6.0, 68, shape) & mask_shift
    grain = rng.random(shape)
    dark &= grain > 0.06
    light &= grain < 0.94
    out = np.zeros((*shape, 4), np.uint8)
    out[light] = (*light_ink, 245)
    out[dark] = (*dark_ink, 240)
    out[light & dark] = (*[int(d * 0.85 + l * 0.15) for d, l in zip(dark_ink, light_ink)], 245)
    return Image.fromarray(out, 'RGBA')


if __name__ == '__main__':
    src, out_dir, cid, dark_hex, light_hex = sys.argv[1:6]
    boost = float(sys.argv[6]) if len(sys.argv) > 6 else 0.0
    c = cutout(Image.open(src).convert('RGB'))
    c.save(f'{out_dir}/{cid}-cutout.png', optimize=True)
    riso(c, hex_rgb(dark_hex), hex_rgb(light_hex), light_boost=boost).save(f'{out_dir}/{cid}-riso.png', optimize=True)
    print('wrote', cid)
