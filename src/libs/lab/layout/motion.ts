export function summarize(intervals: number[]) {
  const sorted = [...intervals].sort((a, b) => a - b);
  return {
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
  function move(target: number) {
    cancel();
    const start = value;
    const intervals: number[] = [];
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 0
      : 1400 * Math.abs(target - start);
    if (!duration) {
      value = target;
      render(value);
      return;
    }
    let last = performance.now();
    const begin = last;
    function step(now: number) {
      if (now > last) intervals.push(now - last);
      last = now;
      const progress = Math.min(1, Math.max(0, (now - begin) / duration));
      value = start + (target - start) * progress * progress * (3 - 2 * progress);
      render(value);
      if (progress < 1) frame = requestAnimationFrame(step);
      else report(summarize(intervals));
    }
    frame = requestAnimationFrame(step);
  }
  return { move, cancel };
}
