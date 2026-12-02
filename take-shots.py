#!/usr/bin/env python3
"""Take the four entry screenshots as real headless-Chrome renders.

Serves game/ on a local port, opens each deterministic ?shot= scene from
shots.json at 1280x720 and saves it into screenshots/. Usage:
    CHROME=/path/to/chrome-headless-shell python3 take-shots.py
"""
import functools
import http.server
import json
import os
import subprocess
import threading

ROOT = os.path.dirname(os.path.abspath(__file__))
CHROME = os.environ.get("CHROME", "chrome-headless-shell")
PORT = 8931


def main() -> None:
    handler = functools.partial(
        http.server.SimpleHTTPRequestHandler,
        directory=os.path.join(ROOT, "game"),
    )
    server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        with open(os.path.join(ROOT, "shots.json"), encoding="utf-8") as fh:
            shots = json.load(fh)
        os.makedirs(os.path.join(ROOT, "screenshots"), exist_ok=True)
        for shot in shots:
            out = os.path.join(ROOT, "screenshots", shot["name"])
            url = f"http://127.0.0.1:{PORT}/index.html{shot['query']}"
            subprocess.run(
                [
                    CHROME,
                    "--headless",
                    "--disable-gpu",
                    "--no-sandbox",
                    "--hide-scrollbars",
                    "--window-size=1280,720",
                    "--virtual-time-budget=8000",
                    f"--screenshot={out}",
                    url,
                ],
                check=True,
                capture_output=True,
                text=True,
            )
            print(shot["name"], os.path.getsize(out), "bytes")
    finally:
        server.shutdown()


if __name__ == "__main__":
    main()
