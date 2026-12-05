import sys, json, subprocess, wave, os
from videos import V

LANG = sys.argv[2] if len(sys.argv) > 2 else "en"
n = sys.argv[1]; c = V[n]
root = "C:/Users/srhee/Desktop/Proyectos 2.0/VIDEOS IA/"
py = root + ".venv-tts/Scripts/python.exe"; model = root + ("07_AUDIO/voces/modelos/es_ES-davefx-medium.onnx" if LANG == "es" else "07_AUDIO/voces/modelos/en_US-ryan-high.onnx")
os.makedirs(f"work/c{n}{LANG}", exist_ok=True)

KOK = {}
if LANG == "es":
    import json as _j
    _items = [{"out": os.path.abspath(f"work/c{n}{LANG}/k{i}.wav"), "text": c["beats"][i][1]} for i in range(len(c["beats"]))]
    _jf = os.path.abspath(f"work/c{n}{LANG}/kjobs.json")
    _j.dump({"voice": "em_alex", "speed": 1.0, "lang": "es", "items": _items}, open(_jf, "w", encoding="utf8"), ensure_ascii=False)
    _r = subprocess.run(["C:/Users/srhee/Desktop/Proyectos 2.0/VIDEOS IA/.venv-tts/Scripts/python.exe", "C:/Users/srhee/Desktop/Proyectos 2.0/VIDEOS IA/07_AUDIO/voces/kokoro/kokoro_batch.py", _jf], cwd="C:/Users/srhee/Desktop/Proyectos 2.0/VIDEOS IA/07_AUDIO/voces/kokoro/", env={**os.environ, "PYTHONUTF8": "1"}, capture_output=True)
    if _r.returncode: sys.exit(_r.stderr.decode()[-400:])
GAP = 0.5; SR = 22050
import numpy as np
chunks, starts, t = [], [], 0.45
chunks.append(np.zeros(int(0.45 * SR), np.int16))
for i, (txt_en, txt_es, *_r) in enumerate(c["beats"]):
    txt = txt_es if LANG == "es" else txt_en
    wp = f"work/c{n}{LANG}/b{i}.wav"
    if LANG == "es": wp = os.path.abspath(f"work/c{n}{LANG}/k{i}.wav"); p = type("R", (), {"returncode": 0})()
    else: p = subprocess.run([py, "-m", "piper", "-m", model, "-f", wp, "--sentence-silence", "0.3", "--length-scale", "1.2"], input=(txt + "\n").encode("utf8"), env={**os.environ, "PYTHONUTF8": "1"}, capture_output=True)
    if p.returncode: sys.exit(p.stderr.decode()[-300:])
    w = wave.open(wp); a = np.frombuffer(w.readframes(w.getnframes()), np.int16); SRW = w.getframerate()
    a = a if SRW == SR else np.interp(np.arange(int(len(a) * SR / SRW)), np.arange(len(a)) * SR / SRW, a).astype(np.int16); starts.append(t); chunks.append(a); t += len(a) / SR
    chunks.append(np.zeros(int(GAP * SR), np.int16)); t += GAP
end = t - GAP + 0.9
voice = np.concatenate(chunks + [np.zeros(int(0.9 * SR), np.int16)])
with wave.open("voice22.wav", "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(voice.tobytes())
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "voice22.wav", "-ar", "48000", "-ac", "1", "voice.mp3"], check=True)
total = int(round(len(voice) / SR * 30))
fr = [0] + [max(1, int(round((s - 0.12) * 30))) for s in starts[1:]]
beats = []
for i, (te, ts, st, cam, cast, extra) in enumerate(c['beats']):
    txt = ts if LANG == 'es' else te
    b = (fr[i + 1] - 1) if i + 1 < len(fr) else total - 1
    beats.append(dict(text=txt, set=st, cam=cam, cast=cast, a=fr[i], b=b, **extra))
json.dump(dict(title=(c["title_es"] if LANG == "es" else c["title_en"]), total=total, beats=beats), open("web/chapter.json", "w"), indent=1)
print(n, c['title_en'], total, "frames", round(total / 30, 1), "s")
