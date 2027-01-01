import { Channel, invoke } from '@tauri-apps/api/core';

import { listen } from '@tauri-apps/api/event';

type Bounds = { x: number; y: number; width: number; height: number };
export type BrowserSlot = { instance: string; source: string; bounds: Bounds | null; focus: boolean };
export type BrowserReceipt = {
  instance: string;
  status: 'loading' | 'ready' | 'failed';
  focused: boolean;
  bounds: Bounds | null;
  denied: boolean;
};
export type BrowserLayout = (slots: BrowserSlot[]) => Promise<BrowserReceipt[]>;
type Connection = (() => void) & {
  layout?: BrowserLayout;
  watch?: (refresh: () => void) => Promise<() => void>;
};

type Request = { id: string; name: string; args: unknown; deadline: number };
export const workspace = {
  async connect(
    profile: string,
    tools: object[],
    dispatch: (name: string, args: unknown) => object,
    closed: () => void,
  ): Promise<Connection | undefined> {
    const channel = new Channel<Request | { closed: true }>();
    let attached = true;
    const binding = crypto.randomUUID();
    channel.onmessage = async (request) => {
      if ('closed' in request) {
        disconnect();
        closed();
        return;
      }
      const { id, name, args, deadline } = request;
      if (!attached || Date.now() >= deadline) return;
      let result: object = { status: 'unknown' };
      try {
        result = await dispatch(name, args);
      } finally {
        void invoke('workspace_reply', { binding, id, result }).catch(() => {});
      }
    };
    const disconnect: Connection = () => {
      attached = false;
      void invoke('workspace_disconnect', { binding }).catch(() => {});
    };
    disconnect.layout = (slots) => invoke('workspace_browsers', { binding, slots });
    disconnect.watch = (refresh) => listen('browser-status', refresh);
    if (!(await invoke<boolean>('workspace_connect', { profile, binding, tools, channel }))) return;
    if (!attached) return;
    return disconnect;
  },
};
