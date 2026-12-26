import { t, updateLabels } from "./language";
import { escapeHtml } from "../lib/html";
import { getNvidiaVisualArtifacts, nvidiaEvidenceHtml } from "./nvidiaEvidence";
import type { SourceManifest, TwinProject } from "../types/twin";

export interface UiControls {
  stormShortcut: HTMLButtonElement;
  languageToggle: HTMLButtonElement;
  sceneHost: HTMLElement;
  webglFallback: HTMLElement;
  promptInput: HTMLTextAreaElement;
  runButton: HTMLButtonElement;
  agentTranscript: HTMLElement;
  agentSteps: HTMLElement;
  agentOutputs: HTMLElement;
  sourceStatus: HTMLElement;
  modelStatus: HTMLElement;
  parcelAddress: HTMLElement;
  roadAddress: HTMLElement;
  buildingName: HTMLElement;
  coordinates: HTMLElement;
  confidence: HTMLElement;
  layerRows: HTMLElement;
  warningBanner: HTMLElement;
  floodAlert: HTMLElement;
  readinessPill: HTMLElement;
  readinessDetail: HTMLElement;
  stageAddress: HTMLElement;
  scenarioNarrative: HTMLElement;
  riskCard: HTMLElement;
  riskLevel: HTMLElement;
  riskReason: HTMLElement;
  riskBar: HTMLElement;

  orbitButton: HTMLButtonElement;
  topButton: HTMLButtonElement;
  buildingsButton: HTMLButtonElement;
  shadowButton: HTMLButtonElement;

  statVolume: HTMLElement;
  statFlooded: HTMLElement;
  statMaxDepth: HTMLElement;
  statNetwork: HTMLElement;
  statBackflow: HTMLElement;

  rainSlider: HTMLInputElement;
  rainLabel: HTMLElement;
  scenarioButtons: HTMLButtonElement[];
  dryButton: HTMLButtonElement;

  inspectTitle: HTMLElement;
  inspectGround: HTMLElement;
  inspectDepth: HTMLElement;
  inspectBuilding: HTMLElement;

  gaugeNetworkValue: HTMLElement;
  gaugeNetworkBar: HTMLElement;
  chartCanvas: HTMLCanvasElement;
  logFeed: HTMLElement;
  basemapAttribution: HTMLElement;
  soundToggle: HTMLButtonElement;

  nvidiaResultViewer: HTMLElement;
  nvidiaResultTitle: HTMLElement;
  nvidiaResultProduct: HTMLElement;
  nvidiaResultStatus: HTMLElement;
  nvidiaStaticFrame: HTMLElement;
  nvidiaLiveFrame: HTMLIFrameElement;
  nvidiaLiveButton: HTMLButtonElement;
  nvidiaLiveOpenLink: HTMLAnchorElement;
  nvidiaResultImage: HTMLImageElement;
  nvidiaResultWarpOverlay: HTMLImageElement;
  nvidiaResultLayerNote: HTMLElement;
  nvidiaResultCaption: HTMLElement;
  nvidiaResultEvidence: HTMLElement;
  nvidiaResultSource: HTMLElement;
  nvidiaResultClose: HTMLButtonElement;
  nvidiaVisualButtons: HTMLButtonElement[];
}

export function confidenceLabel(value: string): string {
  if (value === "high") return t("높음", "High");
  if (value === "medium") return t("중간", "Medium");
  return t("낮음", "Low");
}

export function geocodingStatus(provider: string): string {
  if (provider === "vworld") return t("공간 데이터: VWorld 연결", "Source · VWorld");
  if (provider === "nominatim") return t("공간 데이터: Nominatim 참고", "Source · Nominatim");
  return t("공간 데이터: 공식 GIS 미연결", "Approximate location");
}

export function coordinateText(twin: TwinProject): string {
  return `${twin.center.lat.toFixed(5)}, ${twin.center.lon.toFixed(5)}`;
}

function confidenceWeight(value: string | undefined): number {
  if (value === "high") return 1;
  if (value === "medium") return 0.62;
  return 0.26;
}

