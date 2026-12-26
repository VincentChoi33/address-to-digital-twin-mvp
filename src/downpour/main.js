import { unpack } from "./experiment";
import { initLanguage, currentLanguage, t, toggleLanguage } from "../app/language";
import { REACH, coords, runoff, intakeCentre, intakes } from "./district";
import { overhead } from "./plan.js";

const url = new URL(location.href);
if (url.searchParams.has("layout") || url.searchParams.has("q"))
  location.replace("block.html" + location.search);
else start();

function start() {
  initLanguage();
  const $ = (id) => document.getElementById(id);
  const set = (id, v) => {
    if ($(id).textContent !== v) $(id).textContent = v;
  };
  const on = (id, cb) => $(id).addEventListener("click", cb);
  const name = (el, txt) => {
    el.title = txt;
    el.setAttribute("aria-label", txt);
  };
  const icon = (el, key) => {
    el.style.setProperty("--icon", `url("${import.meta.env.BASE_URL}storm/${key}.svg")`);
    el.setAttribute("aria-hidden", "true");
  };
  const cm = (d) => Math.round(100 * d),
    fixed = (v) => v.toFixed(1);
  const original = url.searchParams;
  let rate = [40, 110, 180].includes(+original.get("rain")) ? +original.get("rain") : 180;
  let gate = false,
    pump = false,
    speed = 2,
    playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  let worker,
    busy = false,
    world,
    latest,
    mode = "junction",
    fallback = false;
  let baseline = false,
    city,
    map,
    intake = "lower",
    showChange = original.get("view") === "change";
  if (["map", "change"].includes(original.get("view"))) mode = "plan";
  if (original.get("view") === "street") mode = "street";
  const intakeButtons = Array.from(document.querySelectorAll("[data-intake]"));
  const titleOf = (k) =>
    ({ lower: t("저지대", "Lower road"), upper: t("상류", "Upstream"), east: t("동쪽", "East") })[k];
  let seq = 0,
    queued = null,
    seeking = false,
    editing = false;
  const seek = $("seek");
  const clockValue = (t) =>
    [Math.floor(t / 60), Math.floor(t % 60)].map((x) => String(x).padStart(2, "0")).join(":");
  let rows = [],
    probe = -1,
    toastUntil = 0,
    previous = 0,
    accumulator = 0,
    drawAt = 0,
    needsPaint = true;
  const host = $("world");
  const ui = $("sheet");
  function localize() {
    document.documentElement.lang = currentLanguage();
    document.title = t("Downpour · 도시 침수 실험", "Downpour · Street hydraulics");
    for (const node of document.querySelectorAll("[data-ko]")) {
      node.dataset.en ??= node.textContent;
      node.textContent = t(node.dataset.ko, node.dataset.en);
    }
    for (const node of document.querySelectorAll("[data-alt]"))
      name(node, t(node.dataset.kalt, node.dataset.alt));
    for (const node of document.querySelectorAll("i[data-icon]")) icon(node, node.dataset.icon);
    $("lab").href = "block.html?lang=" + currentLanguage();
    set("lang", t("English", "한국어"));
    labels();
    metrics();
  }
  function selectedSample() {
    return baseline && latest?.referenceField
      ? { ...latest, gate: false, pump: false, field: latest.referenceField, metrics: latest.match }
      : latest;
  }
  function contrast() {
    return !baseline && showChange && !!latest?.referenceField;
  }
  function display(value) {
    baseline = !!(value && latest?.referenceField);
    if (world && latest) {
      world.refresh(selectedSample());
      needsPaint = true;
    }
    labels();
    metrics();
  }
  function labels() {
    $("gate").setAttribute("aria-pressed", String(gate));
    $("pump").setAttribute("aria-pressed", String(pump));
    $("gate").querySelector("span").textContent = gate
      ? t("차수벽 내리기", "Lower gate")
      : t("차수벽 올리기", "Raise gate");
    $("pump").querySelector("span").textContent = pump
      ? t("펌프 끄기", "Stop pump")
      : t("펌프 가동", "Start pump");
    set("rate", rate + " mm/h");
    set("speed", speed + "×");
    name($("speed"), speed + "× · " + t("시간 배속", "Simulation speed"));
    name($("storm"), rate + " mm/h · " + t("강우량 변경", "Change storm"));
    $("baseline").hidden = !latest?.referenceField || seeking;
    $("baseline").setAttribute("aria-pressed", String(baseline));
    set("baseline", baseline ? t("내 실험 보기", "Show my run") : t("무대책 비교", "Show baseline"));
    const end = latest?.time >= REACH;
    for (const id of ["gate", "pump", "play", "log"]) $(id).disabled = seeking;
    $("seek").disabled = seeking;
    const playLabel = end ? t("다시 재생", "Replay") : playing ? t("일시 정지", "Pause") : t("재생", "Play");
    name($("play"), playLabel);
    icon($("play").querySelector("i"), end ? "refresh-cw" : playing ? "pause" : "play");
    for (const id of ["junction", "street", "plan"]) {
      $(id).setAttribute("aria-pressed", String(mode === id));
      $(id).disabled = fallback && id !== "plan";
    }
    const plan = mode === "plan";
    $("mapTools").hidden = $("intakes").hidden = !plan;
    $("stage").classList.toggle("mapping", plan);
    set("task", plan ? t("배수 위치 선택", "Choose a gauge") : t("물길을 바꿔 보세요", "Redirect the flood"));
    const relative = contrast();
    map?.layer(relative);
    $("absolute").setAttribute("aria-pressed", String(!relative));
    $("relative").disabled = !latest?.referenceField;
    $("relative").setAttribute("aria-pressed", String(relative));
    $("topScale").classList.toggle("change", relative);
    set("lowKey", relative ? t("얕아짐", "Lower") : "0 m");
    set("highKey", relative ? t("깊어짐", "Higher") : "1.5 m+");
    for (const b of intakeButtons) {
      b.disabled = seeking;
      const k = b.dataset.intake;
      b.title = t(titleOf(k) + " 펌프 가동", "Pump from " + titleOf(k));
      b.setAttribute("aria-description", b.title);
      b.setAttribute("aria-pressed", String(intake === k && pump && !baseline));
    }
    set(
      "prompt",
      end
        ? t("다시 재생해 다른 조합을 시험하세요.", "Replay to try another combination.")
        : !playing
          ? t("재생 버튼으로 흐름을 이어가세요.", "Press play to resume the flow.")
          : gate
            ? t("상류와 저지대 수심을 비교하세요.", "Compare upstream and downstream.")
            : pump
              ? t(titleOf(intake) + " 물을 빼냅니다.", "Pumping from " + titleOf(intake) + ".")
              : t("차수벽을 올리고 상류를 보세요.", "Raise the gate and watch upstream."),
    );
    if (pump && !baseline)
      set(
        "prompt",
        t(
          titleOf(intake) + " 펌프 가동 · 최대 6 m³/s",
          "Pumping from " + titleOf(intake) + " · up to 6 m³/s",
        ),
      );
    if (plan) set("prompt", t("지점을 눌러 펌프를 옮기세요.", "Tap a gauge to move the pump."));
    if (baseline)
      set(
        "prompt",
        t("일시 정지 · 차수벽과 펌프를 쓰지 않은 경우입니다.", "Paused · Showing the uncontrolled run."),
      );
    set(
      "scope",
      fallback
        ? t("평면 모드 · 예측용 아님", "Plan view · Not a forecast")
        : t("가상 도로 · 예측용 아님", "Modelled district · Not a forecast"),
    );
  }
  function say(text) {
    set("status", text);
    toastUntil = performance.now() + 3900;
  }
  function inspect() {
    $("pin").hidden = probe < 0;
    if (probe < 0 || !latest) return;
    const f = selectedSample().field,
      d = f[3 * probe],
      v = Math.hypot(f[3 * probe + 1], f[3 * probe + 2]);
    const [x, z] = coords(probe);
    const delta = contrast() ? cm(d - latest.referenceField[3 * probe]) : 0;
    set(
      "point",
      `${t("지점", "Point")} ${x}, ${z} · ${cm(d)} cm · ${v.toFixed(2)} m/s` +
        (contrast() ? ` · Δ ${delta > 0 ? "+" : ""}${delta} cm` : ""),
    );
  }
  function trace() {
    const c = $("trace"),
      w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !h || !latest) return;
    const ctx = c.getContext("2d");
    if (c.width !== w * 2 || c.height !== h * 2) {
      c.width = w * 2;
      c.height = h * 2;
    }
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const range = Math.max(45, latest.time + 3);
    const limit = Math.max(0.6, ...rows.map((r) => Math.max(r[1], r[2]))) * 1.14;
    for (const key of [2, 1]) {
      ctx.setLineDash(key === 2 ? [4, 3] : []);
      ctx.lineWidth = key === 2 ? 1.7 : 2.35;
      ctx.strokeStyle = key === 2 ? "#f5f3e5" : "#66f3ed";
      ctx.beginPath();
      for (const row of rows)
        ctx.lineTo(3 + (row[0] / range) * (w - 8), h - 4 - (row[key] / limit) * (h - 7));
      const x = 3 + (latest.time / range) * (w - 8),
        y = h - 4 - ((key === 2 ? latest.match : latest.metrics).lower / limit) * (h - 7);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(x, y, key === 2 ? 2.5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function metrics() {
    if (!latest) return;
    const { time, metrics: m, match } = selectedSample();
    const diff = cm(match.lower - m.lower);
    set("depth", cm(m.lower));
    set(
      "difference",
      diff === 0
        ? t("기준 조건과 같은 수심", "Matches baseline")
        : diff > 0
          ? t(`대책 없을 때보다 ${diff} cm 낮음`, `${diff} cm below baseline`)
          : t(`대책 없을 때보다 ${-diff} cm 높음`, `${-diff} cm above baseline`),
    );
    if (baseline) set("difference", t("무대책 · 같은 시점", "Baseline · Same instant"));
    $("upper").querySelector("b").textContent = cm(m.upper) + " cm";
    for (const b of intakeButtons) {
      const k = b.dataset.intake,
        change = contrast();
      const level = cm(change ? m[k] - match[k] : m[k]);
      b.querySelector("b").textContent = (change && level > 0 ? "+" : "") + level + " cm";
      b.dataset.delta = change ? Math.sign(level) : 0;
    }
    if (!editing && !seeking) {
      set("clock", clockValue(time));
      seek.value = Math.floor(time);
      seek.style.setProperty("--pct", (time / REACH) * 100 + "%");
      seek.setAttribute("aria-valuetext", clockValue(time));
    }
    trace();
    inspect();
  }
  function position() {
    if (!latest || !world) return;
    if (mode === "plan") {
      $("upper").hidden = true;
      for (const b of intakeButtons) {
        const [x, z] = intakeCentre[b.dataset.intake];
        const p = world.project(x, z);
        b.style.left = p.x + "px";
        b.style.top = p.y + "px";
      }
      return;
    }
    const p = world.project(-2, -7, selectedSample().metrics.upper + 1.8);
    const bad =
      !p.visible ||
      p.y < 115 ||
      p.y > $("stage").clientHeight - 205 ||
      p.x < 72 ||
      p.x > host.clientWidth - 70;
    const narrow = host.clientWidth < 816;
    $("upper").hidden = bad || mode === "street" || (narrow && p.y < 215) || probe >= 0;
    if (!bad) {
      let y = p.y - 18;
      if (narrow) y = Math.max(y, document.querySelector(".readout").getBoundingClientRect().bottom + 38);
      $("upper").style.left = p.x + "px";
      $("upper").style.top = y + "px";
    }
  }
  function camera(kind) {
    mode = kind;
    probe = -1;
    inspect();
    world = mode === "plan" || !city ? map : city;
    if (world) {
      if (host.firstElementChild !== world.canvas || host.childElementCount !== 1)
        host.replaceChildren(world.canvas);
      if (world === city) city.setCamera(kind);
      if (latest) world.refresh(selectedSample());
    }
    labels();
    metrics();
    needsPaint = true;
  }
  const interaction = {
    onPick(i) {
      probe = i;
      inspect();
      needsPaint = true;
      if (i < 0) say(t("도로 위의 물을 선택하세요.", "Pick a point on the street."));
    },
    onLost(e) {
      e.preventDefault();
      usePlan();
    },
  };
  function usePlan() {
    city?.destroy();
    city = null;
    fallback = true;
    camera("plan");
    host.dataset.renderer = "plan";
    needsPaint = true;
  }
  async function enhance() {
    try {
      const { openCity } = await import("./view.js");
      city = openCity(host, interaction);
      camera(mode);
      if (world === city) world.render(0, 0);
      host.dataset.renderer = "3d";
      needsPaint = true;
      labels();
    } catch (err) {
      console.warn("Using the 2D hydraulic view", err.message);
      usePlan();
    }
  }
  function fail() {
    busy = false;
    playing = false;
    worker?.terminate();
    $("splash").hidden = false;
    $("retry").hidden = false;
    $("splash").querySelector("span").textContent = t(
      "계산을 다시 시작하세요.",
      "The solver needs a restart.",
    );
  }
  function send(message) {
    busy = true;
    worker.postMessage({ ...message, seq: ++seq });
  }
  function reset(seconds = 0, initial = false, actions = "") {
    baseline = false;
    intake = "lower";
    worker?.terminate();
    rows = [];
    probe = -1;
    accumulator = 0;
    gate = pump = initial;
    editing = false;
    queued = null;
    $("pin").hidden = true;
    $("retry").hidden = true;
    const task = new Worker(new URL("./storm.worker.js", import.meta.url), { type: "module" });
    worker = task;
    worker.onerror = fail;
    worker.onmessage = ({ data: s }) => {
      if (task !== worker) return;
      if (s.type === "failure") {
        fail();
        return;
      }
      if (s.seq !== seq) return;
      busy = false;
      if (s.replaced) {
        rows = s.rows;
        seeking = false;
        if (!valid && seq === 1) say(t("잘못된 조작 기록을 제외했습니다.", "Invalid replay ignored."));
        else set("status", "");
      } else for (const row of s.rows) if (row[0] > (rows.at(-1)?.[0] ?? -1)) rows.push(row);
      if (!queued) {
        gate = s.gate;
        pump = s.pump;
        intake = s.intake;
      }
      latest = s;
      if (!world) {
        map = overhead(host, interaction);
        world = map;
        host.replaceChildren(map.canvas);
        host.dataset.renderer = "loading";
        requestAnimationFrame(() => requestAnimationFrame(enhance));
      }
      if (!s.referenceField) baseline = false;
      world.refresh(selectedSample());
      needsPaint = true;
      metrics();
      $("splash").hidden = true;
      if (s.time >= REACH) playing = false;
      labels();
    };
    seeking = true;
    send({ type: "reset", seconds, rate, initial, actions });
    labels();
  }
  function previewTime() {
    baseline = false;
    playing = false;
    editing = true;
    labels();
    set("clock", clockValue(+seek.value));
    seek.style.setProperty("--pct", (+seek.value / REACH) * 100 + "%");
  }
  seek.oninput = previewTime;
  seek.onchange = () => {
    previewTime();
    editing = false;
    seeking = true;
    accumulator = 0;
    if (queued) {
      send({ type: "step", steps: 0, action: queued });
      queued = null;
    }
    send({ type: "seek", seconds: +seek.value });
    say(t("해당 시점의 흐름을 계산하고 있습니다.", "Replaying the recorded controls…"));
  };
  seek.onpointercancel = () => {
    editing = false;
    metrics();
  };
  function toggle(which, destination) {
    if (!latest) return;
    if (latest.time >= REACH) reset(0);
    if (baseline) display(false);
    if (which === "gate") gate = !gate;
    else if (destination) {
      intake = destination;
      pump = true;
    } else pump = !pump;
    queued = { gate, pump, intake };
    if (!playing) playing = true;
    labels();
    say(
      which === "gate"
        ? gate
          ? t("차수벽 상승 · 물이 옆 도로로 우회합니다.", "Gate rising · Watch the side street.")
          : t("차수벽 하강 · 흐름이 다시 연결됩니다.", "Gate lowering · Flow resumes.")
        : pump
          ? t(titleOf(intake) + " 배수 · 최대 6 m³/s", titleOf(intake) + " pump · Up to 6 m³/s")
          : t("펌프 정지", "Pump stopped"),
    );
  }
  function frame(ms) {
    requestAnimationFrame(frame);
    if (document.hidden) {
      previous = ms;
      return;
    }
    const dt = previous ? Math.min(0.55, (ms - previous) / 1000) : 0;
    previous = ms;
    if (ms > toastUntil && $("status").textContent) set("status", "");
    const moving = playing && !ui.open;
    if (moving && latest && latest.time < REACH) {
      accumulator = Math.min(2.25, accumulator + dt * speed);
      if (!busy && accumulator >= 0.25) {
        const steps = Math.min(8, Math.floor(accumulator * 4));
        accumulator -= steps * 0.25;
        send({ type: "step", steps, action: queued });
        queued = null;
      }
    }
    if (!world || !latest) return;
    if (!needsPaint && ms - drawAt < (moving ? 1000 / 48 : 1000 / 15)) return;
    const s = Math.min(0.1, (ms - drawAt) / 1000);
    drawAt = ms;
    world.render(moving ? s : 0, moving ? s * speed : 0);
    position();
    needsPaint = false;
  }
  function show(title, html) {
    set("heading", title);
    $("content").innerHTML = html;
    ui.showModal();
  }
  function download(data) {
    const lines = [
      "time_s,lower_m,uncontrolled_m,upstream_m,uncontrolled_upstream_m,east_m,uncontrolled_east_m,inflow_m3,rain_m3,storage_m3,pumped_m3,outlet_m3,residual_m3,gate,pump,intake_0_lower_1_upper_2_east,uncontrolled_storage_m3,uncontrolled_outlet_m3,uncontrolled_residual_m3",
      ...data.log.map((r) => r.join(",")),
    ].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([lines], { type: "text/csv" }));
    link.download = `downpour-${data.rate}mmh.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  on("gate", () => toggle("gate"));
  on("pump", () => toggle("pump"));
  for (const b of intakeButtons) b.onclick = () => toggle("pump", b.dataset.intake);
  on("absolute", () => {
    showChange = false;
    display(baseline);
  });
  on("relative", () => {
    showChange = true;
    display(false);
  });
  on("baseline", () => {
    playing = false;
    display(!baseline);
  });
  on("play", () => {
    if (baseline) display(false);
    if (latest?.time >= REACH) {
      reset(0);
      playing = true;
    } else playing = !playing;
    previous = 0;
    labels();
  });
  on("reset", () => {
    playing = true;
    reset();
    say(t("처음부터 재생합니다.", "Restarted at 00:00."));
  });
  on("speed", () => {
    speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
    labels();
  });
  on("lang", () => {
    toggleLanguage();
    localize();
  });
  on("clearPoint", () => {
    probe = -1;
    inspect();
  });
  on("retry", () => {
    playing = true;
    reset();
  });
  for (const c of ["street", "plan", "junction"]) on(c, () => camera(c));
  on("close", () => ui.close());
  on("storm", () =>
    show(
      t("강우 시나리오", "Choose a storm"),
      `<p>${t("강우량을 바꾸면 두 조건을 처음부터 다시 계산합니다.", "A new intensity restarts both runs from the same initial flow.")}</p>` +
        [40, 110, 180]
          .map(
            (v, i) =>
              `<button data-rate="${v}" aria-pressed="${rate === v}"><span>${[t("지속 강우", "Steady rain"), t("집중호우", "Heavy rain"), t("극한 폭우", "Cloudburst")][i]}</span>${v} mm/h</button>`,
          )
          .join(""),
    ),
  );
  $("content").addEventListener("click", (e) => {
    const button = e.target.closest("[data-rate]");
    if (button) {
      rate = Number(button.dataset.rate);
      ui.close();
      playing = true;
      reset();
    }
  });
  on("info", () =>
    show(
      t("도시 수리 실험", "Street hydraulics"),
      t(
        `<p>시간 막대를 끌어 이전 상태로 돌아갈 수 있습니다. 되감은 뒤 조작하면 그 이후의 기록이 바뀝니다. 차수벽을 올리면 물이 옆 도로로 우회합니다. 펌프는 저지대에서 시작합니다. 지도에서 측정 지점을 누르면 펌프 한 대가 그곳으로 이동해 가동됩니다. 변화 탭은 대책이 없을 때보다 깊어진 곳을 주황색, 얕아진 곳을 청록색으로 표시합니다. 물을 누르면 해당 지점의 수심과 유속을 볼 수 있습니다.</p><h3>계산</h3><p>1 m 격자에서 얕은 물의 수심과 두 방향의 운동량을 보존형 유한체적법으로 풉니다. 상류 유입과 비, 배수, 펌프를 함께 계산합니다. 그래프의 흰 선은 같은 강우에서 아무 조치도 하지 않은 경우입니다.</p><h3>범위</h3><p>도로와 지형, 시설은 가상입니다. 현장 위험 예측이나 실제 수방 결정을 위한 모델이 아닙니다. 기본 장면은 강우가 진행 중인 12초 시점입니다.</p>`,
        `<p>Drag the timeline to replay a moment. Changing a control after rewinding replaces later actions. Raise the gate and watch the upstream gauge. Water moves into the side street. The pump starts on the lower road. In Map, select a gauge to move the single pump and start it. Choose Change to see where water is deeper (orange) or shallower (turquoise) than the uncontrolled storm. Tap water for depth and speed.</p><h3>Under the surface</h3><p>A finite-volume shallow-water solver evolves depth and two components of momentum on a 1 m grid. The white line tracks the very same storm with no interventions.</p><h3>Scope</h3><p>The district, elevations and equipment are fictional. The opening view starts 12 seconds into the event. This experiment cannot predict street safety or actual flooding.</p>`,
      ) +
        `<a href="./block.html?lang=${currentLanguage()}">${t("사당동 배수구 실험", "Sadang drainage lab")} ↗</a><a href="./studio.html?lang=${currentLanguage()}">${t("주소 분석 도구", "Address studio")} ↗</a><a href="https://github.com/VincentChoi33/address-to-digital-twin-mvp">GitHub ↗</a>`,
    ),
  );
  on("log", () => {
    if (!latest) return;
    const m = selectedSample().metrics;
    const snapshot = { log: rows.slice(), rate: latest.rate };
    const link = new URL(location.href);
    link.search = "";
    link.hash = "";
    link.searchParams.set("lang", currentLanguage());
    link.searchParams.set("at", String(latest.time));
    link.searchParams.set("rain", String(latest.rate));
    link.searchParams.set("paused", "1");
    if (latest.actions) link.searchParams.set("actions", latest.actions);
    if (baseline) link.searchParams.set("baseline", "1");
    if (mode !== "junction")
      link.searchParams.set("view", mode === "plan" ? (contrast() ? "change" : "map") : "street");
    const entries = [
      [t("초기 수량", "Initial storage"), m.start],
      [t("상류 유입", "Catchment inflow"), m.input],
      [t("직접 강우", "Rain on grid"), m.rain],
      [t("펌프 배수", "Pumped out"), m.pumped],
      [t("외부 유출", "Outlet discharge"), m.discharged],
      [t("현재 수량", "Current storage"), m.volume],
    ];
    const deltas = intakes
      .map((k) => {
        const d = cm(latest.metrics[k] - latest.match[k]);
        return `<div><dt>${titleOf(k)}</dt><dd>${cm(latest.match[k])} → ${cm(latest.metrics[k])} cm (${d > 0 ? "+" : ""}${d})</dd></div>`;
      })
      .join("");
    const compare = latest.referenceField
      ? `<h3>${t("무대책 → 내 실험", "No controls → Your run")}</h3><dl>${deltas}</dl><p>${t("수심 차이는 반올림 전 값으로 계산합니다.", "Differences use unrounded depths.")}</p>`
      : "";
    show(
      baseline ? t("무대책 물수지", "Baseline balance") : t("물수지", "Water balance"),
      `<p>${t("가상 유역 0.81 km²에서 도로로 유입되는 유량", "Inflow from an effective 0.81 km² catchment")} · ${fixed(runoff(latest.time, rate))} m³/s</p><dl>${entries.map(([k, v]) => `<div><dt>${k}</dt><dd>${fixed(v)} m³</dd></div>`).join("")}</dl><p>${t("물수지 오차", "Volume residual")} · ${Math.abs(m.error).toExponential(2)} m³</p>${compare}<button id="csv">${t("초 단위 기록 내보내기", "Export one-second records")} · CSV</button>
      <a id="replayRun">${t("이 순간 다시 보기", "Replay this moment")} · ${clockValue(latest.time)} ↗</a>`,
    );
    $("replayRun").href = link.href;
    $("csv").onclick = () => download(snapshot);
  });
  window.addEventListener("pagehide", (e) => {
    if (!e.persisted) {
      worker?.terminate();
      city?.destroy();
      map?.destroy();
    }
  });
  const intervention = original.get("scenario") === "divert";
  const startTime = Number(original.get("at"));
  const initialTime =
    original.has("at") && Number.isInteger(startTime * 4) && startTime >= 0 && startTime <= REACH
      ? startTime
      : intervention
        ? 60
        : 12;
  if (intervention || original.get("paused") === "1") playing = false;
  new ResizeObserver(() => {
    needsPaint = true;
  }).observe(host);
  const commands = original.get("actions") ?? "";
  const valid = unpack(commands) !== null;
  localize();
  reset(initialTime, intervention, valid ? commands : "");
  baseline = original.get("baseline") === "1";
  if (baseline) playing = false;
  requestAnimationFrame(frame);
}
