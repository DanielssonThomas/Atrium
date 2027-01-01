// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import type { ConnectorReport, Services } from '../../native';
import ConnectorsOrganism from './ConnectorsOrganism.svelte';

function local(): ConnectorReport {
  return {
    checked: Date.now(),
    skill: true,
    grant: 'gmail.readonly',
    revision: 'r1',
    expiry: Date.now() + 120000,
    account: null,
    card: null,
    hosted: null,
  };
}

function panel(profile: string, request: Services['connector']) {
  const target = document.createElement('div');
  const app = mount(ConnectorsOrganism, { target, props: { profile, name: profile, request } });
  flushSync();
  return {
    target,
    close: () => unmount(app),
    async click(label: string) {
      const button = [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
      expect(button, label).toBeDefined();
      button?.click();
      await tick();
      await tick();
    },
  };
}

it('separates inspection, connect and read, then discards evidence on denial or detach', async () => {
  const connected = { ...local(), account: 'demo@example.invalid' };
  const request = vi
    .fn<Services['connector']>()
    .mockResolvedValueOnce(local())
    .mockResolvedValueOnce(connected)
    .mockResolvedValueOnce({ ...connected, card: '7 messages · 4 threads' })
    .mockRejectedValueOnce(new Error('private details'))
    .mockResolvedValueOnce(local());
  const view = panel('A', request);
  try {
    expect(request).not.toHaveBeenCalled();
    await view.click('Inspect this profile');
    expect(view.target.textContent).toContain('gmail.readonly');
    expect(view.target.textContent).not.toContain('Approve read');
    await view.click('Connect');
    expect(view.target.textContent).toContain(connected.account);
    expect(view.target.querySelector('article')).toBeNull();
    await view.click('Approve read');
    expect(request).toHaveBeenLastCalledWith('A', {
      action: 'read',
      account: connected.account,
      revision: 'r1',
    });
    expect(view.target.querySelector('article')?.textContent).toContain('7 messages');
    await view.click('Reconnect');
    expect(view.target.textContent).toContain('Access unavailable');
    expect(view.target.textContent).not.toMatch(/7 messages|private details|Approve read|demo@/);
    await view.click('Inspect this profile');
    await view.click('Disconnect locally');
    expect(request).toHaveBeenCalledTimes(5);
    expect(view.target.textContent).toContain('Provider grants remain unchanged');
    expect(view.target.textContent).not.toContain('gmail.readonly');
  } finally {
    await view.close();
  }
});

it('ignores a late reply after leaving the tab and expires hosted reports without polling', async () => {
  vi.useFakeTimers();
  let resolve!: (value: ConnectorReport) => void;
  const request = vi
    .fn<Services['connector']>()
    .mockReturnValueOnce(
      new Promise<ConnectorReport>((complete) => {
        resolve = complete;
      }),
    )
    .mockResolvedValueOnce({
      ...local(),
      revision: null,
      grant: null,
      hosted: [{ connector: 'drive', label: 'Second', status: 'revoked' }],
    });
  const a = panel('A', request);
  await a.click('Check hosted accounts');
  await a.close();
  const b = panel('B', request);
  try {
    await b.click('Check hosted accounts');
    resolve({ ...local(), account: 'First' });
    await tick();
    expect(b.target.textContent).toContain('Second');
    expect(b.target.textContent).toContain('revoked');
    expect(b.target.textContent).not.toMatch(/First|Approve read/);
    await vi.advanceTimersByTimeAsync(61000);
    expect(b.target.textContent).not.toContain('Second');
    expect(request.mock.calls.map(([id]) => id)).toEqual(['A', 'B']);
  } finally {
    vi.useRealTimers();
    await b.close();
  }
});
