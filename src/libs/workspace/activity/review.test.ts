// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import Activity from './ActivityOrganism.svelte';
import type { Voice } from '../../voice';
import type { Services } from '../../native';

const oid = 'a'.repeat(40);
const checked = Date.now();
const account = 'sample@example.invalid';
const report = {
  checked,
  grant: 'calendar.readonly',
  expiry: checked + 120000,
  revision: 'example',
  account,
};
const first = new Date();
first.setHours(8, 0, 0, 0);
const hour = 3600000;
const start = new Date(first).setHours(0);
const end = new Date(first).setHours(24);
const today = {
  start,
  end,
  events: ['Morning', 'Another', 'Free'].map((title, i) => ({
    title,
    start: +first + (i * hour) / 2,
    end: +first + hour * 2,
    busy: i !== 2,
    all_day: false,
  })),
  partial: false,
};

const target = document.body;
let app: ReturnType<typeof mount>;
afterEach(async () => {
  await unmount(app);
  target.innerHTML = '';
});
async function open() {
  const connector = vi.fn().mockResolvedValue(report);
  const kanban = vi.fn().mockResolvedValue(null);
  const services = {
    kanban,
    connector,
    governance: vi.fn(async () => ({ receipts: [] })),
  } as unknown as Services;
  const voice = {
    canSpeak: true,
    preferences: { silent: false },
    read: vi.fn(),
    stop: vi.fn(),
    speech: { selectedVoice: {} },
  };
  const props = { profile: 'atrium', name: 'Atrium', services, voice: voice as unknown as Voice };
  app = mount(Activity, { target, props });
  flushSync();
  await tick();
  return { connector, kanban, voice };
}
async function press(name: string) {
  const b = [...target.querySelectorAll('button')].find((x) => x.textContent.trim() === name);
  expect(b, name).toBeDefined();
  b?.focus();
  b?.click();
  await tick();
  await tick();
  flushSync();
}

it('reads a scoped day only after review, reports overlaps, then clears on failure even in clean view', async () => {
  const { connector, kanban, voice } = await open();
  expect(connector).not.toHaveBeenCalled();
  await press('Check calendar account');
  expect(target.textContent).toContain(account);
  expect(connector.mock.calls.map((c) => c[1].action)).toEqual(['inspect', 'connect']);
  connector.mockResolvedValueOnce({ ...report, today });
  await press('Read today');
  expect(connector).toHaveBeenLastCalledWith('atrium', { action: 'today', account, revision: 'example' });
  expect(target.textContent).toContain('Morning');
  expect(target.textContent).toContain('Another');
  expect(target.textContent).toMatch(/1\s+conflict in/);
  expect(target.textContent).toContain(Intl.DateTimeFormat().resolvedOptions().timeZone);
  expect(voice.read).not.toHaveBeenCalled();
  await press('Read first conflict aloud');
  expect(voice.read).toHaveBeenCalledWith(
    expect.stringMatching(/Morning overlaps Another.*moving one block/),
  );
  connector.mockRejectedValueOnce(Error('secret'));
  await press('Read today');
  await press('Clean view');
  expect(target.textContent).toContain('Calendar unavailable');
  expect(target.textContent).not.toContain('Morning');
  expect(target.textContent).not.toContain('secret');
  await press('Preview check');
  expect(kanban.mock.calls.map((c) => c[1])).toEqual(['status']);
  await press('Dismiss');
  expect(kanban).toHaveBeenCalledOnce();
});

async function project(headRefOid: string) {
  const run = {
    __typename: 'CheckRun',
    name: 'windows',
    status: 'COMPLETED',
    conclusion: 'FAILURE',
    completedAt: new Date(checked).toISOString(),
  };
  const contexts = { totalCount: 1, nodes: [run] };
  const pullRequest = {
    title: 'Update',
    number: 10,
    state: 'OPEN',
    updatedAt: run.completedAt,
    headRefOid,
    closingIssuesReferences: {
      totalCount: 1,
      nodes: [
        {
          number: 12,
          title: 'Blocker',
          state: 'OPEN',
          updatedAt: run.completedAt,
          repository: { nameWithOwner: 'demo/repo' },
        },
      ],
    },
    commits: { nodes: [{ commit: { oid, statusCheckRollup: { contexts } } }] },
  };
  const input = target.querySelector('input[type=file]');
  expect(input).toBeTruthy();
  const data = JSON.stringify({ data: { repository: { nameWithOwner: 'demo/repo', pullRequest } } });
  Object.defineProperty(input, 'files', {
    value: [{ size: data.length, name: 'project.json', text: async () => data }],
    configurable: true,
  });
  input?.dispatchEvent(new Event('change', { bubbles: true }));
  await tick();
  await tick();
  flushSync();
}

it('keeps test failures and the exact operation decision accessible without dispatching from a file', async () => {
  const { kanban } = await open();
  await project(oid);
  expect(target.textContent).toContain('Blocker');
  expect(target.textContent).toContain(oid);
  await press('Clean view');
  expect(target.textContent).toContain('FAILURE');
  await press('Preview check');
  expect(kanban).toHaveBeenCalledOnce();
  kanban.mockResolvedValueOnce({
    operation: 'one',
    phase: 'completed',
    samples: 6,
    approved_at: checked / 1000,
    revision: oid,
  });
  await press('Approve check');
  expect(kanban).toHaveBeenLastCalledWith('atrium', 'start', null, oid);
  expect(target.querySelector('[aria-label="Decision receipt"]')?.textContent).toContain('one');
  await project('b'.repeat(40));
  expect(target.textContent).toContain('Project unavailable');
  expect(target.textContent).not.toContain('Blocker');
  expect(kanban).toHaveBeenCalledTimes(2);
});
