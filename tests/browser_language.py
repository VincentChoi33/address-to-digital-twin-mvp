"""Check the bilingual static build without using a third-party map or model."""
import json
import os
import re

from playwright.sync_api import expect, sync_playwright

SITE = os.environ.get("DEMO_URL", "http://127.0.0.1:4173/address-to-digital-twin-mvp/").split("?")[0]


def download(page, label):
    with page.expect_download() as result:
        page.locator("#agentOutputs a").filter(has_text=label).first.click()
    return result.value.path().read_text(encoding="utf-8")


def exercise(browser, width, height, gl):
    page = browser.new_page(viewport={"width": width, "height": height}, locale="en-AU", service_workers="block")
    errors = []

    def route(r):
        request = r.request
        if request.method == "GET" and request.url.startswith(SITE):
            return r.continue_()
        if request.method != "GET" or "/api/agent" in request.url:
            errors.append("Unexpected request: " + request.method)
        return r.abort()

    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", route)
    page.set_default_timeout(12000)
    assert page.goto(SITE+"studio.html").status == 200
    lang = page.locator("#languageToggle")
    expect(page.locator("html")).to_have_attribute("lang", "en")
    expect(page.locator("h1")).to_have_text("Seoul flood preview")
    expect(page.locator("#parcelAddress")).to_contain_text("Sadang")
    expect(page.locator("#archivePanel")).not_to_have_attribute("open", "")
    slider = page.locator("#rainSlider")
    if gl:
        expect(slider).to_be_enabled()
        storm = page.locator("#stormShortcut" if width <= 1180 else "[data-scenario=cloudburst]")
        expect(storm).to_be_in_viewport()
        storm.click()
        expect(slider).to_have_value("140")
        page.wait_for_function("parseFloat(document.querySelector('#statMaxDepth').innerText)>0", timeout=20000)
    else:
        expect(slider).to_be_disabled()
        expect(page.locator("#riskLevel")).to_have_text("Not run")
        expect(page.locator("#statMaxDepth")).to_have_text("—")
        expect(page.locator("#nvidiaResultStatus")).to_contain_text("ARCHIVED")
    page.locator("#archivePanel > summary").click()
    page.locator(".nvidia-details summary").click()
    page.locator(".workflow-card summary").click()
    assert not [s for s in page.locator("body").inner_text().splitlines()
                if s != "한국어" and re.search("[가-힣]", s)]
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.evaluate("""() => Array.from(document.querySelectorAll(
        'button,.nvidia-result-top,.nvidia-result-top b,.output-link,.panel,.rain-row'
    )).every(e=>!e.offsetWidth || e.scrollWidth <= e.clientWidth + 3)""")
    expect(page.locator("#languageToggle")).to_be_visible()
    qa = download(page, "qa_report.html")
    assert 'lang="en"' in qa and "Layer confidence" in qa
    page.locator("#promptInput").fill("합성테스트동 317-60")
    lang.click()
    expect(page.locator("#promptInput")).to_have_value("합성테스트동 317-60")
    expect(page.locator("html")).to_have_attribute("lang", "ko")
    expect(page.locator("#parcelAddress")).to_contain_text("사당동 317-6")
    if gl:
        expect(slider).to_have_value("140")
        expect(page.locator("#rainLabel")).to_contain_text("극한 폭우")
    else:
        expect(page.locator("#riskLevel")).to_have_text("미실행")
    assert 'lang="ko"' in download(page, "qa_report.html")
    page.locator("#runButton").click()
    expect(page.locator("#parcelAddress")).to_contain_text("317-60")
    lang.click()
    expect(page.locator("#agentOutputs a[download*='nvidia_acceptance']")).to_have_count(0)
    manifest = json.loads(download(page, "source_manifest.json"))
    assert "317_60" in manifest["project_id"]
    assert manifest["geocoding"]["provider"] == "fallback"
    page.goto(SITE+"studio.html?lang=ko")
    expect(page.locator("html")).to_have_attribute("lang", "ko")
    lang.click()
    page.goto(SITE+"studio.html")
    expect(page.locator("html")).to_have_attribute("lang", "en")
    assert not errors, errors
    print(f"PASS {width}x{height} WebGL={gl} EN/KO, controls, QA, session and archive scope")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        for gl, widths in [(False, [(1366, 768), (390, 844), (320, 700), (768, 960), (1190, 800)]),
                           (True, [(1366, 768), (390, 844)])]:
            flags = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if gl else ["--disable-webgl"]
            browser = playwright.chromium.launch(channel="chromium", headless=True, chromium_sandbox=True, args=flags)
            for width, height in widths:
                exercise(browser, width, height, gl)
            browser.close()
