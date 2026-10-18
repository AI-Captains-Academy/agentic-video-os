#!/usr/bin/env python3
"""M3 proof: Resolve renders of the recipe-port comps vs the HyperFrames parity clip, per port region.

  python3 tools/fusion/m3-measure.py <manifest.json> <hf snapshot dir> <resolve png dir> [--case ID] [--dump DIR]

Resolve files: P_<case>_<abs frame>.png (port comp, item i at record frame 86400 + 150 i) and S_<case>_<abs>.png (the
generic M1 translation at the case's rest frame = the known-good pair). Edit runs (live-edit tests) are E_<run>_<abs>.png
rendered from the BASE case's item after its control was changed in Resolve. HF files: frame-NN-at-<t>s.png.
Per region it prints SSIM (Gaussian 11 px / sigma 1.5, luma, 1920 px), mean |diff| and the lit-extent edges (px).
"""
import sys, glob, json, re, argparse, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ap = argparse.ArgumentParser()
ap.add_argument("manifest"); ap.add_argument("hf"); ap.add_argument("res")
ap.add_argument("--case"); ap.add_argument("--dump"); ap.add_argument("--margin", type=float, default=0.01)
a = ap.parse_args()
man = json.load(open(a.manifest)); FPS = man["fps"]
ORDER = [k for k, v in man["cases"].items() if "edit" not in v]

hf_files = {}
for f in glob.glob(os.path.join(a.hf, "frame-*-at-*s.png")):
    m = re.search(r"at-([\d.]+)s\.png$", f)
    hf_files[round(float(m.group(1)), 3)] = f

def luma(path, down):
    im = Image.open(path).convert("RGB")
    if down and im.width != 1920:
        im = im.resize((1920, 1080), Image.BOX)
    x = np.asarray(im).astype(np.float64)
    return 0.2126 * x[..., 0] + 0.7152 * x[..., 1] + 0.0722 * x[..., 2], x

def ssim(x, y):
    C1, C2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    g = lambda z: gaussian_filter(z, 1.5, truncate=3.5)
    mx, my = g(x), g(y)
    sxx, syy, sxy = g(x * x) - mx * mx, g(y * y) - my * my, g(x * y) - mx * my
    return float((((2 * mx * my + C1) * (2 * sxy + C2)) / ((mx * mx + my * my + C1) * (sxx + syy + C2))).mean())

def edges(r, thr=40):
    ys, xs = np.nonzero(r > thr)
    if len(xs) == 0:
        return None
    return xs.min(), xs.max() + 1, ys.min(), ys.max() + 1

def compare(A, B, reg):
    x0, y0, x1, y1 = reg
    ra, rb = A[y0:y1, x0:x1], B[y0:y1, x0:x1]
    ea, eb = edges(ra), edges(rb)
    ed = None if (ea is None) != (eb is None) else 0.0 if ea is None else max(abs(p - q) for p, q in zip(ea, eb))
    return ssim(ra, rb), float(np.abs(ra - rb).mean()), ed

def hf_at(case, f):
    t = round(man["cases"][case]["hfStart"] + f / FPS, 3)
    k = min(hf_files, key=lambda v: abs(v - t))
    assert abs(k - t) < 0.002, f"no HF frame at {t}"
    return hf_files[k]

def res_file(prefix, case_for_item, f):
    i = ORDER.index(case_for_item)
    return os.path.join(a.res, f"{prefix}_{case_for_item}_{86400 + i * 150 + f:08d}.png")

verdict = True
for cid, c in man["cases"].items():
    if a.case and cid != a.case:
        continue
    base = c.get("edit", cid)
    ports = man["cases"][base]["ports"]
    worst = {}
    for f in c["sample"]:
        if "edit" in c:
            rp = os.path.join(a.res, f"E_{cid}_{86400 + ORDER.index(base) * 150 + f:08d}.png")
        else:
            rp = os.path.join(a.res, f"P_{cid}_{86400 + ORDER.index(cid) * 150 + f:08d}.png")
        sp = glob.glob(os.path.join(a.res, f"S_{cid}_f{f:03d}_*.png"))
        if not os.path.exists(rp) or not sp:
            print(f"  missing {rp if not os.path.exists(rp) else 'static f' + str(f)}"); verdict = False; continue
        P, Prgb = luma(rp, True)
        S, _ = luma(sp[0], True)
        H, Hrgb = luma(hf_at(cid, f), False)
        if a.dump:
            os.makedirs(a.dump, exist_ok=True)
            Image.fromarray(np.concatenate([Hrgb, Prgb], axis=1).astype(np.uint8)).resize((1920, 540), Image.BOX).save(os.path.join(a.dump, f"{cid}_f{f:03d}.jpg"), quality=88)
        for p in ports:
            s, mad, ed = compare(P, H, p["region"])
            b, bmad, bed = compare(S, H, p["region"])
            w = worst.setdefault(p["id"], {"gap": (-9, None), "ssim": (9, None), "base": (9, None), "edge": (-1, None)})
            if b - s > w["gap"][0]: w["gap"] = (b - s, f)
            if s < w["ssim"][0]: w["ssim"] = (s, f)
            if b < w["base"][0]: w["base"] = (b, f)
            if ed is None or ed >= w["edge"][0]: w["edge"] = (ed if ed is not None else 999, f)
    print(f"{cid}")
    for p in ports:
        w = worst.get(p["id"])
        if not w:
            continue
        ok = w["gap"][0] <= a.margin
        verdict &= ok
        print(f"  {p['id']:6s} {p['kind']:15s} port SSIM min {w['ssim'][0]:.4f} @f{w['ssim'][1]:<3} known-good min {w['base'][0]:.4f} @f{w['base'][1]:<3} "
              f"worst gap {w['gap'][0]:+.4f} @f{w['gap'][1]:<3} max edge {w['edge'][0]:4.0f}px @f{w['edge'][1]:<3} {'ok' if ok else 'BELOW'}")
print("verdict:", "PASS" if verdict else "FAIL", f"(port SSIM ≥ known-good SSIM − {a.margin} in every region at every sample frame; known-good = the generic M1 translation of the same frame)")
