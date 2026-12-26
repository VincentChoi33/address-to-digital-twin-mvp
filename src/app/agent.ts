import { t, samplePrompt } from "./language";
import { isSadangSample } from "../core/address";
import { buildPreviewTwin } from "../core/previewTwin";
import type { SourceManifest, TwinProject } from "../types/twin";

export interface AgentMessage {
  role: "user" | "agent";
  text: string;
}

export interface AgentStep {
  label: string;
  status: "done" | "warning" | "next";
  detail: string;
}

export interface AgentOutputLink {
  label: string;
  href: string;
  kind: "preview" | "manifest" | "qa" | "data";
}

export interface AgentRun {
  query: string;
  recognizedAddress: string;
  intent: "preview" | "official_required";
  confidence: "low" | "medium" | "high";
  model?: {
    provider: "local-rule-agent" | "ollama";
    name: string;
    available: boolean;
  };
  messages: AgentMessage[];
  steps: AgentStep[];
  outputLinks: AgentOutputLink[];
  twin?: TwinProject;
  manifest?: SourceManifest;
}


function inferIntent(query: string): AgentRun["intent"] {
  return /공식|정밀|측량|법적|pnu|건축물대장|필지|실측/i.test(query) ? "official_required" : "preview";
}

function geocodingDisplay(provider: string): string {
  if (provider === "vworld") return t("VWorld 연결", "VWorld available");
  if (provider === "nominatim") return t("Nominatim 참고", "Nominatim reference");
  return t("공식 GIS 미연결", "No official GIS connection");
}

/**
 * Deterministic offline agent. The curated Sadang sample answers Sadang
 * queries; every other Korean address gets a client-generated preview twin
 * (deterministic fallback coordinate + procedural massing) so the full
 * twin → flood-simulation flow works for arbitrary input without any keys.
 */
export function runLocalAddressAgent(
  query: string,
  sampleTwin: TwinProject,
  sampleManifest: SourceManifest
): AgentRun {
  const cleanQuery = query.trim() || samplePrompt();
  const isSadang = isSadangSample(cleanQuery);
  const intent = inferIntent(cleanQuery);

  const { twin, manifest } = isSadang
    ? { twin: sampleTwin, manifest: sampleManifest }
    : buildPreviewTwin(cleanQuery);

  const recognizedAddress = isSadang
    ? `${twin.addresses.parcel_address} / ${twin.addresses.road_address_candidate}`
    : twin.addresses.parcel_address;
  const confidence = manifest.geocoding.confidence;

  const messages: AgentMessage[] = [
    { role: "user", text: cleanQuery },
    {
      role: "agent",
      text: isSadang
        ? t("주소 후보를 사당동 317-6 / 사당로20가길 39로 정리했습니다. 큐레이션된 사당 샘플 트윈을 로드합니다.", "Loaded the saved Sadang sample at 317-6 Sadang-dong, Seoul.")
        : t("공식 API 키 없이 결정적 프리뷰 좌표와 절차적 매스로 즉시 트윈을 생성했습니다. 정확한 좌표·필지·건물 형상은 VWorld/Juso/PNU 검증이 필요합니다.", "The location and building shapes are approximate. Verify them against official records before using them outside this demo.")
    },
    {
      role: "agent",
      text:
        intent === "official_required"
          ? t("정밀/공식 산출 요청으로 감지했습니다. preview와 official-required 항목을 분리해서 표시합니다.", "This request needs verified data. The preview alone cannot supply official measurements.")
          : t("빠른 프리뷰 요청으로 감지했습니다. WebGL을 지원하는 환경에서는 생성된 트윈 위에서 시연용 침수 시뮬레이션을 실행할 수 있습니다.", "Choose a rain preset to try the illustrative simulation on a WebGL-capable browser.")
    }
  ];

  const steps: AgentStep[] = [
    {
      label: t("1. 주소 의도 해석", "1. Interpret the address"),
      status: "done",
      detail: isSadang ? t("사당 샘플 주소로 매칭", "Matched the saved Sadang scene") : t("주소 후보 보존 + 오프라인 프리뷰 경로 선택", "Kept your input and selected the offline preview")
    },
    {
      label: t("2. 좌표 후보 선택", "2. Select coordinates"),
      status: confidence === "low" ? "warning" : "done",
      detail: `${t("공간 데이터", "Source")} ${isSadang ? t("사당 보관 샘플 (VWorld)", "Saved Sadang sample (VWorld)") : geocodingDisplay(manifest.geocoding.provider)} / confidence ${confidence}`
    },
    {
      label: t("3. 프리뷰 geometry 생성", "3. Build the preview"),
      status: "done",
      detail: t("대상 건물, 주변 매스, 도로 힌트, 필지 경계 추정", "Prepare buildings, roads and parcel outlines for the scene.")
    },
    {
      label: t("4. 침수 시뮬 격자 구성", "4. Prepare the simulation grid"),
      status: "next",
      detail: t("WebGL 지원 시 지형·건물 데이터를 GPU 수문 격자로 구성 (시연용)", "WebGL uses terrain and buildings to construct the water grid.")
    },
    {
      label: t("5. 공식 데이터 업그레이드", "5. Verify with official data"),
      status: "next",
      detail: t("VWorld/Juso/PNU/건물통합정보 연결 후 official geometry로 교체", "Cross-check parcel identifiers and official building geometry.")
    }
  ];

  return {
    query: cleanQuery,
    recognizedAddress,
    intent,
    confidence,
    model: {
      provider: "local-rule-agent",
      name: "deterministic-preview-agent",
      available: true
    },
    messages,
    steps,
    outputLinks: [],
    twin,
    manifest
  };
}
