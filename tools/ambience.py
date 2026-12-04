#!/usr/bin/env python3
"""The garden's ambience, synthesised with numpy alone: water lapping, birds, wind in the leaves.

    python3 tools/ambience.py [out.wav] [seconds=30]

The film runs spring, summer, autumn, winter (one shot each, cuts at 8, 15 and 23 s), so the sound changes with them:
birds are busiest in spring and silent in winter, the wind rises in autumn and winter, the water goes quiet under the ice.
The level under the music is set in tools/mux.py. Everything here is deterministic (fixed seed).
"""
import sys
import wave
from pathlib import Path

import numpy as np

SR = 48000
ROOT = Path(__file__).resolve().parent.parent
out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "out/ambience.wav"
DUR = float(sys.argv[2]) if len(sys.argv) > 2 else 30.0
N = int(SR * DUR)
CUTS = [8.0, 20.0, 23.0]  # where the season changes, for a film of this length: the pond turns to autumn around 20 s
XF = 0.7  # the dissolve
rng = np.random.default_rng(20261204)


def band(x, lo, hi):
    """Noise shaped by a smooth band-pass, done in the frequency domain."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    f[0] = 1e-3
    return np.fft.irfft(X / (1 + (lo / f) ** 4) / (1 + (f / hi) ** 4), len(x))


def slow(lo, hi):
    """A slow random envelope in 0..1: noise between lo and hi Hz."""
    e = band(rng.standard_normal(N), lo, hi)
    return (e - e.min()) / (e.max() - e.min())


def pan(x, p):
    """Constant-power pan, p in -1..1."""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


def place(buf, x, at):
    i = int(at * SR)
    n = min(len(x), N - i)
    if n > 0:
        buf[i : i + n] += x[:n]


def chirp(f0, f1, dur, amp):
    n = int(dur * SR)
    tt = np.arange(n) / SR
    f = f0 + (f1 - f0) * (tt / dur) ** 0.7
    return amp * np.sin(np.pi * tt / dur) ** 1.5 * np.sin(2 * np.pi * np.cumsum(f) / SR)


def envelope(vals):
    """One gain per season, cross-faded where the season changes."""
    e = np.full(N, vals[0], dtype=float)
    for i, c in enumerate(CUTS):
        a, b = int((c - XF / 2) * SR), int((c + XF / 2) * SR)
        t = np.linspace(0, 1, b - a)
        e[a:b] = vals[i] * (1 - t) + vals[i + 1] * t
        e[b:] = vals[i + 1]
    return e[:, None]


def rms(x):
    return float(np.sqrt((x**2).mean()))


layers = {}

# water: a soft wash with slow swells, a quick unevenness that makes it water and not hiss, the odd bubble
water = np.zeros((N, 2))
for ch in range(2):
    wash = band(rng.standard_normal(N), 250, 1600) * (0.35 + 0.65 * slow(0.08, 0.5))
    burble = 0.55 + 0.45 * slow(1.0, 6.0)
    sparkle = band(rng.standard_normal(N), 1800, 5200) * slow(0.15, 0.8) ** 2
    water[:, ch] += 0.5 * wash / wash.std() * burble + 0.12 * sparkle / sparkle.std()
for _ in range(46):
    f0 = rng.uniform(450, 1100)
    place(water, pan(chirp(f0, f0 * rng.uniform(1.15, 1.5), rng.uniform(0.04, 0.09), rng.uniform(0.05, 0.14)), rng.uniform(-0.8, 0.8)), rng.uniform(0, DUR - 0.2))
layers["water"] = water * envelope([1.0, 1.0, 0.8, 0.35])

# wind: a low murmur that gusts, and leaves that answer it
wind = np.zeros((N, 2))
gust = slow(0.03, 0.25)
for ch in range(2):
    murmur = band(rng.standard_normal(N), 60, 420)
    rustle = band(rng.standard_normal(N), 2600, 7500)
    wind[:, ch] += 0.32 * murmur / murmur.std() * (0.3 + 0.7 * gust) * envelope([0.5, 0.4, 1.0, 1.3])[:, 0]
    wind[:, ch] += 0.1 * rustle / rustle.std() * gust**2 * envelope([0.5, 0.6, 1.2, 0.15])[:, 0]
layers["wind"] = wind

# birds: three kinds, each call placed somewhere in the garden; a short tail of echo puts them at a distance
birds = np.zeros((N, 2))


def call(kind, at, p, g):
    if kind == 0:  # a sparrow's burst of chirps
        f = rng.uniform(3200, 4600)
        for k in range(rng.integers(2, 6)):
            place(birds, pan(chirp(f * rng.uniform(0.95, 1.05), f * rng.uniform(0.82, 0.92), rng.uniform(0.05, 0.08), g), p), at + k * rng.uniform(0.1, 0.14))
    elif kind == 1:  # a two-note whistle
        place(birds, pan(chirp(2650, 2600, 0.18, g), p), at)
        place(birds, pan(chirp(2150, 2080, 0.24, g), p), at + 0.27)
    else:  # a trill
        f = rng.uniform(4800, 5600)
        for k in range(rng.integers(8, 13)):
            place(birds, pan(chirp(f, f * 0.97, 0.035, g * 0.8), p), at + k * 0.052)


bounds = [0.0, *CUTS, DUR]
for s in range(4):  # spring, summer, autumn, winter: chirps, whistles, trills
    for kind, count in enumerate((12, 5, 4) if s == 0 else (6, 3, 2) if s == 1 else (3, 2, 1) if s == 2 else (0, 0, 0)):
        at = rng.uniform(bounds[s] + 0.4, bounds[s] + 3.0)
        for _ in range(count):
            if at > bounds[s + 1] - 1.2:
                break
            call(kind, at, rng.uniform(-0.9, 0.9), rng.uniform(0.25, 0.8))
            at += rng.uniform(1.4, 3.8)
ir = rng.standard_normal(int(0.45 * SR)) * np.exp(-np.arange(int(0.45 * SR)) / (0.11 * SR))
ir /= np.sqrt((ir**2).sum())
echo = np.stack([np.convolve(birds[:, ch], np.roll(ir, ch * 37))[:N] for ch in range(2)], axis=1)
layers["birds"] = birds + 0.35 * echo

mix = sum(layers.values())
mix /= np.abs(mix).max() / 0.5  # peak at -6 dBFS; the mux sets the level under the music
out.parent.mkdir(parents=True, exist_ok=True)
with wave.open(str(out), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((np.clip(mix, -1, 1) * 32767).astype("<i2").tobytes())
print(out, f"{DUR:.1f}s", "layer rms:", {k: round(rms(v) / np.abs(mix).max() * 0.5, 3) for k, v in layers.items()})
