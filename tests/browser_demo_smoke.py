"""Browser-level smoke for the built, keyless GitHub Pages demo.

Requires Python Playwright + its Chromium headless shell. No GPU or API keys.
Run against a preview server built with VITE_STATIC_DEMO=1.
"""
import os
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

URL = os.environ.get(
    "DEMO_URL", "http://127.0.0.1:4173/address-to-digital-twin-mvp/"
)
ORIGIN = urlsplit(URL).netloc
OTHER = "서울 강남구 테헤란로 152"


def main():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel="chromium", chromium_sandbox=True,
            args=["--disable-webgl"], headless=True,
            executable_path=os.environ.get("DEMO_BROWSER_EXECUTABLE")
        )
        page = browser.new_page(locale="ko-KR", viewport={"width": 1360, "height": 900})
        # Prove the fallback works without third-party map services.
        page.route("**/*", lambda route: route.continue_()
                   if urlsplit(route.request.url).netloc in ("", ORIGIN) else route.abort())
        api_requests = []
        page.on("request", lambda request: api_requests.append(request.url)
                if urlsplit(request.url).path == "/api/agent" else None)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(URL.rstrip("/") + "/studio.html")
        expect(page.locator("#riskLevel")).to_have_text("미실행")
        expect(page.locator("#statMaxDepth")).to_have_text("—")
        expect(page.locator("#rainSlider")).to_be_disabled()
        expect(page.get_by_role("button", name="극한폭우 140mm/h")).to_be_disabled()
        expect(page.locator("#nvidiaResultStatus")).to_contain_text("ARCHIVED")
        expect(page.locator("#nvidiaResultCaption")).to_contain_text("현재 주소·강우 시나리오")
        expect(page.locator("#nvidiaLiveButton")).to_be_hidden()
        expect(page.locator("#agentOutputs a[download='sadang_317_6_nvidia_acceptance.json']")).to_have_count(1)
        expect(page.locator("#agentOutputs a").filter(has_text="source_manifest.json")).to_have_count(1)
        expect(page.locator("#agentOutputs a").filter(has_text="qa_report.html")).to_have_count(1)
        # Generate another address; the demo must not attach Sadang GPU evidence.
        page.locator("#promptInput").fill(OTHER)
        page.locator("#runButton").click()
        expect(page.locator("#parcelAddress")).to_contain_text("테헤란로 152")
        expect(page.locator("#nvidiaResultViewer")).to_be_hidden()
        expect(page.locator("#agentOutputs a").filter(has_text="nvidia_acceptance.json")).to_have_count(0)
        expect(page.locator("#agentOutputs a").filter(has_text="content_agents_")).to_have_count(0)
        expect(page.locator("#agentOutputs a").filter(has_text="source_manifest.json")).to_have_count(1)
        expect(page.locator("#agentOutputs a").filter(has_text="qa_report.html")).to_have_count(1)
        # Returning to the sample restores explicitly historical downloads.
        page.locator("#promptInput").fill("317-6 Sadang-dong, Dongjak-gu, Seoul")
        page.locator("#runButton").click()
        expect(page.locator("#parcelAddress")).to_contain_text("사당동 317-6")
        expect(page.locator("#nvidiaResultViewer")).to_be_visible()
        expect(page.locator("#agentOutputs a[download='sadang_317_6_nvidia_acceptance.json']")).to_have_count(1)
        assert not api_requests, f"Static build posted to the agent API: {api_requests}"
        assert not errors, f"Uncaught page errors: {errors}"
        screenshot = os.environ.get("DEMO_SCREENSHOT")
        if screenshot:
            page.screenshot(path=screenshot)
        browser.close()
    print("PASS: built Pages demo, disabled WebGL fallback, Sadang → other address → Sadang, historical/current artifacts, no server agent/API dependency.")


if __name__ == "__main__":
    main()
