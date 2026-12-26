import { t } from "./language";
import ovstreamBrowserFrameUrl from "../../docs/evidence/nvidia-train1-ovstream-browser-first-frame-2026-06-12.png";
import ovrtxFirstFrameUrl from "../../docs/evidence/nvidia-train1-ovrtx-first-frame-2026-06-12.png";
import warpFloodDepthUrl from "../../docs/evidence/nvidia-train1-warp-flood-depth-2026-06-13.png";
import acceptanceReport from "../../docs/evidence/nvidia-only-acceptance-sadang-2026-06-13.json";
import contentAgentsRun from "../samples/sadang_317_6/omniverse/content_agents_run/content-agents-rest-client.json";
import materialSidecar from "../samples/sadang_317_6/omniverse/content_agents_run/material/materialized.json";
import physicsSidecar from "../samples/sadang_317_6/omniverse/content_agents_run/physics/physics.json";
import stackManifest from "../samples/sadang_317_6/omniverse/nvidia_stack_manifest.json";
import { escapeHtml } from "../lib/html";

type JsonObject = Record<string, unknown>;

function object(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonObject) : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown, fallback = "-"): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

function bool(value: unknown): boolean {
  return value === true;
}

function number(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function findNamed(items: unknown[], name: string): JsonObject {
  return object(items.find((item) => text(object(item).name, "") === name));
}

function nested(source: JsonObject, path: string[]): unknown {
  let current: unknown = source;
  for (const key of path) current = object(current)[key];
  return current;
}

function gateEvidence(gates: unknown[], id: string): string {
  const gate = object(gates.find((item) => text(object(item).id, "") === id));
  return text(gate.evidence, "no evidence");
}

export interface NvidiaVisualArtifact {
  id: "fused" | "ovrtx" | "ovstream" | "warp";
  title: string;
  product: string;
  status: string;
  imageUrl: string;
  sourcePath: string;
  caption: string;
  evidence: string;
  warpOverlayUrl?: string;
  fused?: boolean;
}

export interface NvidiaEvidenceSummary {
  acceptanceStatus: string;
  passedGateCount: number;
  totalGateCount: number;
  stageMeshCount: number;
  stageCollisionMeshCount: number;
  stageOpenUsd: string;
  ovrtxStage: string;
  materialSessionId: string;
  materialRenderedImages: number;
  materialPredictions: number;
  materialAppliedCount: number;
  physicsSessionId: string;
  physicsRenderedImages: number;
  physicsIdentification: string;
  simReadyStage: string;
  warpEvidence: string;
  ovstreamEvidence: string;
  browserEvidence: string;
  workflow: string;
  caveat: string;
}

export function getNvidiaVisualArtifacts(): NvidiaVisualArtifact[] {
  const acceptance = object(acceptanceReport);
  const gates = array(acceptance.gates);
  return [
    {
      id: "fused",
      title: "NVIDIA-only fused result",
      product: "ovrtx RTX + Warp/CUDA + Content Agents + SimReady",
      status: "passed",
      imageUrl: ovrtxFirstFrameUrl,
      warpOverlayUrl: warpFloodDepthUrl,
      sourcePath: "ovrtx first frame + Warp depth + Content Agents/SimReady acceptance",
      caption:
        t("2026년 6월 train1의 ovrtx RTX 프레임, NVIDIA Warp/CUDA 수심 결과와 Content Agents/SimReady 통과 메타데이터를 융합한 보관 이미지입니다.", "This June 2026 composite combines a saved RTX frame, Warp depth and Content Agents / SimReady validation records."),
      evidence: `${gateEvidence(gates, "OMNIVERSE.OVRTX_FIRST_FRAME.001")} · ${gateEvidence(gates, "NVIDIA.WARP_FLOOD.001")}`,
      fused: true
    },
    {
      id: "ovrtx",
      title: "ovrtx RTX first frame",
      product: "NVIDIA Omniverse / ovrtx",
      status: "passed",
      imageUrl: ovrtxFirstFrameUrl,
      sourcePath: "docs/evidence/nvidia-train1-ovrtx-first-frame-2026-06-12.png",
      caption: t("train1 NVIDIA GPU에서 sadang_317_6.ovrtx_viewer.usda를 열고 RTX LdrColor 첫 프레임을 캡처한 결과입니다.", "First RTX LdrColor frame captured from the saved Sadang USD stage."),
      evidence: gateEvidence(gates, "OMNIVERSE.OVRTX_FIRST_FRAME.001")
    },
    {
      id: "ovstream",
      title: "ovstream browser decoded frame",
      product: "NVIDIA ovstream / @nvidia/ov-web-rtc",
      status: "passed",
      imageUrl: ovstreamBrowserFrameUrl,
      sourcePath: "docs/evidence/nvidia-train1-ovstream-browser-first-frame-2026-06-12.png",
      caption: t("ovrtx frame을 CUDA BGRA buffer로 변환한 뒤 ovstream/WebRTC로 브라우저가 실제 디코딩한 첫 프레임입니다.", "First frame decoded by a browser over ovstream/WebRTC after CUDA BGRA conversion."),
      evidence: gateEvidence(gates, "OMNIVERSE.OVSTREAM_BROWSER.001")
    },
    {
      id: "warp",
      title: "Warp/CUDA flood depth",
      product: "NVIDIA Warp / CUDA",
      status: "passed",
      imageUrl: warpFloodDepthUrl,
      sourcePath: "docs/evidence/nvidia-train1-warp-flood-depth-2026-06-13.png",
      caption: t("브라우저 물 텍스처가 아니라 train1 CUDA GPU에서 NVIDIA Warp shallow-water smoke를 돌려 생성한 수심 프리뷰입니다.", "Depth preview from an archived NVIDIA Warp shallow-water check on a CUDA host."),
      evidence: gateEvidence(gates, "NVIDIA.WARP_FLOOD.001")
    }
  ];
}

export function getNvidiaEvidenceSummary(): NvidiaEvidenceSummary {
  const acceptance = object(acceptanceReport);
  const gates = array(acceptance.gates);
  const stack = object(stackManifest);
  const stageSummary = object(stack.stage_summary);
  const ovrtxSession = object(stack.ovrtx_viewer_session);
  const simreadyAsset = object(stack.simready_asset_source);
  const contentRun = object(contentAgentsRun);
  const steps = array(contentRun.steps);
  const material = findNamed(steps, "material");
  const physics = findNamed(steps, "physics");
  const materialFinal = object(material.final_status);
  const physicsFinal = object(physics.final_status);
  const materialCompleted = array(materialFinal.completed_steps);
  const physicsCompleted = array(physicsFinal.completed_steps);
  const materialDataset = findNamed(materialCompleted, "build_dataset_usd");
  const materialPredict = findNamed(materialCompleted, "predict");
  const materialRetrieval = findNamed(materialCompleted, "MaterialRetrieval");
  const physicsDataset = findNamed(physicsCompleted, "build_dataset_usd");
  const physicsIdentify = findNamed(physicsCompleted, "identify_asset");
  const materialsApplied = object(nested(materialRetrieval, ["stats", "outputs", "materials_applied"]));
  const identification = object(nested(physicsIdentify, ["stats", "outputs", "identification"]));
  const physicsLabel = [text(identification.asset_type), text(identification.asset_subtype), text(identification.confidence)]
    .filter((part) => part !== "-")
    .join(" / ");

  return {
    acceptanceStatus: text(acceptance.status),
    passedGateCount: gates.filter((gate) => text(object(gate).status) === "passed").length,
    totalGateCount: gates.length,
    stageMeshCount: number(stageSummary.mesh_count),
    stageCollisionMeshCount: number(stageSummary.physics_collision_meshes),
    stageOpenUsd: text(stageSummary.openusd_stage, "sadang_317_6.usda"),
    ovrtxStage: text(ovrtxSession.composite_stage, "sadang_317_6.ovrtx_viewer.usda"),
    materialSessionId: text(material.session_id),
    materialRenderedImages: number(nested(materialDataset, ["stats", "total_images"])),
    materialPredictions: number(nested(materialPredict, ["stats", "successful"])),
    materialAppliedCount: Object.keys(materialsApplied).length,
    physicsSessionId: text(physics.session_id),
    physicsRenderedImages: number(nested(physicsDataset, ["stats", "total_images"])),
    physicsIdentification: physicsLabel || "not reported",
    simReadyStage: text(simreadyAsset.asset_stage),
    warpEvidence: gateEvidence(gates, "NVIDIA.WARP_FLOOD.001"),
    ovstreamEvidence: gateEvidence(gates, "OMNIVERSE.OVSTREAM_SERVER.001"),
    browserEvidence: gateEvidence(gates, "OMNIVERSE.OVSTREAM_BROWSER.001"),
    workflow: text(object(materialSidecar).nvidia_workflow, text(object(physicsSidecar).nvidia_workflow)),
    caveat: bool(contentRun.passed)
      ? t("2026-06 사당 317-6 보관 결과입니다. 현재 입력 주소 또는 강우 설정의 실시간 결과가 아니며, 도시 침수 예측을 검증한 결과도 아닙니다.", "June 2026 Sadang archive. These files describe the recorded example only. They do not validate the current address, rainfall or flood predictions.")
      : t("Content Agents 실행 증거가 통과 상태가 아닙니다.", "The Content Agents check did not pass.")
  };
}

function metric(label: string, value: string, detail: string): string {
  return `<div class="nvidia-metric"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b><small>${escapeHtml(detail)}</small></div>`;
}

export function nvidiaEvidenceHtml(): string {
  const summary = getNvidiaEvidenceSummary();
  const gateText = `${summary.passedGateCount}/${summary.totalGateCount} gates`;
  return `
    <div class="nvidia-card-head">
      <div>
        <span class="nvidia-kicker">Archived Sadang 317-6 evidence</span>
        <b>${t("사당 보관 결과", "Saved scene")} · ovrtx RTX frame + Warp/CUDA flood + Content Agents/SimReady</b>
      </div>
      <span class="nvidia-status ${summary.acceptanceStatus === "passed" ? "passed" : "warn"}">${escapeHtml(summary.acceptanceStatus)} · ${escapeHtml(gateText)}</span>
    </div>
    <p class="nvidia-caveat">${escapeHtml(summary.caveat)}</p>
    <div class="nvidia-visual-pickers" aria-label="${t("NVIDIA 실제 결과 이미지 선택", "Select an archived NVIDIA image")}">
      ${getNvidiaVisualArtifacts()
        .map(
          (artifact, index) => `
            <button class="nvidia-visual-button${index === 0 ? " active" : ""}" type="button" data-nvidia-visual="${artifact.id}">
              <img src="${escapeHtml(artifact.imageUrl)}" alt="${escapeHtml(artifact.title)}" loading="lazy" />
              <span><b>${escapeHtml(artifact.title)}</b><small>${escapeHtml(artifact.product)}</small></span>
            </button>
          `
        )
        .join("")}
    </div>
    <div class="nvidia-metrics">
      ${metric("OpenUSD stage", summary.stageOpenUsd, `${summary.stageMeshCount} meshes · ${summary.stageCollisionMeshCount} collision meshes`)}
      ${metric("RTX/stream", summary.ovrtxStage, "ovrtx first frame + ovstream WebRTC browser frame passed")}
      ${metric("Warp/CUDA flood", "passed", summary.warpEvidence.replace(/^status=passed,?\s*/i, ""))}
      ${metric("Material Agent", `${summary.materialPredictions} VLM preds`, `${summary.materialRenderedImages} rendered views · ${summary.materialAppliedCount} materials`)}
      ${metric("Physics Agent", `${summary.physicsRenderedImages} views`, `session ${summary.physicsSessionId.slice(0, 8)}… · classified: ${summary.physicsIdentification}`)}
      ${metric("SimReady", "validator passed", summary.simReadyStage)}
    </div>
    <details class="nvidia-details">
      <summary>${t("증거/주의사항 보기", "Evidence and limitations")}</summary>
      <ul>
        <li>Material session: <code>${escapeHtml(summary.materialSessionId)}</code></li>
        <li>Physics session: <code>${escapeHtml(summary.physicsSessionId)}</code></li>
        <li>ovstream: ${escapeHtml(summary.ovstreamEvidence)}</li>
        <li>browser video: ${escapeHtml(summary.browserEvidence)}</li>
        <li>${t("Physics Agent가 이 부지를 잘못 분류했습니다", "Physics Agent misclassified this site")} · “${escapeHtml(summary.physicsIdentification)}”. ${t("별도 검증이 필요합니다.", "Independent validation is required.")}</li>
      </ul>
    </details>
  `;
}
