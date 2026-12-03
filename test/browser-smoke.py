"""Optional browser test: requires Python playwright and local Chromium."""
import os
import subprocess
import time
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parent.parent
port=os.environ.get("SMOKE_PORT","18787")
url=f"http://127.0.0.1:{port}"
with subprocess.Popen(["node","src/server.mjs"],cwd=root,env=dict(os.environ,HOST="127.0.0.1",PORT=port,PILOT_HOSTED="1",MISSION_ACCESS_CODE="synthetic-browser-pilot-test")) as server:
    try:
        for i in range(50):
            try:
                urlopen(url,timeout=1).close()
                break
            except OSError:
                time.sleep(.1)
        else:
            raise RuntimeError("Local server did not start")
        with sync_playwright() as p:
            browser=p.chromium.launch(**({"executable_path":os.environ["CHROMIUM"]} if os.environ.get("CHROMIUM") else {}),headless=True)
            ca=browser.new_context(viewport={"width":1280,"height":900})
            cb=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
            a,b=ca.new_page(),cb.new_page()
            errors=[]
            for page in [a,b]:
                page.on("pageerror",lambda err:errors.append(str(err)))
                page.goto(url)
            a.locator("#createAlias").fill("Nova")
            a.locator("#createPilot").fill("synthetic-browser-pilot-test")
            a.get_by_role("button",name="Create mission").click()
            expect(a.locator("#roomCode")).not_to_be_empty()
            code=a.locator("#roomCode").inner_text()
            b.locator("#joinCode").fill(code)
            b.locator("#joinAlias").fill("Echo")
            b.locator("#joinPilot").fill("synthetic-browser-pilot-test")
            b.get_by_role("button",name="Join mission").click()
            expect(a.locator("#players")).to_contain_text("Echo")
            expect(b.locator("#players")).to_contain_text("Nova")
            b.locator('[data-id="airlock"]').click()
            expect(b.locator("#check")).to_be_disabled()
            a.locator("#check").click()
            expect(a.locator("#feedback")).to_contain_text("2/4 tests passed")
            expect(b.locator('[data-id="relay"]')).to_have_attribute("data-status","ready")
            a.locator("#expression").fill("batteryConnected && fuseIntact")
            a.wait_for_timeout(450)
            a.locator("#check").click()
            expect(b.locator('[data-id="relay"]')).to_have_attribute("data-status","solved")
            a.locator('[data-id="lift"]').click()
            expect(a.locator("#check")).to_be_disabled()
            b.locator('[data-id="lift"]').click()
            b.locator("#expression").fill("position + speed * deltaTime")
            b.locator("#check").click()
            expect(a.locator('[data-id="airlock"]')).to_have_attribute("data-status","ready")
            a.locator('[data-id="airlock"]').click()
            a.locator("#expression").fill("powerRestored && liftAligned && !obstruction")
            a.locator("#check").click()
            expect(a.locator("#banner")).to_contain_text("ESCAPE COMPLETE")
            expect(b.locator("#banner")).to_contain_text("ESCAPE COMPLETE")
            b.reload()
            expect(b.locator("#banner")).to_contain_text("ESCAPE COMPLETE")
            assert b.evaluate("document.documentElement.scrollWidth <= window.innerWidth"),"Mobile horizontal overflow"
            assert not errors,errors
            if os.getenv("SMOKE_SCREENSHOT"):
                a.screenshot(path=os.environ["SMOKE_SCREENSHOT"],full_page=True)
            browser.close()
            print("Two isolated browser contexts: join, fail, repairs, distinct contribution, unlock, complete, reload and mobile layout PASS")
    finally:
        server.terminate()
