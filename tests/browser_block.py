"""Exercise the local production build in Chromium. No external services or credentials."""

import csv
import io
import json
import os
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

URL = (
    os.environ.get(
        "BLOCK_URL", "http://127.0.0.1:4173/address-to-digital-twin-mvp/"
    ).rstrip("/")
    + "/"
)
if urlsplit(URL).hostname not in ("127.0.0.1", "localhost", "::1"):
    raise RuntimeError("Test a local static build")
SAMPLE = "317-6 Sadang-dong, Seoul"


def exercise(browser, width, height, webgl, language):
    page = browser.new_page(
        viewport={"width": width, "height": height},
        locale="ko-KR",
        service_workers="block",
    )
    page.set_default_timeout(14500)
    error = []

    def isolate(route):
        req = route.request
        if req.method == "GET" and req.url.startswith(URL):
            return route.continue_()
        error.append([req.method, urlsplit(req.url).hostname])
        return route.abort()

    page.route("**/*", isolate)
    page.on("pageerror", lambda e: error.append(str(e)))
    page.on(
        "console", lambda m: error.append(m.text[:240]) if m.type == "error" else None
    )
    page.on("response", lambda r: error.append(r.status) if r.status >= 400 else None)
    loc = page.locator

    def ready():
        expect(loc("#wait")).to_be_hidden()
        expect(loc("#export")).to_be_enabled()
        expect(loc("#viewport canvas")).to_have_count(1)
        expect(loc("#volume")).not_to_have_text("—")

    def click(sel):
        loc(sel).click()

    def download(key):
        with page.expect_download() as evt:
            click(f"[data-format={key}]")
        return evt.value.path().read_text(encoding="utf8")

    def export():
        click("#export")
        expect(loc("#downloadModal")).to_be_visible()

    def close():
        page.keyboard.press("Escape")

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        overflow = page.evaluate("""() => [...document.querySelectorAll(
          "button,header,.line,.balance,.stats,.segment,.caption,.timeLabels,.legend"
        )].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.className)""")
        assert not overflow, overflow

    page.goto(URL + "block.html?lang=" + language)
    ready()
    # Numerical results retain their original readiness check. Separately
    # require a rendered scene after software WebGL finishes its cold start.
    page.wait_for_selector(
        '#viewport[aria-busy="false"]', state="visible", timeout=30000
    )
    expect(loc("html")).to_have_attribute("lang", language)
    if language == "ko":
        fits()
        click("#language")
    expect(loc("#address")).to_have_text(SAMPLE)
    expect(loc("#minute")).to_have_value("30")
    expect(loc("#volume")).to_have_text("560.5")
    expect(loc("#three")).to_have_attribute(
        "aria-pressed", "true" if webgl else "false"
    )
    if webgl:
        expect(loc(".roof-tag")).to_have_text("317-6")
    else:
        expect(loc("#three")).to_be_disabled()
    fits()
    click("[data-layout=expanded]")
    expect(loc("#volume")).to_have_text("529.8")
    click("[data-layout=change]")
    expect(loc("#volume")).to_have_text("30.7")
    expect(loc("#peakLabel")).to_have_text("Largest local drop")
    expect(loc("#area")).to_have_text("153 m²")
    click("#language")
    expect(loc("#volume")).to_have_text("30.7")
    expect(loc("#metricName")).to_contain_text("추가")
    fits()
    click("#language")
    click("[data-layout=base]")
    if webgl:
        new_angle = loc("#viewport canvas").bounding_box()
        x = new_angle["x"] + new_angle["width"] * 0.50
        y = new_angle["y"] + new_angle["height"] * 0.62
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + 38, y + 6, steps=6)
        page.mouse.up()
        click("#recenter")
    click("#play")
    page.wait_for_function(
        "Number(document.querySelector('#minute').value)<30 && Number(document.querySelector('#minute').value)>0"
    )
    click("#play")
    loc("#minute").press("Home")
    expect(loc("#volume")).to_have_text("0.0")
    loc("#minute").press("End")
    expect(loc("#volume")).to_have_text("513.8")
    click("#plan")
    expect(loc("#viewport canvas")).to_have_count(1)
    click("#plus")
    click("#minus")
    click("#recenter")
    click("#add")
    if width < 800:
        hint = loc("#modeHint").bounding_box()
        result = loc("#mobileStat").bounding_box()
        assert result["y"] + result["height"] <= hint["y"]
    canvas = loc("#viewport canvas")
    box = canvas.bounding_box()

    def hit(x, y):
        canvas.click(position={"x": x, "y": y})

    hit(box["width"] * 0.5, box["height"] * 0.5)
    expect(loc("#observation")).to_contain_text("outside a building")
    side = min(box["height"] * 0.91, box["width"] * 0.94)
    hit(box["width"] * 0.5 - side * 0.38, box["height"] * 0.5 - side * 0.36)
    ready()
    expect(loc("#expandedLabel")).to_have_text("9 inlets")
    expect(loc("#minute")).to_have_value("60")
    export()
    cfg = json.loads(download("json"))
    assert cfg["input"] == "saved_sadang" and len(cfg["added_inlets"]) == 5
    assert cfg["source_features"] == 17 and len(cfg["included_features"]) == 15
    rows = list(csv.DictReader(io.StringIO(download("csv"))))
    assert len(rows) == 61 and float(rows[0]["rain_volume_m3"]) == 0
    for row in rows:
        for variant in ("base", "extra"):
            stored = float(row[variant + "_storage_m3"])
            removed = float(row[variant + "_removed_m3"])
            assert abs(stored + removed - float(row["rain_volume_m3"])) < 0.001
    assert float(loc("#volume").inner_text().replace(",", "")) == round(
        float(rows[-1]["extra_storage_m3"]), 1
    )
    assert json.loads(download("twin"))["project_id"] == "sadang_317_6"
    assert json.loads(download("manifest"))["geocoding"]["provider"] == "vworld"
    assert 'lang="en"' in download("qa")
    close()
    click("#undo")
    ready()
    expect(loc("#expandedLabel")).to_have_text("8 inlets")
    click("#restore")
    ready()
    expect(loc("[data-layout=base]")).to_have_attribute("aria-pressed", "true")
    loc("#rate").press("Home")
    ready()
    expect(loc("#volume")).to_have_text("0.0")
    click("[data-rate='80']")
    ready()
    expect(loc("#volume")).to_have_text("286.8")
    click("[data-rate='140']")
    ready()
    click("#search")
    loc("#query").fill("합성테스트동 317-60")
    loc("#addressForm button").click()
    ready()
    expect(loc("#sceneName")).to_have_text("Illustrative block")
    assert "317-60" not in page.url
    click("#language")
    export()
    assert json.loads(download("manifest"))["geocoding"]["provider"] == "fallback"
    assert 'lang="ko"' in download("qa")
    close()
    click("#search")
    click("#sample")
    ready()
    expect(loc("#volume")).to_have_text("560.5")
    click("#method")
    expect(loc("#modelNotes")).to_contain_text("가정")
    close()
    if webgl:
        click("#three")
        page.wait_for_selector(
            '#viewport[aria-busy="false"]', state="visible", timeout=30000
        )
        expect(loc(".roof-tag")).to_have_text("317-6")
    assert not error, error
    print(
        "PASS",
        width,
        height,
        "WebGL",
        webgl,
        "pair, difference, replay, edits, 5 exports, two locales and sample isolation",
    )
    page.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        for gl, widths in [
            (
                False,
                [
                    (1366, 768, "en"),
                    (390, 844, "ko"),
                    (320, 700, "en"),
                    (768, 960, "ko"),
                ],
            ),
            (True, [(1366, 768, "en"), (390, 844, "ko")]),
        ]:
            args = (
                ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
                if gl
                else ["--disable-webgl"]
            )
            b = p.chromium.launch(channel="chromium", headless=True, chromium_sandbox=True, args=args)
            for width, height, lang in widths:
                exercise(b, width, height, gl, lang)
            b.close()
