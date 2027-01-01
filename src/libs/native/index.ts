import { invoke } from '@tauri-apps/api/core';
import { playbackSource } from './output';
import { listen } from '@tauri-apps/api/event';
import { createRuntime, readMemory, speech } from './runtime';
export { labMode, type Runtime } from './runtime';
export const services = {
  createRuntime,
  readMemory,
  speech,
  playbackSource,
  forgetCounts: (profile: string) => invoke<void>('forget_counts', { profile }),
};
export type Services = typeof services;
export type { Setup, Snapshot, Progress, Line, Usage, MemoryReport } from './wire';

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
