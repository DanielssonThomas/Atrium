import { Channel, invoke } from '@tauri-apps/api/core';
import type { Archived, Reasoning, Activity, Recognizer, RouteFilter } from './wire';
import type { Provider, Setup, Progress, Snapshot, Usage, MemoryReport } from './wire';

export function createRuntime(profile: string, guidance: () => string) {
  return {
    inspect: () => invoke<Setup>('inspect_runtime', { profile }),
    activity: () => invoke<Activity>('read_activity', { profile }),
    clearUsage: (filter?: RouteFilter) => invoke<Usage>('clear_usage', { profile, filter }),
    configure: (launcher: string, model: string, automatic: boolean, provider: Provider) =>
      invoke<void>('configure_runtime', { profile, launcher, model, automatic, provider }),
    reasoning: (expected: string, effort?: string) =>
      invoke<Reasoning>('reasoning', { profile, expected, effort }),
    conversations: () => invoke<Archived[]>('conversations', { profile }),
    reopen: (expected: string, target: string) =>
      invoke<Snapshot>('reopen_session', { profile, expected, target }),
    resume: () => invoke<Snapshot>('resume_session', { profile }),
    restart: (expected: string, model?: string, provider?: Provider, handoff?: string) =>
      invoke<Snapshot>('restart_session', { profile, expected, model, provider, handoff }),
    resolve: (recovery: string) => invoke<Snapshot>('resolve_turn', { profile, recovery }),
    cancel: (operation: string, recovered: boolean) =>
      invoke<void>('cancel_turn', { profile, operation, recovered }),
    submit(
      operation: string,
      session: string,
      text: string,
      publish: (message: Progress) => void,
      png?: string,
    ) {
      const updates = new Channel<Progress>();
      updates.onmessage = publish;
      return invoke<Snapshot>('send_turn', {
        profile,
        operation,
        session,
        draft: { text, png },
        updates,
        guidance: guidance(),
      });
    },
  };
}
export const speech = {
  prepare: (recognizer: Recognizer) => invoke<number | null | void>('prepare_voice', { recognizer }),
  release: () => invoke<void>('release_voice'),
  transcribe: (samples: number[], recognizer: Recognizer) =>
    invoke<string>('transcribe', { samples, recognizer }),
};
export const readMemory = (profile: string) => invoke<MemoryReport>('memory_report', { profile });
export const labMode = () => invoke<boolean>('lab_mode');
export type Runtime = ReturnType<typeof createRuntime>;
