import type { Desktop, Placement } from '../../native';

// Keep a slow native resize from accumulating a backlog of stale poses.
export function synchronize(desktop: Desktop, fail: (message: string) => void) {
  let pending: Placement | undefined;
  let busy = false;
  let disposed = false;
  async function submit(request: Placement) {
    pending = request;
    if (busy || disposed) return;
    busy = true;
    while (pending && !disposed) {
      const current = pending;
      pending = undefined;
      try {
        await desktop.place(current);
        if (!disposed) fail('');
      } catch (error) {
        if (!disposed) fail(String(error));
      }
    }
    busy = false;
  }
  return {
    submit,
    dispose: () => {
      disposed = true;
    },
  };
}
