import { Channel, invoke } from '@tauri-apps/api/core';

type Request = { id: string; name: string; args: unknown; deadline: number };
export const workspace = {
  async connect(
    profile: string,
    tools: object[],
    dispatch: (name: string, args: unknown) => object,
    closed: () => void,
  ) {
    const channel = new Channel<Request | { closed: true }>();
    let attached = true;
    const binding = crypto.randomUUID();
    channel.onmessage = (request) => {
      if ('closed' in request) {
        attached = false;
        closed();
        return;
      }
      const { id, name, args, deadline } = request;
      if (!attached || Date.now() >= deadline) return;
      let result: object = { status: 'unknown' };
      try {
        result = dispatch(name, args);
      } finally {
        void invoke('workspace_reply', { binding, id, result }).catch(() => {});
      }
    };
    if (!(await invoke<boolean>('workspace_connect', { profile, binding, tools, channel }))) return;
    if (!attached) return;
    return () => {
      attached = false;
      void invoke('workspace_disconnect', { binding }).catch(() => {});
    };
  },
};
