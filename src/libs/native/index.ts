import { invoke } from '@tauri-apps/api/core';
import type { Compression, Limits, Subscription } from './wire';
export type { Compression, Limits, Recognizer } from './wire';
import { playbackSource } from './output';
import { listen } from '@tauri-apps/api/event';
import { createRuntime, readMemory, speech } from './runtime';
import { watchVisibility } from './visibility';
export { labMode, type Runtime } from './runtime';
import { rehearse } from './live';
export type { RehearsalReport } from './live';
import { kanban } from './kanban';
import { connector } from './connectors';
export type { ConnectorAction, ConnectorReport } from './connectors';
import { governance } from './governance';
export type { BoardCheck } from './kanban';
import { workspace } from './workspace';
export type { BrowserLayout, BrowserReceipt, BrowserSlot } from './workspace';
export interface MigrationRecord {
  index: number;
  kind: string;
  text: string;
}
export const services = {
  watchVisibility,
  connector,
  migrate: (profile: string, digest: string, records: MigrationRecord[], verify: boolean) =>
    invoke<void>('stage_profile', { profile, digest, records, verify }),
  kanban,
  governance,
  workspace,
  compression: (profile: string, expected: string, percent?: number, previous?: number) =>
    invoke<Compression>('compression_policy', { profile, expected, percent, previous }),
  server: {
    install: () => invoke<void>('install_hermes'),
    cloud: (expected: string) => invoke<Subscription>('subscription_models', { expected }),
    signIn: (expected: string) => invoke<void>('sign_in_chatgpt', { expected }),
    loaded: () => invoke<string[]>('loaded_models'),
    startLocal: (expected: string) => invoke<void>('start_local', { expected }),
    stopLocal: () => invoke<void>('stop_local'),
    owns: () => invoke<boolean>('owns_server'),
    stop: () => invoke<void>('stop_server'),
    register: (expected: string, alias: string) => invoke<void>('register_model', { expected, alias }),
    locate: () => invoke<string | null>('locate_server'),
    start: (expected: string) => invoke<void>('start_server', { expected }),
  },
  limits: {
    rehearse,
    read: () => invoke<Limits>('read_limits'),
    save: (settings: Limits | null) => invoke<Limits>('save_limits', { settings }),
  },
  wake: {
    start: (id: string, phrase: string) => invoke<void>('start_wake', { id, phrase }),
    stop: (id: string) => invoke<void>('stop_wake', { id }),
    frame: (id: string, samples: number[]) => invoke<number | null>('wake_frame', { id, samples }),
    reveal: () => invoke<void>('reveal_workspace'),
  },
  createRuntime,
  readMemory,
  setPreferenceSharing: (profile: string, expected: string, enabled: boolean) =>
    invoke<void>('set_preference_sharing', { profile, expected, enabled }),
  readSkills: (profile: string, expected: string) => invoke<string[]>('read_skills', { profile, expected }),
  speech,
  playbackSource,
  forgetCounts: (profile: string) => invoke<void>('forget_counts', { profile }),
};
export type Services = Omit<typeof services, 'workspace' | 'watchVisibility'> & {
  workspace?: typeof workspace;
  watchVisibility?: typeof watchVisibility;
};
export type {
  Provider,
  Subscription,
  Archived,
  Reasoning,
  Route,
  RouteFilter,
  LocalModel,
  Setup,
  Snapshot,
  Progress,
  Line,
  Usage,
  MemoryReport,
} from './wire';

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
