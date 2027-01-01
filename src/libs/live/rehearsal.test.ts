import { expect, it, vi } from 'vitest';
import { Rehearsal } from './rehearsal.svelte';
import type { RehearsalReport } from '../native';

const period = { settled: 0, reserved: 20000, remaining: 10000, reset: '2027-01-02', warned: true };
const opened: RehearsalReport = {
  day: period,
  fresh: false,
  month: period,
  elapsed: 0,
  session: 'generation',
  operation: null,
  warning: true,
  reason: '',
  zone: 'UTC',
  last: '',
  proposed: 20000,
};

it('clears simulated input and speech on ambiguous admission without a retry', async () => {
  const broker = vi
    .fn()
    .mockResolvedValueOnce(opened)
    .mockResolvedValueOnce(opened)
    .mockRejectedValueOnce(Error('lost'))
    .mockResolvedValueOnce({ ...opened, session: null });
  const trial = new Rehearsal('profile', broker);
  await trial.start();
  expect(trial.message).toMatch(/warning/);
  await trial.poll(true);
  expect(trial.generation).toBe('generation');
  expect(trial.speaking).toBe(true);
  await trial.delegate();
  expect(trial.generation).toBe('');
  expect(trial.speaking).toBe(false);
  await trial.poll();
  expect(broker).toHaveBeenCalledTimes(4);
  expect(broker).toHaveBeenLastCalledWith({ action: 'stop', session: 'generation' });
});

it('closes a start that arrives after local return without restoring cues', async () => {
  const broker = vi.fn().mockResolvedValue(opened);
  const trial = new Rehearsal('profile', broker);
  const response = trial.start();
  trial.stop();
  await response;
  expect(trial.generation).toBe('');
  expect(broker).toHaveBeenLastCalledWith({ action: 'stop', session: 'generation' });
});
