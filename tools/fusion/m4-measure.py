#!/usr/bin/env python3
"""M4 proof: Resolve renders of built shots vs the HyperFrames preview (hyperframes/clips/fusion-shots), per element.

  python3 tools/fusion/m4-measure.py <resolve png dir> [--shots DIR] [--hf DIR] [--plan FILE] [--shot NAME] [--dump DIR]

Inputs (defaults under out/fusion/shots): <name>.report.json (sample frames + regions), resolve-plan.json (which
timeline item holds which comp: item i at record frame 86400 + 150 i), hf/ (snapshots at times.json), and the Resolve
PNGs: P_<name>_<abs>.png (the shot comp), S_<name>_f<NNN>_<abs>.png (the known-good comp of that frame: the same
drawing with the ports baked at that frame), D_<name>_<abs>.png (optional: the same comp with SetDomain crops).
Per region it prints the worst SSIM gap (known-good SSIM − shot SSIM, both against HyperFrames); the M3 rule passes a
region when the gap is ≤ 0.01 at every sample frame. D files are compared with P files pixel by pixel.
"""
import sys, glob, json, re, argparse, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ap = argparse.ArgumentParser()
ap.add_argument("res")
ap.add_argument("--shots", default=os.path.join(root, "out/fusion/shots"))
ap.add_argument("--hf"); ap.add_argument("--plan"); ap.add_argument("--shot"); ap.add_argument("--dump")
ap.add_argument("--times", default=os.path.join(root, "hyperframes/clips/fusion-shots/times.json"))
ap.add_argument("--margin", type=float, default=0.01)
a = ap.parse_args()
hfdir = a.hf or os.path.join(a.shots, "hf")
plan = json.load(open(a.plan or os.path.join(a.shots, "resolve-plan.json")))
times = json.load(open(a.times))["shots"]

hf_files = {}
for f in glob.glob(os.path.join(hfdir, "frame-*-at-*s.png")):
    hf_files[round(float(re.search(r"at-([\d.]+)s\.png$", f).group(1)), 3)] = f

def luma(path):
    im = Image.open(path).convert("RGB")
    if im.width != 1920:
        im = im.resize((1920, 1080), Image.BOX)
    x = np.asarray(im).astype(np.float64)
    return 0.2126 * x[..., 0] + 0.7152 * x[..., 1] + 0.0722 * x[..., 2], x

def ssim(x, y):
    C1, C2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    g = lambda z: gaussian_filter(z, 1.5, truncate=3.5)
    mx, my = g(x), g(y)
    sxx, syy, sxy = g(x * x) - mx * mx, g(y * y) - my * my, g(x * y) - mx * my
    return float((((2 * mx * my + C1) * (2 * sxy + C2)) / ((mx * mx + my * my + C1) * (sxx + syy + C2))).mean())

def hf_at(t):
    k = min(hf_files, key=lambda v: abs(v - round(t, 3)))
    assert abs(k - t) < 0.002, f"no HF frame at {t}"
    return hf_files[k]

item = {(p["kind"], p["shot"], p.get("f")): p["item"] for p in plan}
verdict = True
for name in dict.fromkeys(p["shot"] for p in plan if p["kind"] == "P"):
    if a.shot and name != a.shot:
        continue
    rep = json.load(open(os.path.join(a.shots, f"{name}.report.json")))
    if ("S", name, rep["sample"][0]) not in item:
        continue  # no known-good comps (calibration comps)
    i = item[("P", name, None)]
    worst = {}
    for k, f in enumerate(rep["sample"]):
        rp = os.path.join(a.res, f"P_{name}_{86400 + i * 150 + f:08d}.png")
        sp = glob.glob(os.path.join(a.res, f"S_{name}_f{f:03d}_*.png"))
        if not os.path.exists(rp) or not sp:
            print(f"  {name} f{f}: missing {'P' if not os.path.exists(rp) else 'S'}"); verdict = False; continue
        P, Prgb = luma(rp); S, _ = luma(sp[0]); H, Hrgb = luma(hf_at(times[name]["at"][k]))
        if a.dump:
            os.makedirs(a.dump, exist_ok=True)
            Image.fromarray(np.concatenate([Hrgb, Prgb], axis=1).astype(np.uint8)).resize((1920, 540), Image.BOX).save(os.path.join(a.dump, f"{name}_f{f:03d}.jpg"), quality=88)
        for r in rep["regions"]:
            x0, y0, x1, y1 = r["box"]
            s = ssim(P[y0:y1, x0:x1], H[y0:y1, x0:x1]); b = ssim(S[y0:y1, x0:x1], H[y0:y1, x0:x1])
            w = worst.setdefault(r["id"], {"gap": (-9, None), "ssim": (9, None), "base": (9, None), "mad": (0, None)})
            if b - s > w["gap"][0]: w["gap"] = (b - s, f)
            if s < w["ssim"][0]: w["ssim"] = (s, f)
            if b < w["base"][0]: w["base"] = (b, f)
            m = float(np.abs(P[y0:y1, x0:x1] - H[y0:y1, x0:x1]).mean())
            if m > w["mad"][0]: w["mad"] = (m, f)
    print(name)
    for rid, w in worst.items():
        ok = w["gap"][0] <= a.margin
        verdict &= ok
        print(f"  {rid:10s} shot SSIM min {w['ssim'][0]:.4f} @f{w['ssim'][1]:<3} known-good min {w['base'][0]:.4f} @f{w['base'][1]:<3} "
              f"worst gap {w['gap'][0]:+.4f} @f{w['gap'][1]:<3} max mean|Δ| {w['mad'][0]:5.2f} @f{w['mad'][1]:<3} {'ok' if ok else 'BELOW'}")
    if ("D", name, None) in item:
        j = item[("D", name, None)]; md = 0.0; worst_f = None; seen = 0
        for f in range(rep["frames"]):
            pp = os.path.join(a.res, f"P_{name}_{86400 + i * 150 + f:08d}.png"); dp = os.path.join(a.res, f"D_{name}_{86400 + j * 150 + f:08d}.png")
            if not (os.path.exists(pp) and os.path.exists(dp)):
                continue
            seen += 1
            d = np.abs(np.asarray(Image.open(pp).convert("RGB")).astype(int) - np.asarray(Image.open(dp).convert("RGB")).astype(int))
            if d.max() > md: md, worst_f = float(d.max()), f
        if seen:
            print(f"  SetDomain comp vs shot comp, {seen} frames: max |Δ| {md:.0f} / 255 @f{worst_f}")
print("verdict:", "PASS" if verdict else "FAIL", f"(shot SSIM ≥ known-good SSIM − {a.margin} in every region at every sample frame)")
