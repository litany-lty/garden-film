#!/usr/bin/env python3
"""Subtitles and the final mux.

Reads subs.json, draws one transparent PNG per line (Chinese above, English below, white with a thin dark
stroke, centred at the bottom), then muxes the silent film, the music and the subtitles into one MP4.

    python3 tools/mux.py [silent.mp4] [out.mp4] [music.mp3] [music_start_seconds]
"""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
silent = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "out/garden_silent.mp4"
out = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "out/garden_sample.mp4"
music = Path(sys.argv[3]) if len(sys.argv) > 3 else ROOT / "assets/music/Ripples.mp3"
music_start = float(sys.argv[4]) if len(sys.argv) > 4 else 3.0
DURATION = 30.0
FADE = 0.4

cfg = json.loads((ROOT / "subs.json").read_text(encoding="utf-8"))
W, H = cfg["width"], cfg["height"]
subs_dir = ROOT / "out/subs"
subs_dir.mkdir(parents=True, exist_ok=True)


def spaced(draw, xy, text, font, fill, stroke, stroke_fill, spacing):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill, stroke_width=stroke, stroke_fill=stroke_fill)
        x += draw.textlength(ch, font=font) + spacing


def spaced_width(draw, text, font, spacing):
    return sum(draw.textlength(ch, font=font) + spacing for ch in text) - spacing


def render(line, path):
    fz = ImageFont.truetype(cfg["zhFont"], 50, index=0)
    fe = ImageFont.truetype(cfg["enFont"], 31)
    rows = [(line["zh"], fz, H - 172, 5.0), (line["en"], fe, H - 104, 0.0)]
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(shadow)
    for text, font, y, sp in rows:
        w = spaced_width(d, text, font, sp)
        spaced(d, ((W - w) / 2, y), text, font, (0, 0, 0, 255), 4, (0, 0, 0, 255), sp)
    shadow = shadow.filter(ImageFilter.GaussianBlur(3.5))
    img = Image.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, 0)), shadow)
    d = ImageDraw.Draw(img)
    for text, font, y, sp in rows:
        w = spaced_width(d, text, font, sp)
        spaced(d, ((W - w) / 2, y), text, font, (250, 246, 236, 255), 2, (18, 18, 18, 255), sp)
    img.save(path)


paths = []
for i, line in enumerate(cfg["lines"]):
    p = subs_dir / f"line_{i}.png"
    render(line, p)
    paths.append(p)

if len(sys.argv) > 1 and sys.argv[1] == "--subs-only":
    print("subtitles only:", *[str(p) for p in paths])
    sys.exit(0)

cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(silent), "-ss", str(music_start), "-t", str(DURATION), "-i", str(music)]
for p in paths:
    cmd += ["-loop", "1", "-framerate", "30", "-t", str(DURATION), "-i", str(p)]

# the garden's own sound (water, birds, wind), synthesised by tools/ambience.py, sits well under the music
ambience = ROOT / "out/ambience.wav"
subprocess.run([sys.executable, str(ROOT / "tools/ambience.py")], check=True)  # always fresh: it follows the film's seasons
AMBIENCE_DB = -17
cmd += ["-i", str(ambience)]
amb = len(paths) + 2

parts = []
for i, line in enumerate(cfg["lines"]):
    parts.append(
        f"[{i + 2}:v]format=rgba,fade=t=in:st={line['start']}:d={FADE}:alpha=1,"
        f"fade=t=out:st={line['end'] - FADE}:d={FADE}:alpha=1[s{i}]"
    )
prev = "0:v"
for i in range(len(paths)):
    parts.append(f"[{prev}][s{i}]overlay=0:0[v{i}]")
    prev = f"v{i}"
parts.append(f"[{prev}]format=yuv420p,fade=t=in:st=0:d=0.6,fade=t=out:st={DURATION - 0.8}:d=0.8[v]")
parts.append(
    f"[1:a]asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.0,afade=t=out:st={DURATION - 2.4}:d=2.4,"
    f"loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[m]"
)
parts.append(
    f"[{amb}:a]aresample=48000,volume={AMBIENCE_DB}dB,afade=t=in:st=0:d=2.5,afade=t=out:st={DURATION - 3.0}:d=3.0[amb]"
)
parts.append("[m][amb]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.84:level=disabled[a]")
cmd += [
    "-filter_complex", ";".join(parts),
    "-map", "[v]", "-map", "[a]",
    "-c:v", "libx264", "-profile:v", "high", "-crf", "16", "-preset", "slow", "-pix_fmt", "yuv420p", "-r", "30",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
    "-t", str(DURATION), "-movflags", "+faststart",
    "-metadata", "title=园林水榭 · 样片",
    "-metadata", "comment=Music: \"Ripples\" by Kevin MacLeod (incompetech.com), licensed under CC BY 4.0. "
    "Picture rendered offline with three.js r187 (WebGL2).",
    str(out),
]
subprocess.run(cmd, check=True)
print(out)
