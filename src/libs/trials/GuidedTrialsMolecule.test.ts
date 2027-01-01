// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { trialProps } from './testProps.svelte';
import GuidedTrialsMolecule from './GuidedTrialsMolecule.svelte';
import { downloadCsv } from '../memory';
vi.mock('../memory', () => ({ downloadCsv: vi.fn() }));

it('only scores completed attempts, supports correction and exports no identity', async () => {
  const props = trialProps();
  const target = document.createElement('div');
  const app = mount(GuidedTrialsMolecule, {
    target,
    props: {
      get hits() {
        return props.hits;
      },
      get active() {
        return props.active;
      },
      calibrated: false,
      phrase: 'Private example',
    },
  });
  const click = (label: string) => {
    const button = [...target.querySelectorAll('button')].find((btn) => btn.textContent?.trim() === label);
    if (!button) throw Error(label);
    button.click();
    flushSync();
  };
  try {
    flushSync();
    click('Start attempt');
    props.hits = 12;
    flushSync();
    click('Finish attempt');
    expect(target.textContent).toContain('1 extra hit');
    click('Undo last');
    click('Start attempt');
    click('Finish attempt');
    expect(target.textContent).toContain('Missed 1 of 1');
    click('Start attempt');
    props.active = false;
    flushSync();
    expect(target.textContent).toContain('interrupted');
    click('Export attempts');
    const csv = vi.mocked(downloadCsv).mock.calls[0][1];
    expect(csv).not.toContain('Private example');
    expect(csv.split('\n')).toHaveLength(2);
    expect(csv).toMatch(/,false,0,1,0,0$/);
  } finally {
    await unmount(app);
  }
});
