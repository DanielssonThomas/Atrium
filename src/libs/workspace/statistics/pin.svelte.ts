import { getContext, setContext, untrack } from 'svelte';
import type { Conversation } from '../../runtime';
import type { Chart } from './chart';
const key = Symbol('profile chart');

class Pin {
  put?: (data: Chart | null) => boolean;
  constructor(private close: () => void) {}
  display(data: Chart) {
    if (!this.put?.(data)) return false;
    this.close();
    return true;
  }
}
export function providePin(session: Conversation, close: () => void) {
  const pin = setContext(key, new Pin(close));
  // Discard the snapshot and its sharing grant on refresh and after deletion.
  $effect(() => {
    void session.snapshot?.usage;
    void session.setup?.usage;
    untrack(() => pin.put?.(null));
  });
}
export function chartPin() {
  return getContext<Pin | undefined>(key);
}
