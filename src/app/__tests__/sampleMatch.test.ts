import { describe, expect, it } from "vitest";
import { fallbackCoordinate, normalizeAddressCandidates, SADANG_FALLBACK } from "../../core/address";
import { generateStaticPreviewHtml } from "../../core/exportStaticHtml";
import sadangManifest from "../../samples/sadang_317_6/source_manifest.json";
import sadangTwin from "../../samples/sadang_317_6/twin.json";
import type { SourceManifest, TwinProject } from "../../types/twin";
import { runLocalAddressAgent } from "../agent";

const sample = sadangTwin as unknown as TwinProject;
const manifest = sadangManifest as unknown as SourceManifest;

describe("curated sample selection", () => {
  it("labels an exported preview with the selected parcel", () => {
    const run = runLocalAddressAgent("서울 강남구 테헤란로 152", sample, manifest);
    const html = generateStaticPreviewHtml(run.twin!, run.manifest!);
    expect(html).not.toContain("사당동 317-6");
    expect(html).toContain(" + twin.addresses.parcel_address");
  });

  it.each(["합성테스트동 317-60", "사당동 317-60", "사당동 1317-6", "사당동 3176",
    "다른동 317-6", "317-6 Example-dong", "사당로20가길 390", "사당로20가길 39-1"])(
    "does not attach Sadang data to %s", (query) => {
      const run = runLocalAddressAgent(query, sample, manifest);
      expect(run.twin).not.toBe(sample);
      expect(run.manifest).not.toBe(manifest);
      expect(normalizeAddressCandidates(query).map(c => c.label)).not.toContain(SADANG_FALLBACK.buildingName);
      expect(fallbackCoordinate(query).note).not.toContain("hardcoded Sadang");
    }
  );

  it.each(["317-6 Sadang-dong, Dongjak-gu, Seoul", "317-6", "서울 동작구 사당동 317-6번지",
    "사당로20가길 39", "행복이가득한집 보여줘"])("retains the sample shortcut for %s", (query) => {
    const run = runLocalAddressAgent(query, sample, manifest);
    expect(run.twin).toBe(sample);
    expect(run.manifest).toBe(manifest);
    expect(fallbackCoordinate(query).note).toContain("hardcoded Sadang");
  });
});
