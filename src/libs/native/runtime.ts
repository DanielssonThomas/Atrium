import { Channel, invoke } from '@tauri-apps/api/core';
import type { Setup, Progress, Snapshot, Usage } from './wire';

export const runtime = {
  inspect: () => invoke<Setup>('inspect_runtime'),
  clearUsage: () => invoke<Usage>('clear_usage'),
  configure: (launcher: string, model: string, automatic: boolean) =>
    invoke<void>('configure_runtime', { launcher, model, automatic }),
  resume: () => invoke<Snapshot>('resume_session'),
  resolve: (recovery: string) => invoke<Snapshot>('resolve_turn', { recovery }),
  cancel: (operation: string, recovered: boolean) => invoke<void>('cancel_turn', { operation, recovered }),
  submit(operation: string, session: string, text: string, publish: (message: Progress) => void) {
    const updates = new Channel<Progress>();
    updates.onmessage = publish;
    return invoke<Snapshot>('send_turn', { operation, session, text, updates });
  },
};
export const labMode = () => invoke<boolean>('lab_mode');
export type Runtime = typeof runtime;
