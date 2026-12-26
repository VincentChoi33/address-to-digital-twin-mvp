import { afterEach, describe, expect, it } from "vitest";
import { chooseLanguage, setLanguage, samplePrompt } from "../language";
import { dataReadinessSummary, floodRiskSummary, rainLabelText, scenarioNarrativeText } from "../ui";
import { runLocalAddressAgent } from "../agent";
import { getNvidiaVisualArtifacts, nvidiaEvidenceHtml } from "../nvidiaEvidence";
import { generateQaReport } from "../../core/qa";
import rawTwin from "../../samples/sadang_317_6/twin.json";
import rawManifest from "../../samples/sadang_317_6/source_manifest.json";
import type { TwinProject, SourceManifest } from "../../types/twin";

const twin = rawTwin as unknown as TwinProject;
const manifest = rawManifest as unknown as SourceManifest;
afterEach(() => setLanguage("ko"));

describe("language selection and content", () => {
  it("honors links, a saved choice and browser locale in that order", () => {
    expect(chooseLanguage("en", "ko", "ko-KR")).toBe("en");
    expect(chooseLanguage("invalid", "ko", "en-GB")).toBe("ko");
    expect(chooseLanguage(null, null, "ko-KR")).toBe("ko");
    expect(chooseLanguage(null, "other", "fr")).toBe("en");
  });

  it("selects exactly the same archived sample with either default prompt", () => {
    for (const lang of ["en", "ko"] as const) {
      setLanguage(lang);
      const run = runLocalAddressAgent(samplePrompt(), twin, manifest);
      expect(run.twin).toBe(twin);
      expect(run.manifest).toBe(manifest);
      expect(run.messages[1].text).toContain(lang === "en" ? "Sadang" : "사당");
    }
  });

  it("translates rain, risk tiers and readiness without changing their values", () => {
    const original = dataReadinessSummary(manifest);
    setLanguage("en");
    expect(dataReadinessSummary(manifest).score).toBe(original.score);
    expect(rainLabelText(140)).toContain("Cloudburst");
    for (const id of ["clear", "heavy", "cloudburst", "tunnel", "manual"]) {
      expect(scenarioNarrativeText(id, 140)).not.toMatch(/[가-힣]/);
    }
    for (const volume of [0, 120, 1500, 3400]) {
      const input = { floodedAreaM2: volume, maxDepthM: 0, volumeM3: 0 };
      const en = floodRiskSummary(input, 0, false);
      expect(en.label + en.detail).not.toMatch(/[가-힣]/);
      setLanguage("ko");
      const ko = floodRiskSummary(input, 0, false);
      expect([en.level, en.percent]).toEqual([ko.level, ko.percent]);
      setLanguage("en");
    }
  });

  it("keeps archived evidence and its limitation distinct from the live simulation", () => {
    setLanguage("en");
    expect(nvidiaEvidenceHtml()).toContain("June 2026");
    expect(nvidiaEvidenceHtml()).not.toMatch(/[가-힣]/);
    for (const artifact of getNvidiaVisualArtifacts()) expect(artifact.caption).not.toMatch(/[가-힣]/);
  });

  it("exports localized QA while preserving the source query and HTML escaping", () => {
    const example = { ...twin, input: { ...twin.input, raw_query: "사당동 <test>" } };
    const en = generateQaReport(example, manifest, "en");
    expect(en).toContain('lang="en"');
    expect(en).toContain("사당동 &lt;test&gt;");
    expect(en).toContain("Layer confidence");
    expect(en).not.toContain("<test>");
    expect(generateQaReport(example, manifest)).toContain('lang="ko"');
  });
});