export interface DataReadinessSummary {
  score: number;
  label: string;
  tone: "ready" | "mixed" | "preview";
  detail: string;
}

export function dataReadinessSummary(manifest: SourceManifest): DataReadinessSummary {
  const layers = manifest.layers;
  if (layers.length === 0) {
    return {
      score: 0,
      label: t("레이어 없음", "No layers"),
      tone: "preview",
      detail: t("검증 가능한 레이어가 아직 없습니다.", "No layers are available to inspect.")
    };
  }

  const counts = { high: 0, medium: 0, low: 0 };
  let total = 0;
  for (const layer of layers) {
    const confidence = layer.confidence ?? "low";
    if (confidence === "high") counts.high += 1;
    else if (confidence === "medium") counts.medium += 1;
    else counts.low += 1;
    total += confidenceWeight(confidence);
  }

  const score = Math.round((total / layers.length) * 100);
  if (score >= 78) {
    return {
      score,
      label: t("검증 우수", "High confidence"),
      tone: "ready",
      detail: t(`${counts.high}개 high · ${counts.medium}개 medium · ${counts.low}개 low`, `High ${counts.high} · Medium ${counts.medium} · Low ${counts.low}`)
    };
  }
  if (score >= 52) {
    return {
      score,
      label: t("검증 혼합", "Mixed confidence"),
      tone: "mixed",
      detail: t(`${counts.high}개 high · ${counts.medium}개 medium · ${counts.low}개 low — 공식/프리뷰 레이어를 구분해 보세요.`, `High ${counts.high} · Medium ${counts.medium} · Low ${counts.low}. Check each layer source.`)
    };
  }
  return {
    score,
    label: t("프리뷰 주의", "Preview only"),
    tone: "preview",
    detail: t(`${counts.low}개 low-confidence 레이어 포함 — 공식 데이터 연결 전 의사결정 금지.`, `${counts.low} low-confidence layers. Verify the data before making decisions.`)
  };
}

export function layerRows(manifest: SourceManifest): string {
  return manifest.layers
    .map(
      (layer) => `
        <div class="layer-row">
          <span>${escapeHtml(layer.name)}<small>${escapeHtml(layer.source)}</small></span>
          <b class="confidence ${layer.confidence ?? "low"}">${confidenceLabel(layer.confidence ?? "low")}</b>
        </div>
      `
    )
    .join("");
}

export function rainLabelText(value: number): string {
  if (value > 120) return t(`🚨 극한 폭우 (${value}mm/h)`, `Cloudburst · ${value} mm/h`);
  if (value > 60) return t(`🌧️ 집중호우 (${value}mm/h)`, `Heavy · ${value} mm/h`);
  if (value > 0) return t(`🌦️ 약한 강우 (${value}mm/h)`, `Light · ${value} mm/h`);
  return t("맑음 (0mm/h)", "Dry · 0 mm/h");
}

export interface ScenarioSpec {
  id: string;
  label: string;
  description: string;
}

export function scenarios(): ScenarioSpec[] {
  return [
    { id: "clear", label: t("기본 (Clear)", "Clear"), description: t("강우 0, 지표 건조", "Reset rain and surface water") },
    { id: "heavy", label: t("집중호우 80mm/h", "Heavy · 80 mm/h"), description: t("장마철 강한 비", "Heavy rain") },
    { id: "cloudburst", label: t("극한폭우 140mm/h", "Cloudburst · 140 mm/h"), description: t("2022 강남형 집중호우", "Intense rain stress test") },
    { id: "tunnel", label: t("대심도 배수터널", "Drainage tunnel"), description: t("관거 용량 6배", "Six times the drainage capacity") }
  ];
}

