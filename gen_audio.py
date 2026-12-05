"""Synthesized Tudor-style music bed + SFX for the Groom of the Stool short."""
import numpy as np, subprocess, wave

SR = 48000
import json
CHJ = json.load(open('web/chapter.json'))
DUR = CHJ['total'] / 30
N = int(DUR * SR)
rng = np.random.default_rng(7)
def F(f):
    return f / 30
t_all = np.arange(N) / SR

def load_voice():
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", "voice.mp3", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True).stdout
    v = np.frombuffer(raw, np.float32).copy()
    out = np.zeros(N, np.float32); out[:min(N, len(v))] = v[:N]; return out

def env(n, a=0.005, r=0.2, sus=None):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / r)
    return e

def lp(x, k):  # one-pole low-pass, k in (0,1)
    y = np.empty_like(x); acc = 0.0
    for i in range(len(x)): acc += k * (x[i] - acc); y[i] = acc
    return y

def lp_fast(x, cutoff):
    # FFT brick-ish low-pass (fast, fine for beds)
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / (1 + (f / cutoff) ** 4); return np.fft.irfft(X, len(x)).astype(np.float32)

def hp_fast(x, cutoff):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 - 1 / (1 + (f / cutoff) ** 4); return np.fft.irfft(X, len(x)).astype(np.float32)

def place(buf, sig, t0, gain=1.0):
    i = int(t0 * SR); j = min(N, i + len(sig))
    if i < N and j > i: buf[i:j] += sig[: j - i] * gain

midi = lambda m: 440 * 2 ** ((m - 69) / 12)

# ---------------- sfx ----------------
sfx = np.zeros(N, np.float32)
def noise(d): return rng.standard_normal(int(d * SR)).astype(np.float32)
def thunk(f0=90, d=0.3):
    n = int(d * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f0 * t * (1 + 0.6 * np.exp(-t * 40))) * np.exp(-t * 14) + lp_fast(noise(d), 1200) * np.exp(-t * 30) * 0.5).astype(np.float32)
def rumble(d):
    n = int(d * SR); t = np.arange(n) / SR
    s = lp_fast(noise(d), 160) * 3 * np.minimum(1, t / 0.15) * np.exp(-t / (d * 0.45))
    return s.astype(np.float32)
def crash(d=1.2):
    n = int(d * SR); t = np.arange(n) / SR; s = np.zeros(n, np.float32)
    for k in range(14):
        tk = rng.uniform(0, d * 0.6); i = int(tk * SR); g = thunk(rng.uniform(60, 160), 0.35) * rng.uniform(0.3, 0.9)
        s[i:i + len(g)] += g[: n - i]
    s += lp_fast(noise(d), 2500) * np.exp(-t * 3) * 0.25
    return s
def cuckoo():
    out = []
    for f, d in [(740, 0.16), (587, 0.24)]:
        n = int(d * SR); t = np.arange(n) / SR
        out.append(np.sin(2 * np.pi * f * t) * np.minimum(1, t / 0.01) * np.exp(-t * 6)); out.append(np.zeros(int(0.06 * SR)))
    return np.concatenate(out).astype(np.float32)
def scrape(d=0.8):
    n = int(d * SR); t = np.arange(n) / SR
    s = noise(d) * (0.5 + 0.5 * np.sin(2 * np.pi * 13 * t)) * np.sin(np.pi * t / d)
    s = hp_fast(lp_fast(s, 5000), 1500)
    ring = np.sin(2 * np.pi * 1870 * t) * np.exp(-t * 3) * 0.2
    return (s * 0.6 + ring).astype(np.float32)
def ting():
    n = int(1.2 * SR); t = np.arange(n) / SR
    return (sum(np.sin(2 * np.pi * f * t) * np.exp(-t * k) for f, k in [(2093, 4), (3136, 6), (4186, 8)]) * 0.3).astype(np.float32)
