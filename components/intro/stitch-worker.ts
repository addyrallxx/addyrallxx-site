// Worker host for the opening embroidery (components/intro/stitch.ts). Started by components/intro/intro.tsx.
import { startStitch, type StitchInit } from "./stitch";

type Init = StitchInit & { type: "init"; base: OffscreenCanvas; top: OffscreenCanvas };
const scope = self as unknown as { onmessage: (e: MessageEvent<Init | { type: "finish" }>) => void; postMessage: (m: string) => void; requestAnimationFrame: (cb: (t: number) => void) => number };
let piece: ReturnType<typeof startStitch> | undefined;

scope.onmessage = ({ data }) => {
  if (data.type === "finish") piece?.finish();
  else piece = startStitch(data.base, data.top, data, cb => scope.requestAnimationFrame(cb), () => scope.postMessage("done"));
};