export function scenarioNarrativeText(id: string, rainMmPerHour: number): string {
  if (id === "clear") return t("현재는 기준 상태입니다. 지표수를 리셋하고 데이터 신뢰도와 주소 판정을 먼저 확인하세요.", "Choose Cloudburst to add rain. Watch the water depth and drain load change.");
  if (id === "heavy") return t("80mm/h 집중호우: 도로 저점과 배수구 주변의 초기 체수 여부를 관찰합니다.", "Watch low streets and drains for pooling at 80 mm/h.");
  if (id === "cloudburst") return t("140mm/h 극한폭우: 관거 포화와 맨홀 역류가 발생하는지 확인하는 스트레스 테스트입니다.", "Watch the drainage load and check for backflow at 140 mm/h.");
  if (id === "tunnel") return t("배수터널 가정: 관거 용량을 크게 늘렸을 때 침수 면적과 부하가 얼마나 줄어드는지 비교합니다.", "Compare the same rain with six times the drainage capacity.");
  if (rainMmPerHour > 0) return t(`${rainMmPerHour}mm/h 사용자 강우: 수동 조정 상태입니다. 공식 설계강우와 비교해 해석하세요.`, `Manual rain · ${rainMmPerHour} mm/h. Illustrative simulation only.`);
  return t("시나리오를 선택하거나 강우량을 조정하면 이곳에 해석 포인트가 표시됩니다.", "Choose a preset or adjust the rain slider.");
}

export interface FloodRiskInput {
  floodedAreaM2: number;
  maxDepthM: number;
  volumeM3: number;
}

export interface FloodRiskSummary {
  level: "standby" | "watch" | "warning" | "critical";
  label: string;
  detail: string;
  percent: number;
}

export function floodRiskSummary(
  stats: FloodRiskInput | null,
  networkLoad: number,
  backflowActive: boolean
): FloodRiskSummary {
  if (!stats) {
    return {
      level: "standby",
      label: t("대기", "Waiting"),
      detail: t("시뮬레이션 통계가 들어오면 침수 위험 판정이 갱신됩니다.", "Waiting for the first simulation readings."),
      percent: 4
    };
  }

  const floodedScore = Math.min(1, stats.floodedAreaM2 / 3000);
  const depthScore = Math.min(1, stats.maxDepthM / 0.6);
  const loadScore = Math.min(1, networkLoad);
  const score = Math.max(floodedScore, depthScore, loadScore, backflowActive ? 1 : 0);
  const percent = Math.round(score * 100);

  if (backflowActive || stats.maxDepthM >= 0.5 || stats.floodedAreaM2 >= 2500) {
    return {
      level: "critical",
      label: t("위험", "Critical"),
      detail: t(`맨홀 역류 또는 깊은 침수 조건입니다. 최대 ${stats.maxDepthM.toFixed(2)}m · 침수 ${stats.floodedAreaM2.toFixed(0)}㎡.`, `Deep pooling or backflow. Peak ${stats.maxDepthM.toFixed(2)} m · ${stats.floodedAreaM2.toFixed(0)} m² flooded.`),
      percent
    };
  }
  if (networkLoad >= 0.85 || stats.maxDepthM >= 0.25 || stats.floodedAreaM2 >= 1000) {
    return {
      level: "warning",
      label: t("경계", "Warning"),
      detail: t(`배수 여유가 낮거나 도로 체수가 커지고 있습니다. 관거 부하 ${Math.round(networkLoad * 100)}%.`, `Limited drainage capacity or rising surface water. Drain load ${Math.round(networkLoad * 100)}%.`),
      percent
    };
  }
  if (stats.floodedAreaM2 >= 120 || stats.maxDepthM >= 0.08 || stats.volumeM3 >= 40) {
    return {
      level: "watch",
      label: t("주의", "Watch"),
      detail: t(`얕은 체수가 감지됩니다. 최대 ${stats.maxDepthM.toFixed(2)}m, 지표수 ${stats.volumeM3.toFixed(0)}㎥.`, `Shallow pooling. Peak ${stats.maxDepthM.toFixed(2)} m · surface volume ${stats.volumeM3.toFixed(0)} m³.`),
      percent: Math.max(18, percent)
    };
  }
  return {
    level: "standby",
    label: t("안정", "Low"),
    detail: t("현재 통계상 의미 있는 침수는 감지되지 않았습니다.", "No significant pooling in the current simulation."),
    percent: Math.max(6, percent)
  };
}