def sting():
    n = int(2.0 * SR); t = np.arange(n) / SR
    low = np.sin(2 * np.pi * 41 * t) * np.exp(-t * 1.5) * 1.2
    hit = lp_fast(noise(2.0), 900) * np.exp(-t * 6) * 0.8
    stab = brass([midi(45), midi(48), midi(51)], 1.4); s = low + hit; s[: len(stab)] += stab * 2.2 * np.exp(-np.arange(len(stab)) / SR * 2)
    return s.astype(np.float32)
def creak(d=0.6, f0=140):
    n = int(d * SR); t = np.arange(n) / SR
    rate = f0 * (1 + 0.35 * np.sin(2 * np.pi * 1.3 * t / d))
    ph = np.cumsum(rate) / SR; pulses = (np.mod(ph, 1) < 0.08).astype(np.float32)
    s = lp_fast(pulses * (0.6 + 0.4 * rng.random(n).astype(np.float32)), 2200) * np.sin(np.pi * t / d)
    return hp_fast(s, 200) * 2.5
def snap():
    d = 0.5; n = int(d * SR); t = np.arange(n) / SR
    return (hp_fast(noise(d), 800) * np.exp(-t * 18) * 1.4 + np.pad(thunk(120, 0.4), (0, n - int(0.4 * SR))) * 0.6).astype(np.float32)
def splash(d=1.0):
    n = int(d * SR); t = np.arange(n) / SR
    s = lp_fast(noise(d), 4000) * (np.exp(-t * 4) * np.minimum(1, t / 0.01)) + lp_fast(noise(d), 400) * np.exp(-t * 7) * 1.5
    return s.astype(np.float32)
def whoosh(d=0.5):
    n = int(d * SR); t = np.arange(n) / SR
    return (lp_fast(noise(d), 1500) * np.sin(np.pi * t / d) ** 2 * 0.6).astype(np.float32)
def snore(d=1.1):
    n = int(d * SR); t = np.arange(n) / SR
    buzz = (np.mod(np.cumsum(60 + 25 * np.sin(np.pi * t / d)) / SR, 1) < 0.3).astype(np.float32)
    return (lp_fast(buzz * 0.5 + noise(d) * 0.15, 700) * np.sin(np.pi * t / d) ** 2).astype(np.float32)
def leaves(d):
    n = int(d * SR); t = np.arange(n) / SR
    return (hp_fast(lp_fast(noise(d), 6000), 2500) * (0.3 + 0.3 * np.sin(2 * np.pi * 0.7 * t) ** 2) * np.minimum(1, t / 0.4) * np.minimum(1, (d - t) / 0.4)).astype(np.float32)
def water(d):
    n = int(d * SR); t = np.arange(n) / SR
    return (lp_fast(noise(d), 900) * 0.5 + hp_fast(lp_fast(noise(d), 3000), 1200) * 0.15 * (0.6 + 0.4 * np.sin(2 * np.pi * 0.4 * t))).astype(np.float32)

def bell(f0=196, d=3.0):
    n = int(d * SR); t = np.arange(n) / SR
    return (sum(np.sin(2 * np.pi * f0 * r * t) * np.exp(-t * k) * g for r, k, g in [(1, 0.9, 1), (2.76, 1.3, 0.6), (5.4, 2.0, 0.35), (8.9, 3.0, 0.2)]) * 0.5).astype(np.float32)
def rain(d):
    n = int(d * SR); t = np.arange(n) / SR
    return (hp_fast(lp_fast(noise(d), 7000), 1500) * 0.5 * np.minimum(1, t / 0.8) * np.minimum(1, (d - t) / 0.8)).astype(np.float32)
def thunder(d=2.4):
    n = int(d * SR); t = np.arange(n) / SR
    return (lp_fast(noise(d), 220) * 4 * np.minimum(1, t / 0.05) * np.exp(-t / (d * 0.35)) + hp_fast(noise(d), 1500) * np.exp(-t * 14) * 0.5).astype(np.float32)
def coins(d=0.9):
    out = np.zeros(int(d * SR), np.float32)
    for k, tk in enumerate([0, 0.12, 0.2, 0.33, 0.41, 0.6]):
        g = ting()[: int(0.5 * SR)] * (0.5 + 0.3 * (k % 3)); i = int(tk * SR); out[i:i + len(g)] += g[: len(out) - i]
    return out
