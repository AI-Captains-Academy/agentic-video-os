#!/usr/bin/env python3
"""M2 proof: measure rendered Fusion frames against the expected BK.life() looks in out/fusion/m2/manifest.json.

  python3 tools/fusion/m2-measure.py <manifest.json> <case id> <png dir> [--prefix NAME_] [--shift N]

Frames are <prefix><abs frame>.png (Resolve's render naming). The first file is frame 0 of the item.
--shift N compares frame f with the expected look of frame f - N (retime test).
Per element and channel it prints the worst error over every frame where the element is measurable.
"""
import sys, glob, json, math, argparse
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("manifest"); ap.add_argument("case"); ap.add_argument("dir")
ap.add_argument("--prefix"); ap.add_argument("--shift", type=int, default=0); ap.add_argument("--only")
a = ap.parse_args()
man = json.load(open(a.manifest)); case = man["cases"][a.case]
files = sorted(glob.glob(f"{a.dir}/{a.prefix or a.case + '_'}*.png"))
assert len(files) >= man["duration"], f"{len(files)} frames found"
S = None  # output px per design px
MARGIN = 110

def clip_box(e, f):
    x0, y0, x1, y1 = e["bbox"]; P = e["clipPad"]
    bx0, by0, w, h = x0 - P, y0 - P, (x1 - x0) + 2 * P, (y1 - y0) + 2 * P
    c = f["clip"]
    if not c or not c.startswith("inset"):
        return x0, y0, x1, y1
    v = [float(s.rstrip("%")) / 100 for s in c[6:-1].split()]
    T, R, B, L = v
    ax, bx, ay, by = bx0 + L * w, bx0 + w - R * w, by0 + T * h, by0 + h - B * h
    return max(x0, ax), max(y0, ay), min(x1, bx), min(y1, by)

worst = {}
def note(eid, k, d, fr):
    key = (eid, k)
    if key not in worst or abs(d) > abs(worst[key][0]):
        worst[key] = (d, fr)

for fr in range(man["duration"]):
    im = np.asarray(Image.open(files[fr]).convert("L")).astype(float)
    if S is None:
        S = im.shape[1] / 1920.0
    for e in case["elements"]:
        if a.only and e["id"] != a.only:
            continue
        fe = fr - a.shift
        if fe < 0 or fe >= man["duration"]:
            continue
        x = e["expect"][fe]
        x0, y0, x1, y1 = e["bbox"]; ox, oy = e["origin"]
        X0, Y0 = int((x0 - MARGIN) * S), int((y0 - MARGIN) * S)
        reg = im[Y0:int((y1 + MARGIN) * S), X0:int((x1 + MARGIN) * S)]
        g = e["gray"]
        pred_peak = min(255.0, g * x["op"] * x["bright"])
        total = reg.sum()
        if e["kind"] == "solid":
            if pred_peak < 25 or x["sx"] * (x1 - x0) < 24 or x["sy"] * (y1 - y0) < 24:
                note(e["id"], "hidden(peak)", reg.max() if pred_peak < 1 else 0, fr)
                continue
            ys, xs = np.mgrid[0:reg.shape[0], 0:reg.shape[1]]
            w_ = reg / total
            cx = ((xs + 0.5) * w_).sum() / S + (X0 / S); cy = ((ys + 0.5) * w_).sum() / S + (Y0 / S)
            vx = (((xs + 0.5) / S + X0 / S - cx) ** 2 * w_).sum(); vy = (((ys + 0.5) / S + Y0 / S - cy) ** 2 * w_).sum()
            cxy = (((xs + 0.5) / S + X0 / S - cx) * ((ys + 0.5) / S + Y0 / S - cy) * w_).sum()
            rcx, rcy = (x0 + x1) / 2, (y0 + y1) / 2
            ecx = ox + (rcx - ox) * x["sx"] + x["x"]; ecy = oy + (rcy - oy) * x["sy"] + x["y"]
            note(e["id"], "x px", cx - ecx, fr); note(e["id"], "y px", cy - ecy, fr)
            # size from the second moment of a box (w²/12), corrected for the Gaussian blur and the rotation
            th = math.radians(x["rot"]); W, H = (x1 - x0) * x["sx"], (y1 - y0) * x["sy"]
            evx = (W * W * math.cos(th) ** 2 + H * H * math.sin(th) ** 2) / 12 + x["blur"] ** 2
            evy = (W * W * math.sin(th) ** 2 + H * H * math.cos(th) ** 2) / 12 + x["blur"] ** 2
            note(e["id"], "w %", (math.sqrt(vx / evx) - 1) * 100, fr); note(e["id"], "h %", (math.sqrt(vy / evy) - 1) * 100, fr)
            if (x1 - x0) / (y1 - y0) > 3:  # bars: orientation (y down → clockwise positive, like SVG rotate)
                note(e["id"], "rot deg", math.degrees(0.5 * math.atan2(2 * cxy, vx - vy)) - x["rot"], fr)
            pk = reg[int((ecy - (Y0 / S)) * S), int((ecx - (X0 / S)) * S)]
            note(e["id"], "peak/255", (pk - pred_peak) / 255, fr)
        elif e["kind"] == "clip":
            bx0, by0, bx1, by1 = clip_box(e, x)
            vis = (bx1 - bx0) > 2 and (by1 - by0) > 2 and pred_peak > 25
            m = reg > pred_peak * 0.5 if vis else reg > 128
            if not vis:
                note(e["id"], "hidden(px)", int(m.sum()), fr); continue
            ys, xs = np.nonzero(m)
            if len(xs) == 0:
                note(e["id"], "missing", 1, fr); continue
            sx = x["sx"]
            ex0 = ox + (bx0 - ox) * sx + x["x"]; ex1 = ox + (bx1 - ox) * sx + x["x"]
            ey0 = oy + (by0 - oy) * x["sy"] + x["y"]; ey1 = oy + (by1 - oy) * x["sy"] + x["y"]
            note(e["id"], "left px", xs.min() / S + X0 / S - ex0, fr); note(e["id"], "right px", (xs.max() + 1) / S + X0 / S - ex1, fr)
            note(e["id"], "top px", ys.min() / S + Y0 / S - ey0, fr); note(e["id"], "bottom px", (ys.max() + 1) / S + Y0 / S - ey1, fr)
        elif e["kind"] == "iris":
            c = x["clip"]
            r = float(c[7:c.index("%")]) / 100 if c else 1.0
            w, h = (x1 - x0) + 2 * e["clipPad"], (y1 - y0) + 2 * e["clipPad"]
            rad = r * math.sqrt(w * w + h * h) / math.sqrt(2)
            ew = min(2 * rad, x1 - x0) * x["sx"]
            if ew < 4 or pred_peak < 25:
                note(e["id"], "hidden(px)", int((reg > 128).sum()), fr); continue
            row = reg[int((((y0 + y1) / 2 + x["y"]) - (Y0 / S)) * S)]
            xs = np.nonzero(row > pred_peak * 0.5)[0]
            note(e["id"], "width px", (xs.max() + 1 - xs.min()) / S - ew, fr)

print(f"case {a.case} shift {a.shift}: worst error per channel (value @ frame)")
for (eid, k), (d, fr) in sorted(worst.items()):
    print(f"  {eid:8s} {k:13s} {d:+9.3f} @ f{fr}")
