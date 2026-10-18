"""Word timings for any audio or video file (local faster-whisper, no cloud).

    python3 tools/edit/transcribe_words.py <media> <out.json> [--model small.en] [--threads 12]

Writes [[start_s, end_s, "word"], ...]. Use it on the EDITED timeline's audio (export a mixdown
from Resolve, or ffmpeg the A1 track) — b-roll timing must come from the cut, not the raw take.
Small.en on CPU runs about 10x real time on an M-series Mac (13 min of talk ~ 80 s).
"""
import json, os, subprocess, sys, tempfile, time

TMP = "/private/var/folders/jl/dpj5x7p17vxb02jjj0xww2pr0000gn/T/opencode"
os.environ.setdefault("HF_HOME", os.path.join(TMP, "hf"))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    opts = dict(a.lstrip("-").split("=", 1) if "=" in a else (a.lstrip("-"), True) for a in sys.argv[1:] if a.startswith("--"))
    if len(args) != 2:
        sys.exit(__doc__)
    src, out = args
    from faster_whisper import WhisperModel

    wav = src
    if not src.lower().endswith(".wav"):
        wav = os.path.join(tempfile.mkdtemp(dir=TMP if os.path.isdir(TMP) else None), "a16k.wav")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-ac", "1", "-ar", "16000", wav], check=True)
    m = WhisperModel(opts.get("model", "small.en"), device="cpu", compute_type="int8", cpu_threads=int(opts.get("threads", 12)))
    t0 = time.time()
    segs, _ = m.transcribe(wav, word_timestamps=True, condition_on_previous_text=False, beam_size=5)
    words = []
    for s in segs:
        words += [[round(w.start, 3), round(w.end, 3), w.word.strip()] for w in s.words]
        print(f"{s.end:8.1f}s  {time.time() - t0:6.0f}s", flush=True)
    json.dump(words, open(out, "w"))
    print("done", len(words), "words ->", out)


if __name__ == "__main__":
    main()
