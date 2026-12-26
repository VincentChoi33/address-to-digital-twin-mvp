import { REACH } from "./district";
import { Experiment, pack } from "./experiment";
let experiment;
self.onmessage = ({ data: req }) => {
  try {
    if (req.type === "reset") {
      experiment = new Experiment(req.rate, req.initial, req.actions);
      experiment.advance(req.seconds * 4);
    } else if (req.type === "seek") experiment.seek(req.seconds);
    else {
      if (req.action && experiment.time < REACH)
        experiment.set(req.action.gate, req.action.pump, req.action.intake);
      experiment.advance(req.steps);
    }
    const { run, reference, time, gate, pump, intake, rate, log } = experiment;
    const field = run.encode();
    const hasEvents = experiment.events.some((event) => event.time <= time && (event.gate || event.pump));
    const referenceField = hasEvents ? reference.encode() : null;
    self.postMessage(
      {
        type: "sample",
        time,
        gate,
        pump,
        intake,
        rate,
        field,
        referenceField,
        metrics: run.metrics(),
        match: reference.metrics(),
        actions: pack(experiment.events, time),
        seq: req.seq,
        rows: req.type !== "step" ? log : log.slice(-3),
        replaced: req.type !== "step",
      },
      referenceField ? [field.buffer, referenceField.buffer] : [field.buffer],
    );
  } catch (e) {
    self.postMessage({ type: "failure", message: String(e) });
  }
};
