import { invoke } from '@tauri-apps/api/core';

type Decision = {
  checked: number;
  sequence: number;
  route: string;
  session: string;
  run: string;
  instance: string;
  attempt: number;
  decision: string;
  expected: string | null;
  observed: string | null;
};

type Governance = {
  approved: string | null;
  installed: string | null;
  loaded: string | null;
  routes: string[];
  receipts: Decision[];
};

export const governance = (profile: string, check: boolean) =>
  invoke<Governance>('worker_governance', { profile, check });
