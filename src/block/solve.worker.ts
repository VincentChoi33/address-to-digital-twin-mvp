import { simulate, type Domain, type Run } from "./runoff";

export interface Request {
  domain: Domain;
  rate: number;
  extra: number[];
}
export interface Pair {
  base: Run;
  expanded: Run;
}

self.addEventListener("message", (event: MessageEvent<Request>) => {
  const { domain, rate, extra } = event.data;
  const base = simulate(domain, rate, domain.inlets);
  const expanded = simulate(domain, rate, domain.inlets.concat(extra));
  const buffers = [base, expanded].flatMap((run) => run.frames.map((f) => f.depth.buffer as ArrayBuffer));
  self.postMessage({ base, expanded }, { transfer: buffers });
});
