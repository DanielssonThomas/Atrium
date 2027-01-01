import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

export type Rect = { x: number; y: number; width: number; height: number };
export type View = 'a' | 'b';
export type Mode = 'overlap' | 'anchored';
export type Probe = 'stop' | 'approve';
export type Placement = { mode: Mode; a: Rect | null; b: Rect | null; front: View; zoom: number };

export interface Desktop {
  place(request: Placement): Promise<void>;
  onKey(record: (key: Probe) => void): Promise<() => void>;
}

export const desktop: Desktop = {
  place: (request) => invoke<void>('place_views', { request }),
  onKey: (record) => listen<Probe>('trusted-key', ({ payload }) => record(payload)),
};
