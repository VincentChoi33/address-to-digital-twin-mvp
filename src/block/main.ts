import sadang from "../samples/sadang_317_6/twin.json";
import sources from "../samples/sadang_317_6/source_manifest.json";
import { currentLanguage, initLanguage, t, toggleLanguage } from "../app/language";
import { buildPreviewTwin } from "../core/previewTwin";
import { isSadangSample } from "../core/address";
import { generateQaReport } from "../core/qa";
import type { SourceManifest, TwinProject } from "../types/twin";
import {
  reduction,
  layout,
  pairedCSV,
  cellCentre,
  capacity,
  STORM,
  MINUTES,
  N,
  DT,
  AREA_LEVEL,
  type Domain,
} from "./runoff";
import { planView, clamp, type Display, type Hit } from "./display";
import type { Pair } from "./solve.worker";
import { drawChart } from "./chart";

initLanguage();
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = (id: string) => $<HTMLButtonElement>(id);
const modal = (id: string) => $<HTMLDialogElement>(id);
const on = (id: string, handler: () => void) => $(id).addEventListener("click", handler);
const el = (id: string, value: string) => {
  $(id).textContent = value;
};
const rate = $<HTMLInputElement>("rate"),
  minute = $<HTMLInputElement>("minute"),
  query = $<HTMLInputElement>("query");
const host = $("viewport"),
  chart = $<HTMLCanvasElement>("chart");
const params = new URLSearchParams(location.search);
const format = (v: number, d = 1) =>
  v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const icon = (element: HTMLElement, name: string) => {
  element.style.setProperty("--icon", `url("${import.meta.env.BASE_URL}block/${name}.svg")`);
  element.setAttribute("aria-hidden", "true");
};
function label(node: HTMLElement, value: string) {
  node.title = value;
  node.setAttribute("aria-label", value);
}
function track(input: HTMLInputElement) {
  input.style.setProperty("--level", (100 * +input.value) / +input.max + "%");
}
let twin: TwinProject,
  manifest: SourceManifest,
  grid: Domain,
  pair: Pair | null = null;
let custom: number[] = [],
  saved = true,
  active: keyof Pair | "change" = "base",
  angle: "plan" | "three" = "plan";
let wantThree = true;
let view: Display | undefined,
  renderId = 0,
  worker: Worker | undefined,
  requestId = 0,
  delay = 0;
let pointer: Hit | null = null,
  placing = false,
  clock = STORM,
  animation = 0,
  unavailable = false,
  initialPlay = true;
const reloadTag = () => {
  const tag = host.querySelector(".roof-tag");
  if (tag) tag.textContent = saved ? "317-6" : t("예시", "Sample");
};
function playbackLabel() {
  label(
    ui("play"),
    animation
      ? t("일시 정지", "Pause storm")
      : clock === MINUTES
        ? t("다시 재생", "Replay storm")
        : initialPlay
          ? t("처음부터 재생", "Play storm from start")
          : t("재생", "Play storm"),
  );
  icon(ui("play").querySelector("i")!, animation ? "pause" : "play");
}
function play(stop = false) {
  if (animation || stop) {
    const wasPlaying = !!animation;
    clearInterval(animation);
    animation = 0;
    playbackLabel();
    if (wasPlaying) update();
    return;
  }
  if (!pair) return;
  if (clock === MINUTES || initialPlay) clock = 0;
  initialPlay = false;
  animation = window.setInterval(() => {
    clock++;
    update();
    if (clock >= MINUTES) play(true);
  }, 320);
  update();
  playbackLabel();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) play(true);
});

