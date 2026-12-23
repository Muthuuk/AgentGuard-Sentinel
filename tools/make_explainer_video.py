"""Makes the animated video "What is AI for cybersecurity?" from explainer_scenes.html and the script below.

Run:    python tools/make_explainer_video.py VOICE.onnx [--stills]
Needs:  ffmpeg, pip install playwright piper-tts, and a Piper voice (the video uses en-gb-alan-low).
Output: media/ai-for-cybersecurity.mp4 and its cover picture. --stills takes one picture per scene, for checking.

Facts checked on 23 December 2026. Check them again before making a new version:
  DWP attack    https://www.gov.uk/government/news/temporary-disruption-to-some-dwp-online-services
  AI attacks    NCSC, "Familiar weaknesses, exploited faster: defending against agentic cyber attacks", 24 November 2026
  65 days       IBM Cost of a Data Breach Report 2026 (a link found in a survey, not proof of cause)
"""
import pathlib, subprocess, sys, wave
from concurrent.futures import ProcessPoolExecutor
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
WORK = pathlib.Path("/tmp/ai-explainer"); WORK.mkdir(exist_ok=True)
VOICE, STILLS, FPS = sys.argv[1], "--stills" in sys.argv, 30

SCENES = [
    ("title", ["What is AI for cybersecurity? Here is the answer in about three minutes."]),
    ("what", ["Cybersecurity means protecting computers, networks and information from attack.",
              "AI for cybersecurity means using artificial intelligence to spot attacks, stop them, and help people to recover."]),
    ("attackers", ["The trouble is that attackers have AI too.",
                   "It helps them to write convincing scam messages, copy people's voices, and search for weak spots."]),
    ("doors", ["Britain's National Cyber Security Centre reports a marked rise in AI-assisted attacks since September 2026.",
               "An AI attacker can go from finding a system to breaking in within minutes.",
               "It tries one door after another, and learns each time it fails."]),
    ("dwp", ["On the 26th of November 2026, the Department for Work and Pensions was attacked.",
             "The official finding is that the attack was deliberate, and enabled by AI tools.",
             "Some services were taken offline to be safe, but benefit and pension payments continued.",
             "There is no evidence that customer data was accessed, although some internal login details were.",
             "By the 18th of December, most of its online services were back.",
             "Exactly how AI was used has not been published."]),
    ("thorn", ["So what can we do? An old Indian saying offers an answer: use a thorn to remove a thorn.",
               "If AI is the thorn that hurts us, AI can also be the thorn that takes it out."]),
    ("how", ["First, AI can watch all the time, and notice what is unusual, such as a login at three in the morning.",
             "It can check messages for the signs of a scam.",
             "It can find weak spots before an attacker does.",
             "And it can quickly cut off an infected computer, before the problem spreads."]),
    ("side", ["Put them side by side. For many AI attacks, there is an AI defence.",
              "In a 2026 study by IBM, organisations using AI widely in security closed breaches 65 days sooner than those using none."]),
    ("people", ["But a thorn can prick you too. AI defenders can be wrong, and they can be tricked.",
                "So people must stay in charge, check the important decisions, and keep a record."]),
    ("basics", ["And remember, AI attacks mostly use old weaknesses. So the basics still matter most.",
                "Install updates, use strong passwords with two‑step login, remove old systems, and keep backups."]),
    ("end", ["AI can attack, and AI can defend. People decide how it is used.",
             "To learn more, read the Guide to AI for Cybersecurity, by Professor Muthu Ramachandran."]),
]
SAY = [("‑", "-"), ("AI", "A.I."), ("IBM", "I.B.M."), ("login", "log-in")]


def run(*cmd):
    subprocess.run(cmd, check=True)


def speak(i, j, text):
    f = WORK / f"{i:02d}_{j}.wav"
    for a, b in SAY:
        text = text.replace(a, b)
    subprocess.run([sys.executable, "-W", "ignore", "-m", "piper", "-m", VOICE, "-f", str(f), "--length-scale", "1.05"], input=text.encode(), check=True, capture_output=True)
    with wave.open(str(f)) as w:
        return w.getnframes() / w.getframerate()