def knock():
    return np.concatenate([thunk(160, 0.12), np.zeros(int(0.12 * SR), np.float32), thunk(150, 0.12)]).astype(np.float32)
def heartbeat(d=3.0):
    out = np.zeros(int(d * SR), np.float32); t = 0.0
    while t < d - 0.4:
        for dt, g in [(0, 1.0), (0.22, 0.7)]:
            h = thunk(55, 0.25) * g; i = int((t + dt) * SR); out[i:i + len(h)] += h[: len(out) - i]
        t += 0.85
    return out

# ---------------- music ----------------
music = np.zeros(N, np.float32)
BPM = 76; beat = 60 / BPM
prog = [(50, [50, 53, 57]), (48, [48, 52, 55]), (46, [46, 50, 53]), (45, [45, 49, 52])]
def pluck(f, dur=0.6, bright=0.5):
    n = int(dur * SR); t = np.arange(n) / SR
    s = sum((bright ** k) * np.sin(2 * np.pi * f * (k + 1) * t) / (k + 1) for k in range(6))
    return (s * env(n, 0.003, dur * 0.4)).astype(np.float32)
def pad(fs, dur):
    n = int(dur * SR); t = np.arange(n) / SR; s = np.zeros(n)
    for f in fs:
        for dt in (0.997, 1.0, 1.003):
            s += np.sin(2 * np.pi * f * dt * t) + 0.4 * np.sin(2 * np.pi * f * 2 * dt * t)
    a = np.minimum(1, t / 0.9) * np.minimum(1, (dur - t) / 0.9).clip(0)
    return lp_fast((s * a).astype(np.float32), 1100) / (3 * len(fs))
bar = 0; tt = 0.0
while tt < DUR:
    root, ch = prog[bar % 4]
    place(music, pad([midi(m + 12) for m in ch], beat * 4 * 1.02), tt, 0.5)
    for b in range(8):
        tb = tt + b * beat / 2
        if tb >= DUR: break
        place(music, pluck(midi(ch[(b + bar) % 3] + 24), 0.5, 0.45), tb, 0.30)
    place(music, pluck(midi(root), 0.9, 0.35), tt, 0.5); place(music, pluck(midi(root), 0.9, 0.35), tt + 2 * beat, 0.35)
    bar += 1; tt += beat * 4
td = np.arange(N) / SR
drone = (np.sin(2 * np.pi * 36.7 * td) + 0.5 * np.sin(2 * np.pi * 55 * td))
place(music, (lp_fast(drone.astype(np.float32), 400) * 0.5).astype(np.float32), 0, 0.5)
i0 = int((DUR - 1.2) * SR); music[i0:] *= np.linspace(1, 0, N - i0)

# ---------------- sfx ----------------
sfx = np.zeros(N, np.float32)
TAGS = {"thunder": lambda: thunder(2.4), "coins": lambda: coins(0.9), "bell": lambda: bell(196, 3.0), "knock": knock, "creak": lambda: creak(0.9, 100), "thunk": lambda: thunk(70, 0.35),
        "ting": ting, "heartbeat": lambda: heartbeat(2.4), "sting": sting, "snap": snap, "splash": lambda: splash(1.0), "whoosh": lambda: whoosh(0.5)}
for i, b in enumerate(CHJ['beats']):
    place(sfx, whoosh(0.45), max(0, b['a'] / 30 - 0.1), 0.3)
    for tag in b.get('sfx', []):
        place(sfx, TAGS[tag](), b['a'] / 30 + 0.2, 0.8)
# Only write the stems. Levels are set by mix.py (music and SFX at 50 % of the voice, no ducking):
#   python3 mix.py voice.mp3 music.wav sfx.wav   ->   mix_raw.wav
def write_stem(name, x):
    x = x / max(float(np.abs(x).max()), 1e-9) * 0.9   # normalised only to avoid clipping; mix.py sets the real level
    with wave.open(name, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype(np.int16).tobytes())
write_stem("music.wav", music); write_stem("sfx.wav", sfx)
print("ok stems", N / SR)