function inletLabel(n: number) {
  return t(`배수구 ${n}개`, `${n} inlets`);
}
function labels() {
  const a = inletLabel(grid.inlets.length),
    b = inletLabel(grid.inlets.length + grid.extra.length + custom.length);
  el("baseLabel", a);
  el("expandedLabel", b);
  el("keyBase", a);
  el("keyExtra", b);
  $("undo").hidden = custom.length === 0;
  $("add").querySelector("span")!.textContent = placing
    ? t("추가 취소", "Cancel placement")
    : t("배수구 추가", "Place an inlet");
  $("add").setAttribute("aria-pressed", String(placing));
  ui("add").disabled = (custom.length >= 8 && !placing) || !pair;
  $("modeHint").hidden = !placing;
  el("modeHint", t("빈 지면을 선택해 배수구를 추가하세요.", "Select open ground to add an inlet."));
  el(
    "pickHint",
    unavailable
      ? t("3D 미지원 · 평면에서 같은 계산 결과를 확인하세요.", "3D unavailable · Same model in plan view.")
      : angle === "three"
        ? t("드래그로 회전 · 지면이나 건물을 선택하세요.", "Drag to orbit · Pick the ground or a building.")
        : t("지면이나 건물을 선택하세요.", "Pick the ground or a building."),
  );
  document
    .querySelectorAll<HTMLElement>("[data-layout]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.layout === active)));
  ui("three").setAttribute("aria-pressed", String(angle === "three"));
  ui("plan").setAttribute("aria-pressed", String(angle === "plan"));
  ui("three").disabled = unavailable || !pair;
  ui("plan").disabled = !pair;
  $("extraKey").hidden = active === "base";
  el("address", saved ? t("서울 동작구 사당동 317-6", "317-6 Sadang-dong, Seoul") : twin.input.raw_query);
  el("sceneName", saved ? t("사당동", "Sadang-dong") : t("예시 건물 모형", "Illustrative block"));
  el(
    "context",
    saved
      ? t("저장된 건물 · 가상 지형", "Saved footprints · Modelled ground")
      : t("합성 건물 · 100 × 100 m", "Generated geometry · 100 × 100 m"),
  );
  const change = active === "change";
  document.body.classList.toggle("show-change", change);
  el(
    "metricName",
    change ? t("추가로 제거한 물", "Extra water removed") : t("지표에 남은 물", "Surface water"),
  );
  el("peakLabel", change ? t("최대 지점 감소량", "Largest local drop") : t("최대 수심", "Max depth"));
  el("areaLabel", change ? t("5 cm 미만으로 감소", "Now below 5 cm") : t("수심 5cm 이상", "Area ≥ 5 cm"));
  el("outLabel", change ? t("총 배수량", "Total drained") : t("배수량", "Drained"));
  el("depthName", change ? t("감소량", "Depth drop") : t("수심", "Depth"));
  $("ticks").innerHTML = change
    ? "<b>0</b><b>3</b><b>6</b><b>9+ cm</b>"
    : "<b>0</b><b>10</b><b>20</b><b>30+ cm</b>";
  reloadTag();
  playbackLabel();
}

function localize() {
  const lang = currentLanguage();
  document.documentElement.lang = lang;
  document.title = t("Downpour · 배수구 비교", "Downpour · Drainage comparison");
  document.querySelectorAll<HTMLElement>("[data-ko]").forEach((n) => {
    n.dataset.en ??= n.textContent || "";
    n.textContent = t(n.dataset.ko!, n.dataset.en);
  });
  document
    .querySelectorAll<HTMLElement>("[data-tip]")
    .forEach((n) => label(n, t(n.dataset.label!, n.dataset.tip!)));
  document.querySelectorAll<HTMLElement>("i[data-icon]").forEach((n) => icon(n, n.dataset.icon!));
  el("language", t("English", "한국어"));
  $<HTMLAnchorElement>("studio").href = "studio.html?lang=" + lang;
  $<HTMLAnchorElement>("returnToStreet").href = "./?lang=" + lang;
  label(
    host,
    t(
      "건물 모형. 방향키로 지면을 고르고 Enter로 확인하세요.",
      "Block model. Move with the arrow keys and inspect with Enter.",
    ),
  );
  labels();
  update();
}
function report(hit: Hit) {
  if (!pair) return;
  const building = hit.building !== undefined ? grid.buildings[hit.building] : undefined;
  if (building) {
    const kind =
      building.role === "target"
        ? t("대상 건물", "Selected address")
        : t("주변 건물", "Neighbouring building");
    notice(`${kind} · ${format(building.height_m)} m · ${t("모형 높이", "model height")}`);
  } else if (grid.blocked[hit.cell])
    notice(t("건물 내부는 물 계산에서 제외됩니다.", "Building cells are excluded."));
  else {
    const a = pair.base.frames[clock].depth[hit.cell],
      b = pair.expanded.frames[clock].depth[hit.cell];
    const pos = cellCentre(hit.cell);
    notice(
      `${t("지점", "Cell")} (${pos.x}, ${pos.z}) · ${t("기본", "Base")} ${format(a * 100)} cm · ${t("추가", "Added")} ${format(b * 100)} cm`,
    );
  }
}
function notice(text: string) {
  el("observation", text);
  $("inspect").hidden = false;
}
function hide() {
  pointer = null;
  $("inspect").hidden = true;
}
function pick(hit: Hit) {
  if (!pair) return;
  hide();
  if (!placing) {
    pointer = hit;
    report(hit);
    return;
  }
  if (hit.building !== undefined || grid.blocked[hit.cell] || hit.cell < 0 || hit.cell >= N * N) {
    notice(t("건물을 피해서 빈 지면을 선택하세요.", "Choose open ground outside a building."));
    return;
  }
  if (pair.expanded.inlets.includes(hit.cell)) {
    notice(t("이미 배수구가 있습니다.", "There is already an inlet here."));
    return;
  }
  custom.push(hit.cell);
  placing = false;
  active = "expanded";
  solve();
}
function update() {
  minute.value = String(clock);
  track(minute);
  track(rate);
  el("intensity", rate.value);
  rate.setAttribute("aria-valuetext", rate.value + " mm/h");
  document
    .querySelectorAll<HTMLElement>("[data-rate]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rate === rate.value)));
  el("clock", String(clock).padStart(2, "0") + ":00");
  el(
    "phase",
    +rate.value === 0
      ? t("건조", "Dry")
      : clock < STORM
        ? t("강우 중", "Raining")
        : clock === STORM
          ? t("강우 종료", "Rain stops")
          : t("배수 중", "Draining"),
  );
  playbackLabel();
  if (!pair) return;
  const a = pair.base.frames[clock],
    b = pair.expanded.frames[clock],
    f = active === "change" ? reduction(a, b) : pair[active].frames[clock];
  const diff = a.volume - b.volume,
    n = grid.extra.length + custom.length;
  el("volume", format(f.volume));
  el(
    "mobileStat",
    active === "change"
      ? t(`${format(f.volume)} m³ 추가 배수`, `${format(f.volume)} m³ less`)
      : t(
          `${format(f.volume)} m³ · 최대 ${format(f.peak * 100)} cm`,
          `${format(f.volume)} m³ · peak ${format(f.peak * 100)} cm`,
        ),
  );
  el(
    "difference",
    Math.abs(diff) < 0.05
      ? t("두 조건의 지표수량이 같습니다.", "Same volume in both layouts.")
      : t(
          `배수구 ${n}개 추가 시 ${format(Math.abs(diff))} m³ ${diff > 0 ? "감소" : "증가"}`,
          `${format(Math.abs(diff))} m³ ${diff > 0 ? "less" : "more"} with ${n} extra inlets`,
        ),
  );
  if (active === "change")
    el(
      "difference",
      t("청록색은 배수구 추가 후 수심 감소량입니다.", "Teal shows where the water got shallower."),
    );
  el("peak", format(f.peak * 100) + " cm");
  el("area", format(f.area, 0) + " m²");
  el("rainIn", format(f.rain) + " m³");
  el("rainOut", format(active === "change" ? b.removed : f.removed) + " m³");
  drawChart(chart, pair, clock, currentLanguage());
  view?.show(
    f,
    active === "base" ? pair.base.inlets : pair.expanded.inlets,
    placing,
    active === "change",
    animation && clock < STORM && active !== "change" ? pair.base.rate : 0,
  );
  if (pointer) report(pointer);
}

// A first plan frame depends only on the numerical worker. Keep the plan on
// screen until a WebGL renderer can take over. User input cancels stale work.
async function switchView(next: "three" | "plan") {
  const serial = ++renderId;
  wantThree = next === "three" && !unavailable;
  if (!pair) return;
  hide();
  host.setAttribute("aria-busy", "true");
  if (wantThree) {
    try {
      const { blockView } = await import("./model");
      if (serial !== renderId) return;
      const previous = view;
      view = blockView(host, grid, pick, () => {
        if (serial === renderId) {
          unavailable = true;
          void switchView("plan");
        }
      });
      previous?.destroy();
      angle = "three";
    } catch {
      if (serial !== renderId) return;
      unavailable = true;
      wantThree = false;
    }
  }
  if (!wantThree && (angle !== "plan" || !view || host.querySelectorAll("canvas").length !== 1)) {
    view?.destroy();
    host.replaceChildren();
    view = planView(host, grid, pick);
    angle = "plan";
  }
  labels();
  update();
  if (angle === "plan") host.setAttribute("aria-busy", "false");
}
function showFirstFrame() {
  angle = "plan";
  view = planView(host, grid, pick);
  labels();
  update();
  if (!wantThree || unavailable) {
    host.setAttribute("aria-busy", "false");
    return;
  }
  const serial = renderId;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (serial === renderId && wantThree && pair) void switchView("three");
    }),
  );
}
function pending(busy: boolean) {
  $("wait").hidden = !busy;
  $("retry").hidden = true;
  $("wait").querySelector("span")!.textContent = t("두 배수 조건을 계산하는 중", "Simulating both layouts");
  for (const id of ["export", "play", "undo", "add"]) ui(id).disabled = busy;
  if (busy) {
    for (const id of ["mobileStat", "volume", "peak", "area", "rainIn", "rainOut", "difference"]) el(id, "—");
    chart.getContext("2d")!.clearRect(0, 0, chart.width, chart.height);
  }
}
function solve(wait = 0) {
  const key = ++requestId;
  play(true);
  hide();
  pair = null;
  worker?.terminate();
  clearTimeout(delay);
  pending(true);
  labels();
  update();
  const failure = () => {
    if (key !== requestId) return;
    worker?.terminate();
    $("wait").querySelector("span")!.textContent = t(
      "계산을 완료하지 못했습니다.",
      "This run could not finish.",
    );
    $("retry").hidden = false;
  };
  const begin = () => {
    if (key !== requestId) return;
    try {
      worker = new Worker(new URL("./solve.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<Pair>) => {
        if (key !== requestId) return;
        pair = e.data;
        worker?.terminate();
        if (!view) showFirstFrame();
        else {
          labels();
          update();
          if (angle === "plan" && wantThree && !unavailable) void switchView("three");
        }
        pending(false);
        // Re-apply inlet limits after the busy controls are released.
        labels();
      };
      worker.onerror = failure;
      worker.onmessageerror = failure;
      worker.postMessage({ domain: grid, rate: Number(rate.value), extra: grid.extra.concat(custom) });
    } catch {
      failure();
    }
  };
  if (wait) delay = window.setTimeout(begin, wait);
  else begin();
}
function load(input: string) {
  saved = !input.trim() || isSadangSample(input);
  if (saved) {
    twin = sadang as unknown as TwinProject;
    manifest = sources as unknown as SourceManifest;
  } else ({ twin, manifest } = buildPreviewTwin(input.trim()));
  renderId++;
  view?.destroy();
  view = undefined;
  host.replaceChildren();
  host.setAttribute("aria-busy", "true");
  grid = layout(twin);
  active = "base";
  placing = false;
  custom = [];
  clock = STORM;
  initialPlay = true;
  pair = null;
  localize();
  solve();
}
function notes() {
  const orig = twin.buildings.length,
    used = grid.buildings.length;
  const geometry = saved
    ? t(
        `사당동에 저장된 VWorld 건물 윤곽 ${orig}개 중 겹침이 큰 항목을 제외해 ${used}개를 사용합니다. 주황색은 대상 건물입니다.`,
        `The saved VWorld sample has ${orig} footprints. ${used} remain after filtering substantial overlap. Orange marks the requested building.`,
      )
    : t(
        `다른 주소는 지오코딩 없이 만든 예시입니다. 100 m 범위 안에 생성 건물 ${used}개를 표시합니다.`,
        `This is a generated example. ${used} procedural buildings fit in the block. No geocoding service located this address.`,
      );
  $("modelNotes").innerHTML = t(
    `<h3>건물 출처</h3><p>${geometry} 건물 입면과 옥상은 형태를 보여주기 위한 표현입니다.</p>
    <h3>비교 조건</h3><p>100 × 100 m 지형과 배수구 위치는 가정입니다. 차이 보기의 최대 지점 감소량은 같은 위치끼리 수심을 뺀 값 중 가장 큰 값입니다. 30분 동안 일정한 강우를 적용하고 다음 30분은 배수만 계산합니다. 같은 시각 두 배수 조건을 비교합니다. 노란 점은 추가한 배수구입니다. 한 개당 초당 최대 12 L를 제거합니다.</p>
    <h3>계산 원리</h3><p>1 m 격자에서 5초마다 수면 높이 차에 따라 네 이웃과 물을 교환합니다. 비는 건물이 없는 ${grid.open} m²에만 내립니다. 경계는 닫혀 있으며 지붕 유출, 지하수, 침투와 관망은 모델링하지 않습니다. 지표수와 배수량의 합은 누적 강우량입니다.</p>
    <h3>한계</h3><p>현장 예측에 사용할 수 없는 모의실험입니다. 원래의 GPU 시뮬레이터와 자료 다운로드는 전체 주소 분석 도구에 있습니다.</p>`,
    `<h3>What comes from the address?</h3><p>${geometry} Facades and roof details are schematic.</p>
    <h3>What changes?</h3><p>The 100 × 100 m ground surface and inlet sites are hypothetical. Difference subtracts the two depths at each cell. It reports the largest local drop, not the difference of two maxima. Rain falls for 30 minutes, followed by 30 minutes of drainage. Both layouts receive exactly the same storm. Yellow dots mark extra inlets. Each can remove at most 12 L/s.</p>
    <h3>How is water counted?</h3><p>Every five seconds, 1 m cells exchange water with four neighbours according to surface height. Rain falls only on the ${format(grid.open, 0)} m² outside buildings. The boundary is closed. Rain in equals water stored plus water drained.</p>
    <h3>Limits</h3><p>This illustrative experiment excludes roof runoff, infiltration, sewer hydraulics and measured street levels. It cannot predict local flood risk. The full address studio retains the original GPU simulation and archive.</p>`,
  );
}
function download(format: string) {
  if (!pair) return;
  const settings = {
    model: "illustrative-local-block-v1",
    input: saved ? "saved_sadang" : "procedural",
    ground: "synthetic grade",
    code: "https://github.com/VincentChoi33/address-to-digital-twin-mvp/tree/main/src/block",
    grid: {
      width: N,
      cell_m: 1,
      origin: "northwest; local x and z in metres relative to block centre",
      open_m2: grid.open,
    },
    dt_s: DT,
    duration_min: MINUTES,
    rain_min: STORM,
    rain_mm_h: pair.base.rate,
    area_threshold_m: AREA_LEVEL,
    drain_capacity_l_s: 1000 * capacity,
    base_inlets: grid.inlets.map(cellCentre),
    added_inlets: [...grid.extra, ...custom].map(cellCentre),
    source_features: twin.buildings.length,
    included_features: grid.buildings.map((b) => b.id),
    building_geometry: "See separate source geometry JSON",
    boundary: "closed",
    roof_runoff: false,
    note: "An educational scenario. Ground levels, inlets and facade details are illustrative. No flood forecast.",
  };
  let name = "experiment.json",
    mime = "application/json",
    content = JSON.stringify(settings, null, 2);
  switch (format) {
    case "csv":
      name = "water-balance.csv";
      mime = "text/csv";
      content = pairedCSV(pair.base, pair.expanded);
      break;
    case "twin":
      name = "twin.json";
      content = JSON.stringify(twin, null, 2);
      break;
    case "manifest":
      name = "source_manifest.json";
      content = JSON.stringify(manifest, null, 2);
      break;
    case "qa":
      name = "address_qa.html";
      mime = "text/html";
      content = generateQaReport(twin, manifest, currentLanguage());
      break;
  }
  const url = URL.createObjectURL(new Blob([content], { type: mime + ";charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = (saved ? "sadang-" : "example-") + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function scenario(v: number) {
  rate.value = String(v);
  placing = false;
  if (clock === 0) clock = STORM;
  initialPlay = true;
  solve(100);
}
function position(m: number) {
  initialPlay = false;
  play(true);
  clock = clamp(Math.round(m), 0, MINUTES);
  update();
}
on("play", () => play());
minute.oninput = () => position(+minute.value);
rate.oninput = () => scenario(+rate.value);
on("retry", () => solve());
document
  .querySelectorAll<HTMLElement>("[data-rate]")
  .forEach((b) => (b.onclick = () => scenario(+b.dataset.rate!)));
document.querySelectorAll<HTMLElement>("[data-layout]").forEach(
  (b) =>
    (b.onclick = () => {
      active = b.dataset.layout as keyof Pair | "change";
      placing = false;
      hide();
      labels();
      update();
    }),
);
on("add", () => {
  placing = !placing;
  hide();
  play(true);
  if (placing) {
    active = "expanded";
    if (innerWidth <= 860) $("viewport").scrollIntoView({ block: "center" });
  }
  labels();
  update();
});
on("undo", () => {
  custom.pop();
  placing = false;
  solve();
});
on("restore", () => {
  placing = false;
  custom = [];
  active = "base";
  solve();
});
on("three", () => {
  if (angle !== "three") void switchView("three");
});
on("plan", () => {
  if (angle !== "plan" || wantThree) void switchView("plan");
});
on("plus", () => view?.zoom(1.22));
on("minus", () => view?.zoom(1 / 1.22));
on("recenter", () => {
  view?.reset();
  hide();
});
on("dismiss", hide);
on("method", () => {
  notes();
  modal("methodModal").showModal();
});
on("export", () => {
  if (!pair) return;
  el(
    "downloadContext",
    `${pair.base.rate} mm/h · ${inletLabel(pair.base.inlets.length)} / ${inletLabel(pair.expanded.inlets.length)}`,
  );
  modal("downloadModal").showModal();
});
document
  .querySelectorAll<HTMLButtonElement>("[data-format]")
  .forEach((b) => (b.onclick = () => download(b.dataset.format!)));
on("language", () => {
  toggleLanguage();
  localize();
});
on("search", () => {
  query.value = saved ? "" : twin.input.raw_query;
  modal("addressModal").showModal();
});
function choose(input: string) {
  modal("addressModal").close();
  // Never add user-entered queries to browser history or outbound URLs.
  const url = new URL(location.href);
  url.searchParams.delete("q");
  history.replaceState(null, "", url);
  load(input);
}
on("sample", () => choose("317-6"));
$<HTMLFormElement>("addressForm").onsubmit = (e) => {
  e.preventDefault();
  if (query.value.trim()) choose(query.value);
};
document
  .querySelectorAll<HTMLButtonElement>("[data-close]")
  .forEach((b) => (b.onclick = () => b.closest("dialog")!.close()));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
    placing = false;
    hide();
    labels();
    update();
  }
});
let cursor = 60 * N + 50;
host.addEventListener("keydown", (e) => {
  const changes: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -N, ArrowDown: N };
  if (e.key === "Enter") {
    e.preventDefault();
    pick({ cell: cursor });
    return;
  }
  if (!changes[e.key] || !pair) return;
  e.preventDefault();
  const d = changes[e.key];
  if (Math.abs(d) === 1 && Math.floor(cursor / N) !== Math.floor((cursor + d) / N)) return;
  cursor = clamp(cursor + d, 0, N * N - 1);
  pointer = { cell: cursor };
  report(pointer);
});
chart.onpointerdown = (e) => {
  chart.setPointerCapture(e.pointerId);
  position(((e.offsetX - 40) / (chart.clientWidth - 52)) * MINUTES);
};
chart.onpointermove = (e) => {
  if (chart.hasPointerCapture(e.pointerId)) position(((e.offsetX - 40) / (chart.clientWidth - 52)) * MINUTES);
};
new ResizeObserver(() => {
  if (pair) drawChart(chart, pair, clock, currentLanguage());
}).observe(chart);
document.fonts.ready.then(update);
window.addEventListener("pagehide", (e) => {
  play(true);
  if (!e.persisted) {
    worker?.terminate();
    view?.destroy();
  }
});
load((params.get("q") || "").trim().slice(0, 140));
const linkedLayout = params.get("layout");
if (linkedLayout === "change" || linkedLayout === "expanded") {
  active = linkedLayout;
  labels();
}
