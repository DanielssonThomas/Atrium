import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
export { runtime, labMode, type Runtime } from './runtime';
export type { Setup, Snapshot, Progress, Line, Usage } from './wire';

export type Rect = { x: number; y: number; width: number; height: number };
export type View = 'a' | 'b';
export type Mode = 'overlap' | 'anchored';
export type Probe = 'stop' | 'approve';
type Pane = Rect & { viewport?: number };
export type Placement = { mode: Mode; a: Pane | null; b: Pane | null; front: View; zoom: number };

export interface Desktop {
  place(request: Placement): Promise<void>;
  onKey(record: (key: Probe) => void): Promise<() => void>;
}

export const desktop: Desktop = {
  place: (request) => invoke<void>('place_views', { request }),
  onKey: (record) => listen<Probe>('trusted-key', ({ payload }) => record(payload)),
};
