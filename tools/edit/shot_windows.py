"""What is said after each b-roll marker, with each word's offset from the marker.

    python3 tools/edit/shot_windows.py <edit_words.json> <markers.json> [--fps=23.976] [--colors=Red,Blue]
                                       [--max=45] [--pre=12] [--out=shot_windows.md]

- edit_words.json: [[start, end, word], ...] on the EDITED timeline (tools/edit/transcribe_words.py).
- markers.json: the Resolve marker dump as returned by timeline_markers get_all ({"<frame>": {color, name, note}},
  frames relative to the timeline start), or a list of {frame, color, name, note}.
- Output: one block per marker: "+d.d:word" for every word from --pre s before the marker to the next marker
  (max --max s). A build spec then says: clip time = A + d, where A is the clip time that lands on the marker.
"""
import json, sys


def load_markers(path):
    m = json.load(open(path))
    if isinstance(m, dict) and "markers" in m:
        m = m["markers"]
    if isinstance(m, dict):
        return [dict(frame=int(f), **v) for f, v in m.items()]
    return m


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    o = dict(a.lstrip("-").split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
    if len(args) != 2:
        sys.exit(__doc__)
    W = json.load(open(args[0]))
    fps = float(o.get("fps", 24000 / 1001))
    colors = set(o.get("colors", "Red,Blue").split(","))
    mx, pre = float(o.get("max", 45)), float(o.get("pre", 12))
    ms = sorted([m for m in load_markers(args[1]) if m["color"] in colors], key=lambda m: m["frame"])
    out = []
    for i, m in enumerate(ms):
        t0 = m["frame"] / fps
        nxt = ms[i + 1]["frame"] / fps if i + 1 < len(ms) else t0 + mx
        end = min(nxt, t0 + mx)
        words = [w for w in W if t0 - pre <= w[0] < end]
        line = " ".join(f"{w[0] - t0:+.1f}:{w[2]}" for w in words)
        out.append(f"## {m['name']}  tl={t0:.2f}s  frame={m['frame']}  gap_to_next={nxt - t0:.1f}s\n"
                   f"note: {m.get('note', '')}\n{line}\n")
    txt = "\n".join(out)
    if o.get("out"):
        open(o["out"], "w").write(txt)
        print(f"{len(ms)} markers -> {o['out']}")
    else:
        print(txt)


if __name__ == "__main__":
    main()
