// Site warm-up registry. Heavy sections register the work they need done before the visitor scrolls to them
// (create pins, decode first frames, compile shaders). The opening loader runs every task while it plays and only
// opens once they settle, so nothing initialises, resizes or refreshes in the middle of a scroll.
// Callers: components/intro/intro.tsx runs it; room, work carousel, zipper and other sections register.

type Task = () => Promise<unknown> | unknown;
const tasks = new Set<Promise<unknown>>();
const queued = new Set<Task>();
let running = false;

/** Start one task and remember its promise; a failure never blocks the loader. */
function begin(task: Task) {
  const p = Promise.resolve().then(task).catch(() => {});
  tasks.add(p);
}

/** Register warm-up work from a component effect. Runs at once if the loader has already started the warm-up. */
export function onWarm(task: Task): () => void {
  if (running) begin(task);
  else queued.add(task);
  return () => { queued.delete(task); };
}

/** Run everything registered, including tasks added while it runs. Resolves when all settle. */
export async function runWarm(): Promise<void> {
  running = true;
  queued.forEach(begin);
  queued.clear();
  let seen = -1;
  while (seen !== tasks.size) { seen = tasks.size; await Promise.all(tasks); }
}
