// Hermes preprocesses references before running the model. Only intentional
// composer input can request additional context. Imported content cannot.
export function containsReference(value: string) {
  return /(?:^|[^\p{L}\p{N}_/])@(?:(?:diff|staged)\b|[a-zA-Z][a-zA-Z0-9_-]*:\S)/u.test(value);
}
