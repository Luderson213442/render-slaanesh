"""Copia o player e as imagens USADAS para cá, monta o áudio (voz + SFX do CTA) e grava quadros.txt. uso: python -X utf8 montar_render.py"""
import json, os, re, shutil, subprocess, wave
import numpy as np
A = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(A, "..", "v3"); SR = 24000
for f in ("video.html", "player.js", "dados.js"): shutil.copy(os.path.join(P, f), A)
shutil.copytree(os.path.join(P, "assets"), os.path.join(A, "assets"), dirs_exist_ok=True)
D = json.loads(open(os.path.join(P, "dados.js"), encoding="utf8").read()[len("window.DADOS="):-1]); T = D["takes"]; falta = []; print("takes com arte provisória:", sum(1 for k in T if k.get("sub")))
for pasta, ext, nomes in (("img", ".js", {k["im"] for k in T}), ("rec", ".png", {k["p"] for k in T if k.get("p")})):
    os.makedirs(os.path.join(A, pasta), exist_ok=True)
    for n in nomes:
        o, d = os.path.join(P, pasta, n + ext), os.path.join(A, pasta, n + ext)
        if not os.path.exists(o): falta.append(n)
        elif not os.path.exists(d) or os.path.getmtime(d) < os.path.getmtime(o): shutil.copy(o, d)
assert not falta, f"faltam {len(falta)}: {falta[:20]}"
def le(f):
    with wave.open(os.path.join(P, f), "rb") as w: a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768; sr, ch = w.getframerate(), w.getnchannels()
    if ch > 1: a = a.reshape(-1, ch).mean(1)
    return a if sr == SR else np.interp(np.arange(0, len(a), sr / SR), np.arange(len(a)), a)
buf = np.zeros(int(D["dur"] * SR) + SR, np.float32); v = le("voz.wav"); buf[:min(len(v), len(buf))] = v[:len(buf)]
a, b = D["cta"]; fe = max(110, (b - a) * 30)
for f, n, vol in ((0, "pop", .7), (60, "click", .9), (80, "pop", .7), (fe - 14, "whoosh_out", .55)):     # igual ao window.SFX do player
    s = le(f"assets/cta/{n}.wav"); i = int((a + f / 30) * SR); buf[i:i + len(s)] += s * vol * .5
wav = os.path.join(A, "audio.wav")
with wave.open(wav, "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(buf, -1, 1) * 32767).astype(np.int16).tobytes())
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-af", "loudnorm=I=-16:TP=-1.5", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", os.path.join(A, "audio.m4a")], check=True)
os.remove(wav); q = int(D["dur"] * 30); open(os.path.join(A, "quadros.txt"), "w").write(str(q))
y = os.path.join(A, ".github", "workflows", "render.yml"); s = open(y, encoding="utf8").read(); open(y, "w", encoding="utf8").write(re.sub(r'default: "\d+"', f'default: "{q}"', s))
print("quadros", q, "duração", round(D["dur"], 1))