function missionSteps(): string {
  const steps = [
    ["01", t("주소 해석", "Interpret the address"), t("Juso/VWorld가 없으면 결정적 프리뷰 좌표로 즉시 진행", "Use approximate coordinates if official data is unavailable.")],
    ["02", t("레이어 신뢰도", "Layer confidence"), t("공식·OSM·절차적 fallback을 분리 표시", "Separate official, OSM and generated layers.")],
    ["03", t("트윈 생성", "Build the scene"), t("건물/도로/지형을 시뮬레이션 도메인에 배치", "Place buildings, roads and terrain on the grid.")],
    ["04", t("강우 시나리오", "Try a storm"), t("관거 포화와 맨홀 역류를 라이브 통계로 추적", "Watch the drain load and backflow.")],
    ["05", t("NVIDIA 산출물", "Archived evidence"), t("OpenUSD·ovrtx·Warp·Content Agents·SimReady 증거 표시", "Inspect saved OpenUSD and NVIDIA checks.")]
  ];
  return steps
    .map(
      ([index, title, copy]) => `
        <div class="mission-step">
          <b>${index}</b>
          <span><strong>${title}</strong><small>${copy}</small></span>
        </div>
      `
    )
    .join("");
}

export function refreshLabels(app: HTMLElement, controls: UiControls): void {
  updateLabels(app);
  app.querySelector<HTMLAnchorElement>("a.eyebrow")!.href = "./?lang=" + t("ko", "en");
  controls.languageToggle.textContent = t("EN", "한국어");
  controls.languageToggle.setAttribute("aria-label", t("Switch to English", "한국어로 전환"));
  controls.promptInput.placeholder = t("예: 서울 강남구 테헤란로 152", "Try 317-6 for the Seoul sample");
  const choices = scenarios();
  for (const button of controls.scenarioButtons) {
    const choice = choices.find(item => item.id === button.dataset.scenario);
    if (choice) {
      button.textContent = choice.label;
      button.title = choice.description;
    }
  }
  app.querySelector<HTMLElement>(".mission-steps")!.innerHTML = missionSteps();
}

