// Run from the repository root using the local tsx binary. These are the
// same 0.25 s operator boundaries and forcing as the interactive worker.
import { StreetStorm } from "../src/downpour/district";

const columns = [
  "gate",
  "pump",
  "time_s",
  "lower_m",
  "upstream_m",
  "east_m",
  "pumped_m3",
  "storage_m3",
  "residual_m3",
];
console.log(columns.join(","));
for (const gate of [false, true]) {
  for (const pump of [false, true]) {
    const model = new StreetStorm();
    for (let step = 1; step <= 720; step++) {
      model.advance(0.25, { gate, pump, rate: 180, intake: "lower" });
      if (step % 4) continue;
      const q = model.metrics();
      if (!Number.isFinite(q.error) || Math.abs(q.error) > 1e-5) throw new Error("Water balance failed");
      console.log(
        [Number(gate), Number(pump), q.time, q.lower, q.upper, q.east, q.pumped, q.volume, q.error].join(","),
      );
    }
  }
}
