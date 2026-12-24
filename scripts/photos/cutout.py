# /// script
# requires-python = ">=3.12"
# dependencies = ["rembg[cpu]==2.0.97", "pillow", "numpy", "scipy"]
# ///
"""Cuts products out of photos taken on white. Run by scripts/photos/build.ts.

Reads a JSON list of jobs: [{"in": path, "out": path.png, "mode": name}]. The modes:

object  The model finds the object, which stays opaque. What lies outside it, the
        shadow, becomes transparent black by taking the white out of it.
solid   Like object, and holes are filled. For clocks, plates, rugs, cushions:
        their white middle is part of the product.
whole   Like solid, and what the model only half sees becomes opaque. For a wallet, a pan
        or a headboard that shows its ground.
glass   White is taken out of the whole photo, so clear glass stays clear.
fine    Like object, with a second model. Slower. Better for pale shoes and for bars and
        straps with open space between them.
outline No model: everything inside the outline is product. For flat things that fill
        their outline, such as rugs, paintings and folded sheets.

A mode that ends in -floor ends at the lowest point of the object in each column. For a photo
with a reflection under the product.
"""

import json
import os
import sys
import time

import numpy as np
from PIL import Image
from scipy import ndimage

SIDE = 1600
MODELS = {"object": "isnet-general-use", "solid": "isnet-general-use", "whole": "isnet-general-use", "fine": "birefnet-general-lite"}
sessions: dict = {}


def find(image: Image.Image, mode: str) -> np.ndarray:
    """The mask that the model for this mode gives, 0 to 1."""
    from rembg import new_session, remove

    name = MODELS[mode]
    if name not in sessions:
        sessions[name] = new_session(name, providers=["CPUExecutionProvider"])
    return np.asarray(remove(image, session=sessions[name], only_mask=True, post_process_mask=False)).astype(np.float32) / 255


def cut(path: str, mode: str) -> tuple[Image.Image, list[float]]:
    image = Image.open(path).convert("RGB")
    image.thumbnail((SIDE, SIDE), Image.LANCZOS)
    rgb = np.asarray(image).astype(np.float32)
    # How far each pixel is from white. Four levels of JPEG noise are ignored.
    ink = np.clip((251 - rgb.min(axis=2)) / 247, 0, 1)
    mode, floor = mode.removesuffix("-floor"), mode.endswith("-floor")
    if mode == "glass":
        alpha = ink
        solid = ink > 0.06
    elif mode == "outline":
        closed = ndimage.binary_closing(np.pad(ink > 0.03, 16), iterations=10)[16:-16, 16:-16]
        solid = ndimage.binary_opening(ndimage.binary_fill_holes(closed), iterations=1)
        alpha = np.where(solid, np.maximum(ndimage.gaussian_filter(solid.astype(np.float32), 0.8), ink), 0)
    else:
        mask = find(image, mode)
        if mode == "whole":
            mask = ndimage.gaussian_filter(np.clip(mask * 3 - 0.15, 0, 1), 0.6)
        if mode in ("solid", "whole"):
            mask = np.maximum(mask, ndimage.binary_fill_holes(mask > 0.5).astype(np.float32))
        near = ndimage.binary_dilation(mask > 0.5, iterations=2)
        mask = np.where(near, mask, 0)
        alpha = np.maximum(mask, ink)
        solid = mask > 0.5
        if floor and solid.any():
            last = len(solid) - 1 - np.argmax(solid[::-1], axis=0)
            last = np.where(solid.any(axis=0), last, last[solid.any(axis=0)].max())
            alpha = np.where(np.arange(len(solid))[:, None] <= last + 1, alpha, 0)
        labels, count = ndimage.label(alpha > 0.02)
        if count > 1:  # drop specks that touch nothing
            area = ndimage.sum(alpha > 0.02, labels, range(1, count + 1))
            alpha = np.where(np.isin(labels, 1 + np.flatnonzero(area > 0.002 * area.max())), alpha, 0)
    a = alpha[..., None]
    rgb = np.clip(np.where(a > 1e-3, (rgb - 255 * (1 - a)) / np.maximum(a, 1e-3), 0), 0, 255)
    result = Image.fromarray(np.dstack([rgb, alpha * 255]).round().astype(np.uint8), "RGBA")
    left, top, right, bottom = Image.fromarray(((alpha > 0.06) * 255).astype(np.uint8)).getbbox() or (0, 0, *result.size)
    rows, cols = np.flatnonzero(solid.any(axis=1)), np.flatnonzero(solid.any(axis=0))
    if len(rows) and len(cols):
        left, top, right, bottom = min(left, cols[0]), min(top, rows[0]), max(right, cols[-1] + 1), max(bottom, rows[-1] + 1)
        w, h = right - left, bottom - top
        box = [(cols[0] - left) / w, (rows[0] - top) / h, (cols[-1] + 1 - left) / w, (rows[-1] + 1 - top) / h]
    else:
        box = [0, 0, 1, 1]
    return result.crop((left, top, right, bottom)), [round(float(x), 4) for x in box]


def main() -> None:
    jobs = json.load(open(sys.argv[1]))
    jobs = [j for j in jobs if not os.path.exists(j["out"])]
    if not jobs:
        return
    start = time.time()
    for n, job in enumerate(jobs, 1):
        os.makedirs(os.path.dirname(job["out"]), exist_ok=True)
        try:
            image, box = cut(job["in"], job["mode"])
        except Exception as error:  # one bad photo must not stop the others
            print(f"FAILED {job['in']}: {error}", flush=True)
            continue
        json.dump({"box": box}, open(job["out"] + ".json", "w"))
        image.save(job["out"] + ".tmp", "PNG")
        os.replace(job["out"] + ".tmp", job["out"])
        if n % 25 == 0:
            print(f"{n} of {len(jobs)}, {(time.time() - start) / n:.1f} s each", flush=True)


if __name__ == "__main__":
    main()
