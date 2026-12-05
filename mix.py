#!/usr/bin/env python3
"""Mix voice + music bed + SFX with fixed levels.   python3 mix.py voice.mp3 music.wav sfx.wav [--out mix_raw.wav]

Levels (measured as gated RMS, i.e. only over the frames where each track is actually sounding):
  - voice : untouched (only the common final scale below, if the peak would clip)
  - music : exactly 50 % of the voice level (-6.02 dB)
  - sfx   : 50 % of the voice level, and its peaks are capped at 0.7x the voice peak
No ducking, no compression. The only processing on the whole mix is one linear gain
(only if the peak would exceed 0.97) -- finish.sh does the loudness normalisation after this.
"""
import subprocess, sys, wave
import numpy as np

SR = 48000
FRAME = int(0.05 * SR)      # 50 ms analysis frames
GATE_DB = -40               # a frame counts as "sounding" if it is within 40 dB of the loudest frame
RATIO = 0.5                 # music and sfx at 50 % of the voice level
SFX_PEAK_CAP = 0.7          # sfx peak <= 0.7 x voice peak


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True)
    if raw.returncode != 0:
        sys.exit(f"ffmpeg could not read {path}: {raw.stderr.decode(errors='replace')[:300]}")
    return np.frombuffer(raw.stdout, np.float32).copy()


def gated_rms(x):
    n = len(x) // FRAME
    if n == 0:
        return 0.0
    fr = x[: n * FRAME].reshape(n, FRAME).astype(np.float64)
    r = np.sqrt((fr ** 2).mean(axis=1))
    if r.max() <= 0:
        return 0.0
    keep = r >= r.max() * 10 ** (GATE_DB / 20)
    return float(np.sqrt((fr[keep] ** 2).mean()))


def db(x):
    return 20 * np.log10(max(x, 1e-12))


def main():
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    out = "mix_raw.wav"
    if "--out" in sys.argv:
        out = sys.argv[sys.argv.index("--out") + 1]
        a = [x for x in a if x != out]
    if len(a) != 3:
        sys.exit(__doc__)
    voice, music, sfx = (load(p) for p in a)
    n = len(voice)
    fit = lambda x: np.pad(x, (0, max(0, n - len(x))))[:n]
    music, sfx = fit(music), fit(sfx)

    rv, rm, rs = gated_rms(voice), gated_rms(music), gated_rms(sfx)
    pv = float(np.abs(voice).max())
    if rv == 0:
        sys.exit("the voice is silent")
    gm = RATIO * rv / rm if rm > 0 else 0.0
    gs = RATIO * rv / rs if rs > 0 else 0.0
    ps = float(np.abs(sfx).max()) * gs
    capped = False
    if ps > SFX_PEAK_CAP * pv:
        gs *= SFX_PEAK_CAP * pv / ps
        capped = True

    mix = voice + music * gm + sfx * gs
    peak = float(np.abs(mix).max())
    master = 0.97 / peak if peak > 0.97 else 1.0
    mix *= master

    pcm = (np.clip(mix, -1, 1) * 32767).astype(np.int16)
    with wave.open(out, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())

    print(f"voice : gated RMS {db(rv * master):7.2f} dBFS   peak {db(pv * master):7.2f} dBFS")
    print(f"music : gated RMS {db(gated_rms(music * gm) * master):7.2f} dBFS   = {db(gated_rms(music * gm) / rv):+.2f} dB vs voice (target -6.02)")
    print(f"sfx   : gated RMS {db(gated_rms(sfx * gs) * master):7.2f} dBFS   = {db(gated_rms(sfx * gs) / rv):+.2f} dB vs voice (target -6.02 or lower)"
          f"   peak {db(float(np.abs(sfx * gs).max()) / pv):+.2f} dB vs voice peak (cap {db(SFX_PEAK_CAP):.2f}){'  [peak-capped]' if capped else ''}")
    print(f"master gain {db(master):+.2f} dB (1 linear gain, only if the mix would clip)   ->  {out}  ({n / SR:.2f} s)")


if __name__ == "__main__":
    main()
