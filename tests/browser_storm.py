"""Local production check for Downpour. No remote requests, account or API key."""

import csv
import io
import os
import re
from math import isclose
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = (
    os.environ.get(
        "STORM_URL", "http://127.0.0.1:4173/address-to-digital-twin-mvp/"
    ).rstrip("/")
    + "/"
)
if urlsplit(ROOT).hostname not in ("localhost", "127.0.0.1", "::1"):
    raise ValueError("Provide a local build URL")


def exercise(browser, width, height, language, touch, gl):
    page = browser.new_page(
        viewport={"width": width, "height": height},
        is_mobile=touch,
        has_touch=touch,
        locale="ko-KR" if language == "en" else "en-AU",
        service_workers="block",
        accept_downloads=True,
    )
    page.set_default_timeout(40000)
    problems = []

    def restrict(rt):
        req = rt.request
        if req.method == "GET" and req.url.startswith(ROOT):
            return rt.continue_()
        problems.append((req.method, urlsplit(req.url).hostname))
        rt.abort()

    page.route("**/*", restrict)
    page.on(
        "console",
        lambda msg: problems.append(msg.text[:180]) if msg.type == "error" else None,
    )
    page.on("pageerror", lambda e: problems.append(str(e)[:180]))
    page.on(
        "response", lambda r: problems.append(r.status) if r.status >= 400 else None
    )
    loc = page.locator

    def tap(selector):
        item = loc(selector)
        if touch:
            item.tap()
        else:
            item.click()

    def fit():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert page.evaluate("""()=>[...document.querySelectorAll('button,.experiment,.transport,.dock')].every(n=>
           !n.offsetWidth||(n.scrollWidth<=n.clientWidth+2&&n.getBoundingClientRect().right<=innerWidth+1))""")

    def seek(t):
        loc("#seek").fill(str(t))
        page.wait_for_function(
            "s=>!document.querySelector('#seek').disabled&&Number(document.querySelector('#seek').value)===s",
            arg=t,
        )
        expect(loc("#clock")).to_have_text(f"{t // 60:02}:{t % 60:02}")

    def assert_renderer():
        page.wait_for_selector(
            '#world[data-renderer="' + ("3d" if gl else "plan") + '"]'
        )
        expect(loc("#splash")).to_be_hidden()
        expect(loc("#world canvas")).to_have_count(1)

    try:
        page.goto(ROOT + f"?lang={language}&scenario=divert")
        assert_renderer()
        expect(loc("html")).to_have_attribute("lang", language)
        expect(loc("#depth")).to_have_text("25", timeout=30000)
        expect(loc("#upper b")).to_have_text("127 cm")
        tap("#baseline")
        expect(loc("#depth")).to_have_text("106")
        expect(loc("#upper b")).to_have_text("39 cm")
        expect(loc("#baseline")).to_have_attribute("aria-pressed", "true")
        tap("#baseline")
        expect(loc("#depth")).to_have_text("25")
        expect(loc("#clock")).to_have_text("01:00")
        expect(loc("#gate")).to_have_attribute("aria-pressed", "true")
        expect(loc("#pump")).to_have_attribute("aria-pressed", "true")
        fit()
        tap("#lang")
        expect(loc("html")).to_have_attribute(
            "lang", "ko" if language == "en" else "en"
        )
        expect(loc("#depth")).to_have_text("25")
        tap("#log")
        expect(loc("#sheet")).to_be_visible()
        with page.expect_download() as got:
            tap("#csv")
        data = list(csv.reader(io.StringIO(got.value.path().read_text())))
        assert len(data) == 62 and data[0][1:3] == ["lower_m", "uncontrolled_m"]
        stats = [float(q) for q in data[-1]]
        assert isclose(stats[1], 0.2483, abs_tol=0.001) and isclose(
            stats[2], 1.0644, abs_tol=0.001
        )
        assert all(
            abs(float(row[12])) < 1e-5 and abs(float(row[18])) < 1e-5
            for row in data[1:]
        )
        assert stats[15] == 0 and stats[10] > 0 and stats[16] > stats[9]
        tap("#close")
        seek(10)
        seek(60)
        expect(loc("#depth")).to_have_text("25")
        if gl:
            tap("#street")
            expect(loc("#street")).to_have_attribute("aria-pressed", "true")
            if not touch:
                # A street-level ray at this height hits quite different
                # cells in the two runs. Picking the bed reads the same
                # distant position in both and misses the impounded water.
                def sightline():
                    box = loc("#world canvas").bounding_box()
                    page.mouse.click(
                        box["x"] + box["width"] / 2, box["y"] + box["height"] * 49 / 90
                    )
                    expect(loc("#pin")).to_be_visible()
                    point = loc("#point").inner_text()
                    z, depth = re.search(r", (-?\d+\.\d+) · (\d+) cm", point).groups()
                    tap("#clearPoint")
                    return float(z), int(depth)

                page.evaluate(
                    "new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))"
                )
                active_z, active_depth = sightline()
                tap("#baseline")
                base_z, base_depth = sightline()
                assert (
                    active_z - base_z >= 3 and active_depth >= 110 and base_depth < 60
                )
                tap("#baseline")
                expect(loc("#depth")).to_have_text("25")
            tap("#plan")
            expect(loc("#topScale")).to_be_visible()
            expect(loc("#world canvas.plan-view")).to_be_visible()
        else:
            expect(loc("#street")).to_be_disabled()
        tap("#relative")
        expect(loc("#relative")).to_have_attribute("aria-pressed", "true")
        for key, value in [
            ("lower", "-82 cm"),
            ("upper", "+88 cm"),
            ("east", "+28 cm"),
        ]:
            expect(loc(f"[data-intake={key}] b")).to_have_text(value)
        tap("[data-intake=east]")
        expect(loc("[data-intake=east]")).to_have_attribute("aria-pressed", "true")
        page.wait_for_function("Number(document.querySelector('#seek').value)>=62")
        tap("#play")
        tap("#log")
        with page.expect_download() as got:
            tap("#csv")
        final = list(csv.reader(io.StringIO(got.value.path().read_text())))[-1]
        assert final[15] == "2" and float(final[10]) > stats[10]
        link = loc("#replayRun").evaluate("a=>a.href")
        assert (
            link.startswith(ROOT + "?")
            and "actions=0-110." in link
            and "view=change" in link
        )
        tap("#close")
        seek(60)
        expect(loc("#depth")).to_have_text("25")
        tap("#absolute")
        if gl:
            tap("#junction")
            expect(loc("#junction")).to_have_attribute("aria-pressed", "true")
        seek(1)
        tap("#gate")
        expect(loc("#gate")).to_have_attribute("aria-pressed", "false")
        page.wait_for_function("Number(document.querySelector('#seek').value)>=3")
        tap("#play")
        tap("#pump")
        expect(loc("#pump")).to_have_attribute("aria-pressed", "false")
        tap("#speed")
        expect(loc("#speed")).to_have_text("4×")
        tap("#storm")
        tap("[data-rate='40']")
        expect(loc("#rate")).to_have_text("40 mm/h")
        page.wait_for_selector("#gate:enabled")
        tap("#info")
        expect(loc("#content a[href*='block.html']")).to_be_visible()
        tap("#close")
        fit()
        if touch:
            page.set_viewport_size({"width": 320, "height": 568})
            page.goto(link)
            assert_renderer()
            expect(loc("#relative")).to_have_attribute("aria-pressed", "true")
            expect(loc("[data-intake=east]")).to_have_attribute("aria-pressed", "true")
            fit()
            tap("#log")
            with page.expect_download() as got:
                tap("#csv")
            replay = list(csv.reader(io.StringIO(got.value.path().read_text())))[-1]
            assert replay == final
            tap("#close")
            tap("#plan")
            tap("[data-intake=lower]")
            expect(loc("[data-intake=lower]")).to_have_attribute("aria-pressed", "true")
        if gl and not touch:
            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_function("""()=>{
              const c=document.querySelector("#world canvas");
              return c.clientWidth===390 && c.width>=390 && Math.abs(c.width/c.height-c.clientWidth/c.clientHeight)<.005;
            }""")
        assert not problems, problems
        print(
            "PASS",
            width,
            height,
            "touch",
            touch,
            "WebGL",
            gl,
            "60 s baseline, change map, moved pump, gate, replay, CSV and language",
            flush=True,
        )
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        for gl, sizes in [
            (False, [(1280, 800, "ko", False), (360, 740, "en", True)]),
            (True, [(1366, 768, "en", False), (390, 844, "ko", True)]),
        ]:
            args = (
                ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
                if gl
                else ["--disable-webgl"]
            )
            b = p.chromium.launch(channel="chromium", headless=True, chromium_sandbox=True, args=args)
            for size in sizes:
                exercise(b, *size, gl)
            b.close()
