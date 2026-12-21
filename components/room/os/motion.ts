// Physics helpers and single-rAF scheduler for Room OS (dock springs and window drag momentum).
// Imported by room-os.tsx, dock.tsx and windows.tsx.

export type SpringState = {
  value: number;
  velocity: number;
};

// Advances a 1D spring one timestep toward target using Apple's damping ratio and response parameters.
export function stepSpring(
  state: SpringState,
  target: number,
  dtSec: number,
  response = 0.32,
  dampingRatio = 1.0,
): boolean {
  const dt = Math.min(dtSec, 0.032);
  const omega = (2 * Math.PI) / Math.max(0.05, response);
  const stiffness = omega * omega;
  const damping = 2 * dampingRatio * omega;

  const displacement = state.value - target;
  const accel = -stiffness * displacement - damping * state.velocity;

  state.velocity += accel * dt;
  state.value += state.velocity * dt;

  const settled =
    Math.abs(target - state.value) < 0.0015 && Math.abs(state.velocity) < 0.015;
  if (settled) {
    state.value = target;
    state.velocity = 0;
  }
  return !settled;
}

// Projects a release velocity (px/s) to its natural resting offset using Apple's exponential decay curve.
export function projectVelocity(velocityPxPerSec: number, decelerationRate = 0.992): number {
  return ((velocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

// Applies progressive rubber-band resistance when dragging past a soft stage boundary.
export function rubberband(overshoot: number, dimension: number, constant = 0.35): number {
  if (dimension <= 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export type FrameTask = (dtSec: number, nowMs: number) => boolean;

export type OsFrameLoop = {
  schedule: (id: string, task: FrameTask) => void;
  cancel: (id: string) => void;
  dispose: () => void;
};

// Coordinates all OS spring animations on a single requestAnimationFrame loop that stops immediately when idle.
export function createOsFrameLoop(): OsFrameLoop {
  const tasks = new Map<string, FrameTask>();
  let rafId = 0;
  let lastMs = 0;

  function tick(nowMs: number) {
    rafId = 0;
    const dtSec = lastMs === 0 ? 1 / 60 : Math.min(0.032, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;

    for (const [id, task] of Array.from(tasks.entries())) {
      const keepRunning = task(dtSec, nowMs);
      if (!keepRunning) {
        tasks.delete(id);
      }
    }

    if (tasks.size > 0) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      lastMs = 0;
    }
  }

  function ensureRunning() {
    if (rafId !== 0 || tasks.size === 0) return;
    if (typeof window === "undefined") return;
    rafId = window.requestAnimationFrame(tick);
  }

  return {
    schedule(id: string, task: FrameTask) {
      tasks.set(id, task);
      ensureRunning();
    },
    cancel(id: string) {
      tasks.delete(id);
      if (tasks.size === 0 && rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
        lastMs = 0;
      }
    },
    dispose() {
      tasks.clear();
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastMs = 0;
    },
  };
}
