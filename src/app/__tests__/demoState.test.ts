import { describe, expect, it } from "vitest";
import sadangTwin from "../../samples/sadang_317_6/twin.json";
import sadangManifest from "../../samples/sadang_317_6/source_manifest.json";
import type { TwinProject, SourceManifest } from "../../types/twin";
import { buildPreviewTwin } from "../../core/previewTwin";
import { getNvidiaLiveUrl, hasArchivedSadangEvidence } from "../demoState";

const sample = sadangTwin as unknown as TwinProject;
const manifest = sadangManifest as unknown as SourceManifest;

describe("public demo evidence boundaries", () => {
  it("attaches fixed GPU evidence only to the exact committed sample", () => {
    expect(hasArchivedSadangEvidence(sample, manifest, sample, manifest)).toBe(true);
    const other = buildPreviewTwin("서울 강남구 테헤란로 152");
    expect(hasArchivedSadangEvidence(other.twin, other.manifest, sample, manifest)).toBe(false);
    expect(hasArchivedSadangEvidence({ ...sample }, manifest, sample, manifest)).toBe(false);
  });

  it("does not advertise an inferred live server on static Pages", () => {
    expect(getNvidiaLiveUrl({ search: "", protocol: "https:", hostname: "example.github.io" }, {}, true)).toBeNull();
  });

  it("permits explicitly configured viewer and streaming hosts on static Pages", () => {
    const url = getNvidiaLiveUrl({ search: "", protocol: "https:", hostname: "example.github.io" },
      { VITE_NVIDIA_VIEWER_HOST: "viewer.example.com", VITE_NVIDIA_STREAM_SERVER: "gpu.example.com" }, true);
    expect(url).toContain("https://viewer.example.com:5191/");
    expect(new URL(url!).searchParams.get("server")).toBe("gpu.example.com");
  });

  it("retains local development defaults and handles malformed ports", () => {
    const location = { search: "", protocol: "http:", hostname: "localhost" };
    expect(getNvidiaLiveUrl(location, {}, false)).toContain("http://localhost:5191/");
    expect(getNvidiaLiveUrl({ ...location, search: "?nvidiaViewerPort=invalid" }, {}, false)).toBeNull();
  });
});
