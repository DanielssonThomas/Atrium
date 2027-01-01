import { invoke } from '@tauri-apps/api/core';

export type ConnectorAction =
  | { action: 'inspect' | 'hosted' }
  | { action: 'connect'; revision: string }
  | { action: 'read' | 'today'; revision: string; account: string };

export type ConnectorReport = {
  checked: number;
  skill: boolean;
  grant:
    | 'calendar.readonly'
    | 'gmail.readonly'
    | 'drive.readonly'
    | 'drive.metadata.readonly'
    | 'unsupported'
    | null;
  expiry: number | null;
  revision: string | null;
  account: string | null;
  card: string | null;
  today?: {
    start: number;
    end: number;
    partial: boolean;
    events: Array<{ title: string; start: number; end: number; busy: boolean; all_day: boolean }>;
  } | null;
  hosted: Array<{ connector: string; label: string; status: string }> | null;
};

export function connector(profile: string, request: ConnectorAction) {
  return invoke<ConnectorReport>('inspect_connector', { profile, request });
}
