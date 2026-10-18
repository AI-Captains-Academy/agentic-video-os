"""Write a per-shot beat sheet from the CUT's word timings: the sheet that both the Fusion builder and mix.mjs read.

    python3 tools/edit/word_beats.py <edit_words.json> <template beats.json> --rec=11768 --frames=390
        --map="crawl=favorite,heavy=fun,done-1=reward,coin=payment,caption=finishing" [--fps=23.976]
        [--id=example-shot] --out=out/edit/<p>/fusion/<shot>/beats.json

- edit_words.json: [[start, end, word], ...] on the edited timeline, seconds from the timeline start
  (tools/edit/transcribe_words.py).
- template: the shot's designed beat sheet (sounds, gains, pans, notes). Its cue times are the design.
- --rec: the record frame (relative to the timeline start) where comp frame 0 lands. Shot time 0 = rec / fps.
- --map: cue = word anchor. A word anchor is "word" (the first match at or after shot time 0), "word#2" (the 2nd
  match), and may add "+0.1" / "-0.05" seconds or "+2f" / "-3f" frames. Matching ignores case and punctuation.
- A cue that is NOT in --map keeps its template gap to the nearest earlier mapped cue, so a rhythm group (done-2..4
  after done-1) moves with its anchor. Cues before the first mapped cue keep their template time.
- Every cue time is snapped to a whole frame of fps (the comp's controls are frames, so the sound uses the same frame).

Output: the template with fps = the timeline rate, duration = frames / fps, and per cue "t" in SHOT time (comp
frame / fps) plus "src": {"word", "wordT", "templateT"} or {"follows", "templateT"}. Validate it with
node tools/beats.mjs <out>.
"""
import json, re, sys


def norm(w):
    return re.sub(r"[^\w']", "", w.lower())


def parse_anchor(a, fps):
    m = re.match(r"^([^#+\-]+)(?:#(\d+))?([+\-][\d.]+f?)?$", a.strip())
    if not m:
        sys.exit(f"bad word anchor: {a}")
    word, nth, off = m.group(1), int(m.group(2) or 1), m.group(3) or "+0"
    secs = float(off[:-1]) / fps if off.endswith("f") else float(off)
    return norm(word), nth, secs


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    o = dict(a.lstrip("-").split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
    if len(args) != 2 or "rec" not in o or "frames" not in o or "out" not in o:
        sys.exit(__doc__)
    W = json.load(open(args[0]))
    tpl = json.load(open(args[1]))
    fps = float(o.get("fps", 24000 / 1001))
    rec, frames = int(o["rec"]), int(o["frames"])
    t0 = rec / fps
    snap = lambda t: round(round(t * fps) / fps, 6)
    amap = {}
    for pair in [p for p in o.get("map", "").split(",") if p]:
        cue, anchor = pair.split("=", 1)
        amap[cue.strip()] = parse_anchor(anchor, fps)
    ids = {c["id"] for c in tpl["cues"]}
    for k in amap:
        if k not in ids:
            sys.exit(f"--map names cue '{k}', which is not in the template")

    cues, last = [], None  # last = (template t, new t, id) of the nearest earlier mapped cue
    for c in sorted(tpl["cues"], key=lambda c: c["t"]):
        c = dict(c)
        tt = c["t"]
        if c["id"] in amap:
            word, nth, off = amap[c["id"]]
            hits = [w for w in W if w[0] >= t0 - 0.05 and norm(w[2]) == word]
            if len(hits) < nth:
                sys.exit(f"cue {c['id']}: word '{word}' #{nth} not found after shot time 0 ({t0:.2f} s)")
            w = hits[nth - 1]
            c["t"] = snap(w[0] - t0 + off)
            c["src"] = {"word": w[2], "wordT": w[0], "templateT": tt}
            last = (tt, c["t"], c["id"])
        elif last:
            c["t"] = snap(last[1] + (tt - last[0]))
            c["src"] = {"follows": last[2], "templateT": tt}
        else:
            c["t"] = snap(tt)
            c["src"] = {"templateT": tt}
        cues.append(c)
    out = dict(tpl)
    out.update(id=o.get("id", tpl.get("id", "shot")), fps=fps, duration=round(frames / fps, 6), cues=cues,
               shot={"rec": rec, "frames": frames, "words": args[0], "template": args[1]})
    late = [c["id"] for c in cues if c["t"] >= frames / fps]
    json.dump(out, open(o["out"], "w"), indent=1)
    for c in cues:
        s = c["src"]
        why = f"word '{s['word']}' @ {s['wordT']:.2f}" if "word" in s else (f"follows {s['follows']}" if "follows" in s else "template")
        print(f"{c['id']:10s} {c['t']:7.3f} s  f{round(c['t'] * fps):4d}  (template {s['templateT']:.2f}, {why})")
    if late:
        print("warn: cues after the shot's last frame: " + ", ".join(late))
    print(f"-> {o['out']}")


if __name__ == "__main__":
    main()
