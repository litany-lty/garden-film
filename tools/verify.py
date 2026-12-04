#!/usr/bin/env python3
"""Acceptance for the film: the frame sequence and the finished file.

    python3 tools/verify.py [frames_dir=out/frames] [film=out/garden_sample.mp4] [frames=900]

Checks that every frame exists and none is black or flat, and that the film has the right stream layout and loudness.
Exits non-zero if anything fails.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
frames_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "out/frames"
film = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "out/garden_sample.mp4"
total = int(sys.argv[3]) if len(sys.argv) > 3 else 900
fails = []


def check(name, ok, detail):
    print(("PASS " if ok else "FAIL ") + name + ": " + detail)
    if not ok:
        fails.append(name)


# ---- frames
missing = [i for i in range(total) if not (frames_dir / f"f{i:04d}.png").exists()]
check("frames present", not missing, f"{total - len(missing)}/{total}" + (f", missing {missing[:5]}" if missing else ""))
dark, flat, means = [], [], []
for i in range(0, total, 10):
    if i in missing:
        continue
    a = np.asarray(Image.open(frames_dir / f"f{i:04d}.png").convert("RGB").resize((192, 108)))
    m, s = float(a.mean()), float(a.std())
    means.append(m)
    if m < 8:
        dark.append(i)
    if s < 3:
        flat.append(i)
check("no black frames", not dark, f"mean brightness {min(means):.1f}–{max(means):.1f}" if means else "no frames")
check("no flat frames", not flat, "every 10th frame has detail" if not flat else f"flat at {flat[:5]}")

# ---- film
if not film.exists():
    check("film exists", False, str(film))
else:
    probe = json.loads(
        subprocess.run(
            ["ffprobe", "-v", "error", "-print_format", "json", "-show_streams", "-show_format", str(film)],
            capture_output=True,
            text=True,
            check=True,
        ).stdout
    )
    v = next(s for s in probe["streams"] if s["codec_type"] == "video")
    a = next((s for s in probe["streams"] if s["codec_type"] == "audio"), None)
    dur = float(probe["format"]["duration"])
    check("video", v["codec_name"] == "h264" and (v["width"], v["height"]) == (1920, 1080) and v["r_frame_rate"] == "30/1", f'{v["codec_name"]} {v["width"]}x{v["height"]} {v["r_frame_rate"]} fps, {v.get("nb_frames")} frames')
    check("duration", abs(dur - total / 30) < 0.05, f"{dur:.3f} s")
    check("audio", a is not None and a["codec_name"] == "aac" and a["sample_rate"] == "48000" and a["channels"] == 2, f'{a["codec_name"]} {a["sample_rate"]} Hz {a["channels"]} ch' if a else "no audio stream")
    log = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(film), "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    tail = log[log.rfind("Summary:") :]
    lufs = float(re.search(r"I:\s+(-?[\d.]+) LUFS", tail).group(1))
    peak = float(re.search(r"Peak:\s+(-?[\d.]+) dBFS", tail).group(1))
    check("loudness", -17.5 <= lufs <= -14.0, f"{lufs:.1f} LUFS")
    check("true peak", peak <= -0.9, f"{peak:.1f} dBFS")

print("ALL PASS" if not fails else f"{len(fails)} FAILED: {', '.join(fails)}")
sys.exit(1 if fails else 0)
