import { StreetStorm, REACH, RATES, intakes, type Intake } from "./district";

export interface Action {
  time: number;
  gate: boolean;
  pump: boolean;
  intake: Intake;
}

// A replay consists only of quarter-second indices and discrete switches.
// Reject partial, duplicate and out-of-order event streams as a whole.
export function pack(events: Action[], through = REACH) {
  return events
    .filter((e) => e.time <= through)
    .map((e) => `${e.time * 4}-${Number(e.gate)}${Number(e.pump)}${intakes.indexOf(e.intake)}`)
    .join(".");
}
export function unpack(value: string): Action[] | null {
  if (value === "") return [];
  if (value.length > REACH * 4 * 8) return null;
  const events: Action[] = [];
  let previous = -1;
  for (const word of value.split(".")) {
    const match = /^(0|[1-9][0-9]{0,2})-([01])([01])([012])$/.exec(word);
    if (!match) return null;
    const tick = +match[1];
    if (tick <= previous || tick >= REACH * 4) return null;
    events.push({
      time: tick / 4,
      gate: match[2] === "1",
      pump: match[3] === "1",
      intake: intakes[+match[4]],
    });
    previous = tick;
  }
  return events;
}

// Run both alternatives from identical initial states. Input commands are
// taken at quarter-second boundaries, independent of the display frame rate.
// A new intervention after a rewind branches the recorded command history.
export class Experiment {
  run = new StreetStorm();
  reference = new StreetStorm();
  rate: number;
  time = 0;
  log: number[][] = [];
  events: Action[] = [];
  gate = false;
  pump = false;
  intake: Intake = "lower";
  constructor(rate: number, initial = false, actions = "") {
    if (!RATES.includes(rate)) throw new RangeError("Unknown storm");
    this.rate = rate;
    const restored = unpack(actions);
    if (!restored) throw new RangeError("Invalid replay");
    this.events = restored;
    if (restored[0]?.time === 0) {
      this.gate = restored[0].gate;
      this.pump = restored[0].pump;
      this.intake = restored[0].intake;
    } else if (initial && !restored.length) this.set(true, true);
    this.record();
  }
  set(gate: boolean, pump: boolean, intake: Intake = this.intake) {
    if (!intakes.includes(intake)) throw new RangeError("Unknown intake");
    this.events = this.events.filter((e) => e.time < this.time);
    this.events.push({ time: this.time, gate, pump, intake });
    this.intake = intake;
    this.gate = gate;
    this.pump = pump;
    if (this.time === 0 && this.log.length) {
      this.log.length = 0;
      this.record();
    }
  }
  record() {
    const a = this.run.metrics(),
      b = this.reference.metrics();
    this.log.push([
      this.time,
      a.lower,
      b.lower,
      a.upper,
      b.upper,
      a.east,
      b.east,
      a.input,
      a.rain,
      a.volume,
      a.pumped,
      a.discharged,
      a.error,
      +this.gate,
      +this.pump,
      intakes.indexOf(this.intake),
      b.volume,
      b.discharged,
      b.error,
    ]);
  }
  advance(ticks: number) {
    if (!Number.isInteger(ticks) || ticks < 0 || ticks > REACH * 4) throw new RangeError("Invalid duration");
    for (let i = 0; i < ticks && this.time < REACH; i++) {
      this.run.advance(0.25, { gate: this.gate, pump: this.pump, rate: this.rate, intake: this.intake });
      this.reference.advance(0.25, { rate: this.rate });
      this.time += 0.25;
      // Record the controls actually used during the last quarter second.
      if (Number.isInteger(this.time)) this.record();
      const e = this.events.find((a) => a.time === this.time);
      if (e) {
        this.gate = e.gate;
        this.pump = e.pump;
        this.intake = e.intake;
      }
    }
  }
  seek(seconds: number) {
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > REACH) throw new RangeError("Invalid time");
    if (seconds < this.time) {
      this.run = new StreetStorm();
      this.reference = new StreetStorm();
      this.time = 0;
      this.log = [];
      const initial = this.events.find((e) => e.time === 0);
      this.gate = initial?.gate ?? false;
      this.pump = initial?.pump ?? false;
      this.intake = initial?.intake ?? "lower";
      this.record();
    }
    this.advance((seconds - this.time) * 4);
  }
}
