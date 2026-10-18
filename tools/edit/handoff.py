"""Build an editor handoff UPDATE package: only the new media + the current project/timeline exports.

    python3 tools/edit/handoff.py <package-name> <placement.json> [--extra=path1,path2] [--docs=a.md,b.md]

Creates out/handoff/<package-name>/ with:
  Media/B-Roll/<clip files>          symlinks (zip follows them, so the folder costs no disk)
  Media/B-Roll SFX/<sfx wavs>        the -15 dB edit copies named in placement.json
  Project/  Timeline/                left empty for you: export the .drp, FCPXML, EDL and markers CSV
                                     into them from Resolve first (see the edit-to-broll skill)
  Docs/                              copies of --docs files
then zips it to out/handoff/<package-name>.zip once Project/ has a .drp (run again after the exports).
Write README.md into the folder yourself (what is new, relink steps, edit calls to check).

Fusion shots (M6): pass a placement.json / sync-rN.json from tools/fusion/place-shot.mjs instead of a list (several:
comma-separated). A layer movie that IS the timeline item (video.media) goes to Media/Fusion Layers/ and relinks with
the Media Pool like footage; the comp itself travels inside the .drp. The SFX (sfx.file) goes to Media/B-Roll SFX/.
A Fusion Clip carrier has no media file.
"""
import json, os, shutil, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    o = dict(a.lstrip("-").split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
    if len(args) != 2:
        sys.exit(__doc__)
    pkg = os.path.join(ROOT, "out", "handoff", args[0])
    rows, layers = [], set()
    for path in args[1].split(","):
        data = json.load(open(path))
        if isinstance(data, dict):  # a Fusion placement / sync plan
            if data.get("video", {}).get("media"):
                layers.add(data["video"]["media"])
            rows.append({"file": None, "sfx": data["sfx"]["file"]})
        else:
            rows += data
    for d in ("Media/B-Roll", "Media/B-Roll SFX", "Project", "Timeline", "Docs") + (("Media/Fusion Layers",) if layers else ()):
        os.makedirs(os.path.join(pkg, d), exist_ok=True)
    for f in sorted(layers):
        dst = os.path.join(pkg, "Media/Fusion Layers", os.path.basename(f))
        if not os.path.lexists(dst):
            os.symlink(os.path.abspath(f), dst)
    files = {r["file"] for r in rows if r.get("file")} | {p for p in o.get("extra", "").split(",") if p}
    for f in sorted(files):
        dst = os.path.join(pkg, "Media/B-Roll", os.path.basename(f))
        if not os.path.lexists(dst):
            os.symlink(os.path.abspath(f), dst)
    for f in sorted({r["sfx"] for r in rows}):
        if not os.path.exists(f):
            print("missing sfx copy:", f, file=sys.stderr)
            continue
        dst = os.path.join(pkg, "Media/B-Roll SFX", os.path.basename(f))
        if not os.path.lexists(dst):
            os.symlink(os.path.abspath(f), dst)
    for f in [p for p in o.get("docs", "").split(",") if p]:
        shutil.copy(f, os.path.join(pkg, "Docs"))
    drp = [x for x in os.listdir(os.path.join(pkg, "Project")) if x.endswith(".drp")]
    if not drp or not os.path.exists(os.path.join(pkg, "README.md")):
        print(f"folder ready: {pkg}\nnext: export .drp/FCPXML/EDL/markers into it, write README.md, run again to zip")
        return
    z = pkg + ".zip"
    if os.path.exists(z):
        os.remove(z)
    subprocess.run(["zip", "-r", "-q", "-X", os.path.basename(z), os.path.basename(pkg), "-x", "*.DS_Store"], cwd=os.path.dirname(pkg), check=True)
    subprocess.run(["unzip", "-tq", z], check=True)
    print(f"zip ok: {z} ({os.path.getsize(z) / 1e6:.0f} MB)")


if __name__ == "__main__":
    main()
