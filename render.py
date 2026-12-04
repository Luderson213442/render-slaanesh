"""Captura quadros do player e codifica um trecho. uso: python render.py --ini 0 --fim 900 --out chunk_00.mp4"""
import argparse, base64, os, subprocess, time
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument("--ini", type=int, required=True); ap.add_argument("--fim", type=int, required=True); ap.add_argument("--out", required=True); a = ap.parse_args(); FPS = 30
A = os.path.dirname(os.path.abspath(__file__)).replace("\\", "/").lstrip("/")
ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", "30", "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
                       "-pix_fmt", "yuv420p", "-r", "30", "-g", "120", a.out], stdin=subprocess.PIPE)
PASSO = """async t => { await pronto(t); render(t); const p = document.getElementById('pers'); if (p.style.opacity !== '0' && p.src && !p.complete) await p.decode().catch(() => 0); render(t); }"""
PASSO1 = """async t => { await pronto(t); const p = document.getElementById('pers'), s = p.src; render(t); if (p.src !== s) { await p.decode().catch(() => 0); } }"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]); pg = b.new_page(viewport={"width": 1920, "height": 1080})
    er = []; pg.on("pageerror", lambda e: er.append(str(e)))
    pg.goto("file:///" + A + "/video.html?render"); pg.wait_for_function("window.render && window.TK"); pg.evaluate("document.fonts.ready.then(() => 1)")
    c = pg.context.new_cdp_session(pg); t0 = time.time(); pg.evaluate(PASSO, a.ini / FPS)
    for f in range(a.ini, a.fim):
        pg.evaluate(PASSO1, f / FPS)
        d = c.send("Page.captureScreenshot", {"format": "jpeg", "quality": 93, "clip": {"x": 0, "y": 0, "width": 1920, "height": 1080, "scale": 1}}); ff.stdin.write(base64.b64decode(d["data"]))
        if (f - a.ini) % 150 == 0: print(f"quadro {f - a.ini}/{a.fim - a.ini} {(f - a.ini + 1) / (time.time() - t0):.2f} qps", flush=True)
    b.close()
ff.stdin.close(); ff.wait(); print("ok", a.out, int(time.time() - t0), "s | erros:", er[:3])
