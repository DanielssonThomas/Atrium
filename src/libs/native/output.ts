import { Channel, invoke } from '@tauri-apps/api/core';

export const playbackSource = {
  async start(onBands: (values: number[]) => void, onFailure: () => void) {
    const id = crypto.randomUUID();
    const updates = new Channel<number[] | null>();
    updates.onmessage = (values) => (values ? onBands(values) : onFailure());
    await invoke<void>('start_output', { id, updates });
    // A renderer reload or lost channel cannot leave loopback running.
    const renewal = setInterval(() => {
      void invoke<void>('renew_output', { id }).catch(onFailure);
    }, 1000);
    return async () => {
      clearInterval(renewal);
      await invoke<void>('stop_output', { id });
    };
  },
};