def film(job):
    """Films one scene. A frame identical to the last one is sent again, not drawn again."""
    i, name, lines, starts = job
    frames, tmp, out = round(starts[-1] * FPS), WORK / f"{i:02d}.tmp.mp4", WORK / f"{i:02d}.mp4"
    fade = f"fade=t=in:d=0.35,fade=t=out:st={frames / FPS - 0.3:.3f}:d=0.3"
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", str(FPS), "-i", "-", "-vf", f"{fade},scale=in_range=pc:out_range=tv,format=yuv420p", "-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-pix_fmt", "yuv420p", str(tmp)], stdin=subprocess.PIPE)
    with sync_playwright() as pw:
        b = pw.chromium.launch(); page = b.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1.5)
        page.goto((HERE / "explainer_scenes.html").as_uri())
        last, shot, drawn = None, None, 0
        for n in range(frames):
            sig = page.evaluate("([a,b,c,d]) => draw(a,b,c,d)", [name, n / FPS, starts, lines])
            if sig != last:
                shot, last, drawn = page.screenshot(type="jpeg", quality=92), sig, drawn + 1
            enc.stdin.write(shot)
        b.close()
    enc.stdin.close()
    assert enc.wait() == 0
    tmp.rename(out)
    return f"{name}: {frames} frames, {drawn} drawn"


def main():
    if STILLS:
        with sync_playwright() as pw:
            b = pw.chromium.launch(); page = b.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
            page.goto((HERE / "explainer_scenes.html").as_uri())
            for i, (name, lines) in enumerate(SCENES):
                L = [k * 5 for k in range(len(lines) + 1)]
                for tag, t in (("a", L[-1] * 0.5 + 0.9), ("b", L[-1] - 0.05)):
                    page.evaluate("([a,b,c,d]) => draw(a,b,c,d)", [name, t, L, lines]); page.screenshot(path=WORK / f"s{i:02d}{tag}.png")
            b.close()
        return
    jobs, sounds = [], []
    for i, (name, lines) in enumerate(SCENES):
        starts, t = [], 0.0
        for j, line in enumerate(lines):
            starts.append(round(t * FPS) / FPS)
            d = speak(i, j, line) + (0.9 if j == len(lines) - 1 else 0.45) + (0.8 if name in ("title", "end") and j == len(lines) - 1 else 0) + (1.2 if name == "thorn" and j == 1 else 0)
            t = round((t + d) * FPS) / FPS
            run("ffmpeg", "-v", "error", "-y", "-i", str(WORK / f"{i:02d}_{j}.wav"), "-af", f"aresample=44100,adelay=250,apad,atrim=0:{t - starts[-1]:.5f}", "-ac", "1", str(WORK / f"{i:02d}_{j}.a.wav"))
            sounds.append(WORK / f"{i:02d}_{j}.a.wav")
        jobs.append((i, name, lines, starts + [t]))
    with ProcessPoolExecutor(2) as pool:
        for line in pool.map(film, sorted(jobs, key=lambda j: -j[3][-1])):
            print(line, flush=True)
    (WORK / "v.txt").write_text("".join(f"file '{WORK / f'{i:02d}.mp4'}'\n" for i in range(len(SCENES)))); (WORK / "a.txt").write_text("".join(f"file '{p}'\n" for p in sounds))
    media, tmp = HERE.parent / "media", WORK / "all.tmp.mp4"
    run("ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(WORK / "v.txt"), "-f", "concat", "-safe", "0", "-i", str(WORK / "a.txt"), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", "loudnorm=I=-17:TP=-1.5:LRA=11", "-ar", "44100", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", str(tmp))
    (media / "ai-for-cybersecurity.mp4").write_bytes(tmp.read_bytes())
    run("ffmpeg", "-v", "error", "-y", "-ss", "1.5", "-i", str(tmp), "-frames:v", "1", "-vf", "scale=1280:720", "-q:v", "4", str(media / "ai-for-cybersecurity-poster.jpg"))


if __name__ == "__main__":
    main()
