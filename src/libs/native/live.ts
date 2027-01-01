import { invoke } from '@tauri-apps/api/core';

export type RehearsalAction =
  | { action: 'start' | 'status' }
  | { action: 'stop' | 'poll' | 'dialogue'; session: string }
  | { action: 'delegate'; session: string; event: string }
  | { action: 'settle'; operation: string };
interface Period {
  settled: number;
  reserved: number;
  remaining: number;
  reset: string;
  warned: boolean;
}
export interface RehearsalReport {
  day: Period;
  month: Period;
  fresh: boolean;
  elapsed: number;
  session: string | null;
  operation: string | null;
  warning: boolean;
  reason: string;
  zone: string;
  last: string;
  proposed: number;
}
export function rehearse(request: RehearsalAction) {
  return invoke<RehearsalReport>('live_rehearsal', { request });
}