export function createUi(app: HTMLElement, twin: TwinProject, manifest: SourceManifest): UiControls {
  const readiness = dataReadinessSummary(manifest);
  const defaultNvidiaVisual = getNvidiaVisualArtifacts()[0];
  app.innerHTML = `
    <div class="app-shell">
      <header class="command-bar">
        <div class="brand-lockup">
          <div class="brand-row">
            <a class="eyebrow" href="./" data-en="← Downpour">← Downpour</a>
            <button type="button" id="languageToggle" aria-label="Switch to English">EN</button>
          </div>
          <h1 data-en="Seoul flood preview">주소 기반 침수 리스크 트윈</h1>
          <p data-en="Try a storm on the Sadang sample. Watch water depth and drain load.">사당 예시에서 비를 내리고 수심과 배수 부하를 확인하세요.</p>
        </div>
        <div class="topbar-stats" aria-label="시연용 실시간 침수 통계" data-aria-en="Live simulation statistics">
          <div class="stat"><span data-en="Water volume">지표 수량</span><b id="statVolume" class="accent">—</b></div>
          <div class="stat"><span data-en="Area &gt;10 cm">침수 면적 (&gt;10cm)</span><b id="statFlooded">—</b></div>
          <div class="stat"><span data-en="Peak depth">최대 수심</span><b id="statMaxDepth">—</b></div>
          <div class="stat"><span data-en="Drain load">관거 부하</span><b id="statNetwork">—</b></div>
          <div class="stat"><span data-en="Backflow">맨홀 역류</span><b id="statBackflow">—</b></div>
        </div>
        <div class="status-stack">
          <button type="button" id="stormShortcut" data-en="Try 140 mm/h rain">140mm/h 강우 체험</button>
          <span id="sourceStatus" class="status-pill pending">${t("공간 데이터 확인 중", "Checking sources")}</span>
          <span id="modelStatus" class="status-pill pending">${t("LLM 확인 중", "Checking model")}</span>
        </div>
      </header>

      <aside class="panel mission-panel" aria-label="주소와 시나리오 제어" data-aria-en="Address and rain controls">
        <section class="panel-section scenario-card">
          <div class="section-title" data-en="Rain scenarios">강우 시나리오</div>
          <p id="scenarioNarrative" class="scenario-narrative">${scenarioNarrativeText("clear", 0)}</p>
          <div class="rain-row">
            <span id="rainLabel">${rainLabelText(0)}</span>
            <input id="rainSlider" type="range" min="0" max="150" value="0" aria-label="강우량" data-aria-en="Rainfall" />
          </div>
          <div class="scenario-grid">
            ${scenarios().map(
              (scenario, index) =>
                `<button class="scenario-btn${index === 0 ? " active" : ""}" data-scenario="${scenario.id}" title="${escapeHtml(scenario.description)}" type="button">${escapeHtml(scenario.label)}</button>`
            ).join("")}
          </div>
          <button class="reset-btn" id="dryButton" type="button" data-en="Reset surface water">🧹 지표 건조 (Reset)</button>
        </section>

        <section class="hero-card">
          <div class="hero-card-header">
            <span id="readinessPill" class="readiness-pill ${readiness.tone}">${readiness.label} · ${readiness.score}</span>
            <span class="kbd-hint">⌘/Ctrl + Enter</span>
          </div>
          <label class="section-title" for="promptInput" data-en="Korean address or sample">분석할 주소</label>
          <div class="agent-console">
            <textarea id="promptInput" rows="3" placeholder="예: 서울 강남구 테헤란로 152 디지털 트윈 만들어줘"></textarea>
            <button id="runButton" type="button" data-en="Build preview">트윈 생성 · 분석 시작</button>
          </div>
          <p id="readinessDetail" class="readiness-detail">${escapeHtml(readiness.detail)}</p>
        </section>

        <details class="archive workflow-card">
          <summary data-en="How the preview works">작동 흐름</summary>
          <div class="mission-steps">${missionSteps()}</div>
        </details>

        <section class="panel-section">
          <div class="section-title" data-en="Address details">주소 판정</div>
          <div class="meta-grid">
            <span data-en="Parcel">지번</span><b id="parcelAddress">${escapeHtml(twin.addresses.parcel_address)}</b>
            <span data-en="Street">도로명</span><b id="roadAddress">${escapeHtml(twin.addresses.road_address_candidate)}</b>
            <span data-en="Building">건물명</span><b id="buildingName">${escapeHtml(twin.addresses.building_name_candidate)}</b>
            <span data-en="Coordinates">좌표</span><b id="coordinates">${coordinateText(twin)}</b>
            <span data-en="Confidence">좌표 신뢰도</span><b id="confidence">${confidenceLabel(twin.geocoding.confidence)}</b>
          </div>
        </section>


        <section class="panel-section">
          <div class="section-title" data-en="View controls">뷰 컨트롤</div>
          <div class="control-grid">
            <button id="orbitButton" class="active" type="button" data-en="Orbit">궤도 보기</button>
            <button id="topButton" type="button" data-en="Top view">정사 상단</button>
            <button id="buildingsButton" class="active" type="button" data-en="Buildings">건물</button>
            <button id="shadowButton" class="active" type="button" data-en="Shadows">그림자</button>
          </div>
        </section>
      </aside>

      <main class="stage" aria-label="디지털 트윈 미리보기" data-aria-en="Digital twin preview">
        <div id="sceneHost" class="scene-host"></div>
        <div id="webglFallback" class="webgl-fallback" hidden>
          <b data-en="3D preview unavailable">3D 미리보기를 사용할 수 없습니다</b>
          <p data-en="WebGL is unavailable. You can still check an address and download the scene data and QA report.">이 브라우저/환경에서 WebGL 컨텍스트를 만들 수 없습니다. 하드웨어 가속을 켜거나 다른 브라우저에서 열어 주세요.
          주소 분석과 산출물(트윈 JSON·QA 리포트) 생성은 계속 사용할 수 있습니다.</p>
        </div>
        <div id="floodAlert" class="stage-alert" hidden data-en="Simulation · flooding and backflow">🚨 도로 침수 진행 — 맨홀 역류 발생 🚨</div>
        <div class="stage-hud">
          <span data-en="Current scene">현재 분석 주소</span>
          <b id="stageAddress">${escapeHtml(twin.addresses.parcel_address)}</b>
          <small data-en="Accelerated rain for illustration only. This is not a flood forecast.">현재 주소·강우는 로컬 Three.js 시연용 미리보기이며, 공식 침수 예측이 아닙니다.</small>
        </div>
        <div class="legend">
          <div><span class="chip target"></span><span data-en="Target building">대상 건물</span></div>
          <div><span class="chip context"></span><span data-en="Context buildings">실측/주변 건물</span></div>
          <div><span class="chip drain"></span><span data-en="Drains">빗물받이</span></div>
          <div><span class="chip water"></span><span data-en="Water depth">침수 깊이</span></div>
        </div>
        <div class="orientation-overlay" aria-label="지도 방향 기준" data-aria-en="Map orientation">
          <b data-en="Map orientation">지도 기준</b>
          <span><strong>N</strong><span data-en=" = local +Z · north"> = 로컬 +Z · 위성 타일 북쪽</span></span>
          <span><strong>E</strong><span data-en=" = local +X · east"> = 로컬 +X · 경도 증가</span></span>
          <small data-en="Parcel coordinates anchor the imagery.">WFS/필지 좌표가 정렬 기준, 위성은 드레이프 텍스처</small>
        </div>
        <div id="warningBanner" class="stage-warning">${t("트윈을 생성하는 중입니다…", "Building the preview…")}</div>
        <div id="nvidiaResultViewer" class="nvidia-result-viewer" aria-label="사당 317-6 NVIDIA 보관 결과 뷰어" data-aria-en="Archived Sadang results">
          <div class="nvidia-result-top">
            <div>
              <span id="nvidiaResultProduct">${escapeHtml(defaultNvidiaVisual.product)}</span>
              <b id="nvidiaResultTitle">${escapeHtml(defaultNvidiaVisual.title)}</b>
            </div>
            <span id="nvidiaResultStatus" class="nvidia-result-status">ARCHIVED · ${escapeHtml(defaultNvidiaVisual.status)}</span>
            <button id="nvidiaLiveButton" type="button" data-en="Open live stream">Live ovstream 조작</button>
            <a id="nvidiaLiveOpenLink" class="nvidia-result-link" href="#" target="_blank" rel="noreferrer" data-en="New tab">새 탭</a>
            <button id="nvidiaResultClose" type="button" data-en="Back to preview">현재 주소 미리보기</button>
          </div>
          <div id="nvidiaStaticFrame" class="nvidia-result-frame">
            <img id="nvidiaResultImage" src="${escapeHtml(defaultNvidiaVisual.imageUrl)}" alt="${escapeHtml(defaultNvidiaVisual.title)}" />
            <img id="nvidiaResultWarpOverlay" class="nvidia-warp-overlay" src="${escapeHtml(defaultNvidiaVisual.warpOverlayUrl ?? "")}" alt="NVIDIA Warp/CUDA flood depth overlay" />
            <div class="nvidia-fusion-badge">
              <b>Archived Sadang 317-6</b>
              <span id="nvidiaResultLayerNote">RTX frame + Warp depth + Content Agents material/physics + SimReady validator</span>
            </div>
          </div>
          <iframe id="nvidiaLiveFrame" class="nvidia-live-frame" title="NVIDIA ovstream live interactive viewer" hidden></iframe>
          <div class="nvidia-result-copy">
            <p id="nvidiaResultCaption">${escapeHtml(defaultNvidiaVisual.caption)}</p>
            <small id="nvidiaResultEvidence">${escapeHtml(defaultNvidiaVisual.evidence)}</small>
            <code id="nvidiaResultSource">${escapeHtml(defaultNvidiaVisual.sourcePath)}</code>
          </div>
        </div>
      </main>

      <aside class="panel intelligence-panel" aria-label="위험도와 산출물" data-aria-en="Simulation results and downloads">
        <section id="riskCard" class="risk-card standby">
          <div class="risk-card-top">
            <span class="section-title" data-en="Simulated conditions">침수 위험 판정</span>
            <b id="riskLevel">${t("대기", "Waiting")}</b>
          </div>
          <p id="riskReason">${t("시뮬레이션 통계가 들어오면 침수 위험 판정이 갱신됩니다.", "Waiting for simulation readings.")}</p>
          <div class="risk-meter"><div id="riskBar"></div></div>
        </section>

        <section class="panel-section output-card">
          <div class="section-title" data-en="Downloads">검토 산출물</div>
          <div id="agentOutputs" class="agent-outputs"></div>
        </section>

        <details class="archive" id="archivePanel">
          <summary data-en="Archived NVIDIA results · June 2026">사당 NVIDIA 보관 증거 (2026-06)</summary>
          <div class="panel-section nvidia-card">${nvidiaEvidenceHtml()}</div>
        </details>

        <section class="panel-section">
          <div class="section-title" data-en="Selected point">선택 지점</div>
          <div class="info-card">
            <div class="info-title" id="inspectTitle">${t("씬을 클릭해 지점을 검사하세요", "Select a point in the scene")}</div>
            <div class="info-row"><span data-en="Ground elevation">지반 표고</span><span id="inspectGround">-</span></div>
            <div class="info-row"><span data-en="Water depth">침수 수심</span><span id="inspectDepth" class="accent">-</span></div>
            <div class="info-row"><span data-en="Buildings">건물</span><span id="inspectBuilding">-</span></div>
          </div>
        </section>

        <section class="panel-section">
          <div class="section-title" data-en="Layer confidence">레이어 신뢰도</div>
          <div id="layerRows" class="layer-list">${layerRows(manifest)}</div>
        </section>


        <section class="panel-section trace-card">
          <div class="section-title" data-en="Analysis steps">분석 추적</div>
          <div id="agentTranscript" class="agent-transcript" aria-live="polite"></div>
          <div id="agentSteps" class="agent-steps"></div>
        </section>

        <section class="panel-section">
          <div class="section-title" data-en="Drain load">하수 관거 부하</div>
          <div class="info-card gauges">
            <div>
              <div class="info-row"><span data-en="Capacity used">네트워크 용량 대비</span><span id="gaugeNetworkValue">—</span></div>
              <div class="gauge-track"><div class="gauge-bar" id="gaugeNetworkBar"></div></div>
            </div>
          </div>
        </section>

        <section class="panel-section">
          <div class="section-title" data-en="Water over time">실시간 하이드로그래프</div>
          <div class="chart-box"><canvas id="chartCanvas"></canvas></div>
        </section>

        <section class="panel-section">
          <div class="section-title" data-en="Event log">모니터 로그</div>
          <div class="log-feed" id="logFeed">
            <div class="log-item info" data-en="Preparing the simulation…">시뮬레이터 준비 중…</div>
          </div>
        </section>

        <section class="panel-section data-source-card">
          <div class="section-title" data-en="Sources and settings">데이터 출처 · 설정</div>
          <p class="attribution" id="basemapAttribution"></p>
          <p class="attribution" data-en="Terrain · AWS Terrain Tiles. Buildings and roads · VWorld WFS / OSM or generated data. Water · accelerated shallow-water model.">지형: AWS Terrain Tiles (terrarium) · 건물/도로: VWorld WFS / OSM · 물: GPU shallow-water (시연용 가속)</p>
          <button id="soundToggle" class="scenario-btn" type="button">${t("🔊 사운드 켜짐", "Sound on")}</button>
        </section>
      </aside>
    </div>
  `;

  const query = <T extends HTMLElement>(selector: string): T => {
    const element = app.querySelector<T>(selector);
    if (!element) throw new Error(`Missing UI element: ${selector}`);
    return element;
  };

  return {
    stormShortcut: query("#stormShortcut"),
    languageToggle: query("#languageToggle"),
    sceneHost: query("#sceneHost"),
    webglFallback: query("#webglFallback"),
    promptInput: query("#promptInput"),
    runButton: query("#runButton"),
    agentTranscript: query("#agentTranscript"),
    agentSteps: query("#agentSteps"),
    agentOutputs: query("#agentOutputs"),
    sourceStatus: query("#sourceStatus"),
    modelStatus: query("#modelStatus"),
    parcelAddress: query("#parcelAddress"),
    roadAddress: query("#roadAddress"),
    buildingName: query("#buildingName"),
    coordinates: query("#coordinates"),
    confidence: query("#confidence"),
    layerRows: query("#layerRows"),
    warningBanner: query("#warningBanner"),
    floodAlert: query("#floodAlert"),
    readinessPill: query("#readinessPill"),
    readinessDetail: query("#readinessDetail"),
    stageAddress: query("#stageAddress"),
    scenarioNarrative: query("#scenarioNarrative"),
    riskCard: query("#riskCard"),
    riskLevel: query("#riskLevel"),
    riskReason: query("#riskReason"),
    riskBar: query("#riskBar"),
    orbitButton: query("#orbitButton"),
    topButton: query("#topButton"),
    buildingsButton: query("#buildingsButton"),
    shadowButton: query("#shadowButton"),
    statVolume: query("#statVolume"),
    statFlooded: query("#statFlooded"),
    statMaxDepth: query("#statMaxDepth"),
    statNetwork: query("#statNetwork"),
    statBackflow: query("#statBackflow"),
    rainSlider: query("#rainSlider"),
    rainLabel: query("#rainLabel"),
    scenarioButtons: Array.from(app.querySelectorAll<HTMLButtonElement>("[data-scenario]")),
    dryButton: query("#dryButton"),
    inspectTitle: query("#inspectTitle"),
    inspectGround: query("#inspectGround"),
    inspectDepth: query("#inspectDepth"),
    inspectBuilding: query("#inspectBuilding"),
    gaugeNetworkValue: query("#gaugeNetworkValue"),
    gaugeNetworkBar: query("#gaugeNetworkBar"),
    chartCanvas: query("#chartCanvas"),
    logFeed: query("#logFeed"),
    basemapAttribution: query("#basemapAttribution"),
    soundToggle: query("#soundToggle"),
    nvidiaResultViewer: query("#nvidiaResultViewer"),
    nvidiaResultTitle: query("#nvidiaResultTitle"),
    nvidiaResultProduct: query("#nvidiaResultProduct"),
    nvidiaResultStatus: query("#nvidiaResultStatus"),
    nvidiaStaticFrame: query("#nvidiaStaticFrame"),
    nvidiaLiveFrame: query("#nvidiaLiveFrame"),
    nvidiaLiveButton: query("#nvidiaLiveButton"),
    nvidiaLiveOpenLink: query("#nvidiaLiveOpenLink"),
    nvidiaResultImage: query("#nvidiaResultImage"),
    nvidiaResultWarpOverlay: query("#nvidiaResultWarpOverlay"),
    nvidiaResultLayerNote: query("#nvidiaResultLayerNote"),
    nvidiaResultCaption: query("#nvidiaResultCaption"),
    nvidiaResultEvidence: query("#nvidiaResultEvidence"),
    nvidiaResultSource: query("#nvidiaResultSource"),
    nvidiaResultClose: query("#nvidiaResultClose"),
    nvidiaVisualButtons: Array.from(app.querySelectorAll<HTMLButtonElement>("[data-nvidia-visual]"))
  };
}
