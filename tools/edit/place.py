"""Plan where each b-roll clip goes on the timeline, so clip time A lands on its marker word.

    python3 tools/edit/place.py <shots.json> <markers.json> <track_dump.json> [--out=placement.json] [--only=a,b]

shots.json:
  {"timeline_fps": 23.976,            # optional, default 24000/1001
   "edit_gain": -15,                  # optional: SFX copy name suffix (<name>.sfx-15dB.wav), default -15
   "shots": [
     {"marker": "Marker 3 — example topic",               # marker name on the timeline
      "name": "example-shot",                             # out/broll/<name>/<name>.mp4
      "a": 1.0,                                          # clip time (s) that lands on the marker frame
      "track": 2,                                        # video track (audio goes on the same index)
      "file": "optional/override/path.mov",
      "split_around": "closing-laptop"}                  # optional: skip the span of the item whose name contains this
   ]}
markers.json: Resolve timeline_markers get_all dump ({"<frame>": {...}}), frames relative to the timeline start.
track_dump.json: {"track": 2, "items": [{"name", "start", "end", "track"?}...], "tl_end_rel": N} — items already on the target video
  track(s), relative frames (timeline get_items, minus the timeline start frame). Leave out items you will delete.

Output rows: rec (record frame, relative), sf/ef (video source frames at the clip's own fps), a_sf/a_ef (audio
source frames at the TIMELINE fps — a WAV takes the project rate at import), len_s.
Rules: a head that starts inside an existing item is trimmed to that item's end; a tail is trimmed to the next
item on the same track or the timeline end. Overlaps between new clips are resolved the same way (earlier wins).
"""
import json, os, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate:format=duration",
                        "-of", "json", path], capture_output=True, text=True)
    j = json.loads(r.stdout or "{}")
    n, d = (j.get("streams") or [{}])[0].get("r_frame_rate", "30/1").split("/")
    return float(j.get("format", {}).get("duration", 0)), float(n) / float(d)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    o = dict(a.lstrip("-").split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
    if len(args) != 3:
        sys.exit(__doc__)
    spec = json.load(open(args[0]))
    mk = json.load(open(args[1]))
    mk = mk.get("markers", mk) if isinstance(mk, dict) else mk
    marks = {v["name"]: int(f) for f, v in mk.items()} if isinstance(mk, dict) else {m["name"]: m["frame"] for m in mk}
    dump = json.load(open(args[2]))
    items, tl_end = dump["items"], dump["tl_end_rel"]
    dump_track = dump.get("track", 2)  # items without their own "track" are on this video track
    FPS = float(spec.get("timeline_fps", 24000 / 1001))
    gain = spec.get("edit_gain", -15)
    only = set(o["only"].split(",")) if o.get("only") else None

    rows = []
    for s in spec["shots"]:
        if only and s["name"] not in only:
            continue
        f = s.get("file") or os.path.join(ROOT, "out", "broll", s["name"], s["name"] + ".mp4")
        if not os.path.exists(f):
            print(f"skip {s['name']}: no file {f}", file=sys.stderr)
            continue
        if s["marker"] not in marks:
            print(f"skip {s['name']}: no marker '{s['marker']}'", file=sys.stderr)
            continue
        L, cfps = probe(f)
        start = marks[s["marker"]] / FPS - s["a"]
        pieces = [(0.0, L)]
        if s.get("split_around"):
            it = next(i for i in items if s["split_around"] in i["name"])
            a, b = it["start"] / FPS - start, it["end"] / FPS - start
            pieces = [(0.0, a), (b, L)]
        for cin, cout in pieces:
            rows.append(dict(name=s["name"], marker=s["marker"], file=f, track=s.get("track", 2), clip_fps=cfps,
                             sfx=os.path.join(os.path.dirname(f), f"{s['name']}.sfx{gain}dB.wav"),
                             start_s=start + cin, clip_in=cin, clip_out=cout))
    rows.sort(key=lambda r: r["start_s"])
    for r in rows:  # head trim against existing items on the same track
        for i in items:
            if i.get("track", dump_track) != r["track"]:
                continue
            a, b = i["start"] / FPS, i["end"] / FPS
            if a <= r["start_s"] < b:
                cut = b - r["start_s"]
                r["start_s"] += cut
                r["clip_in"] += cut
    for r in rows:  # tail trim against the next item (existing or new) on the same track
        nxt = [i["start"] / FPS for i in items if i.get("track", dump_track) == r["track"] and i["start"] / FPS > r["start_s"] + 0.05]
        nxt += [q["start_s"] for q in rows if q is not r and q["track"] == r["track"] and q["start_s"] > r["start_s"] + 0.05]
        limit = min(nxt + [tl_end / FPS])
        r["clip_out"] = min(r["clip_out"], r["clip_in"] + (limit - r["start_s"]))
    for r in rows:
        r["rec"] = int(round(r["start_s"] * FPS))
        r["sf"] = int(round(r["clip_in"] * r["clip_fps"]))
        r["ef"] = int(round(r["clip_out"] * r["clip_fps"]))
        r["a_sf"] = int(round(r["clip_in"] * FPS))
        r["a_ef"] = int(round(r["clip_out"] * FPS))
        r["len_s"] = round(r["clip_out"] - r["clip_in"], 2)
        print(f'{r["name"]:36s} V{r["track"]} rec {r["rec"]:6d} ({r["start_s"]:7.2f}s) in {r["clip_in"]:5.2f} len {r["len_s"]:5.2f}')
    json.dump(rows, open(o.get("out", "placement.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
