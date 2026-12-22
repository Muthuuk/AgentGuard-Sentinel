"""Opens the app in a real browser and uses every screen. Run: python tests/test_browser.py
Needs: pip install playwright && playwright install chromium"""
import functools, http.server, os, pathlib, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = os.environ.get("SHOTS")  # optional folder for screenshots


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_port}/"
SECRET = "Zebra<img src=x onerror=window.hacked=1>"

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for label, size in {"desktop": (1280, 900), "phone": (390, 844)}.items():
        page = browser.new_page(viewport={"width": size[0], "height": size[1]}, accept_downloads=True)
        errors, requests = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "ERR_" not in m.text else None)
        page.on("request", lambda r: requests.append(r.url + (r.post_data or "")))
        page.route("https://**", lambda r: r.abort())  # nothing outside is needed for the app to work
        page.goto(URL)
        assert page.locator("#consentGo").is_disabled()
        page.check("#consentOk")
        page.click("#consentGo")

        for tile in ["describe", "risks", "permissions", "combinations", "plan", "feedback", "about"]:
            page.click(f".tile[data-id={tile}]")
            assert page.locator("#panel .card").count() >= 1, tile
            wide = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            assert wide <= 1, f"{tile} is {wide}px too wide on {label}"
            if SHOTS:
                page.screenshot(path=f"{SHOTS}/{label}-{tile}.png", full_page=True)

        # A blank form with hostile text: shown as plain text, never run, never sent.
        page.click(".tile[data-id=describe]")
        page.select_option("#ag_example", "blank")
        page.fill("#ag_name", SECRET)
        page.fill("#pw_name_0", SECRET)
        page.click("text=+ Add a power")
        page.select_option("#pw_action_1", "send")
        page.fill("#pw_name_1", SECRET)
        page.click("text=Check this agent")
        assert "10 known risks apply" in page.inner_text("#panel")
        page.click(".tile[data-id=combinations]")
        assert "Private information could be stolen" in page.inner_text("#panel")
        page.click(".tile[data-id=plan]")
        with page.expect_download() as d:
            page.click("text=Download the report")
        report = pathlib.Path(d.value.path()).read_text(encoding="utf8")
        assert "Zebra&lt;img" in report and "Zebra<img" not in report and "Reviewed by" in report
        assert page.evaluate("window.hacked") is None
        assert not any("Zebra" in r for r in requests), "typed text was sent"

        # Remove every power, then walk through the guided tour.
        page.click(".tile[data-id=describe]")
        for _ in range(2):
            page.click("text=Delete this entry >> nth=0")
        page.click("text=Check this agent")
        page.click("#btnTour")
        for _ in range(5):
            page.click("#tour >> text=Next")
        page.click("#tour >> text=Finish and give feedback")
        page.goto(URL + "guide.html")
        assert not errors, errors
        print(label, "passed")
    browser.close()
