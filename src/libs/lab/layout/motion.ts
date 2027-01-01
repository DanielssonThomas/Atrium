export function summarize(intervals: number[], first = 0) {
  const sorted = [...intervals].sort((a, b) => a - b);
  return {
    first,
    count: sorted.length,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? 0,
    max: sorted.at(-1) ?? 0,
  };
}

export function motion(
  render: (value: number) => void,
  report: (result: ReturnType<typeof summarize>) => void,
) {
  let value = 0;
  let frame = 0;
  function cancel() {
    cancelAnimationFrame(frame);
  }
  function move(target: number, travel: number) {
    cancel();
    const start = value;
    const intervals: number[] = [];
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 0
      : Math.min(800, travel * 5) * Math.abs(target - start);
    if (!duration) {
      value = target;
      render(value);
      return;
    }
    const begin = performance.now();
    let first = 0;
    let last: number | undefined;
    function step(now: number) {
      if (last === undefined) first = performance.now() - begin;
      else if (now > last) intervals.push(now - last);
      last = now;
      const progress = Math.min(1, Math.max(0, (now - begin) / duration));
      // Keep some easing without stalling on rounded pixels at either end.
      const eased = progress * progress * (3 - 2 * progress);
      value = progress === 1 ? target : start + (target - start) * (0.8 * progress + 0.2 * eased);
      render(value);
      if (progress < 1) frame = requestAnimationFrame(step);
      else report(summarize(intervals, first));
    }
    frame = requestAnimationFrame(step);
  }
  return { move, cancel };
}
