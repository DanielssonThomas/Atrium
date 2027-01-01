import { invoke } from '@tauri-apps/api/core';

export type BoardCheck = {
  operation: string;
  task: string;
  phase: 'checking' | 'working' | 'blocked' | 'stale' | 'cancelled' | 'completed';
  attempt: number | null;
  worker: number | null;
  heartbeat: number | null;
  ended: number | null;
  samples: number;
};

export function kanban(profile: string, action: 'status' | 'start' | 'cancel', current: BoardCheck | null) {
  const request =
    action === 'cancel'
      ? { action, operation: current?.operation, attempt: current?.attempt }
      : action === 'start'
        ? { action, previous: current?.operation ?? null }
        : { action };
  return invoke<BoardCheck | null>('board_check', { profile, request });
}
