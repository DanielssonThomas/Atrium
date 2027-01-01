export function destination(source: string) {
  if (source === 'atrium:sample') return 'Atrium local sample';
  try {
    const url = new URL(source);
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      url.hostname.includes('.') &&
      !/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) &&
      !/\.(localhost|local|internal|invalid|test)$|\.$/.test(url.hostname)
    )
      return url.href;
  } catch {
    /* No trusted web address. */
  }
  return '';
}
