import { describe, it, vi, expect } from 'vitest';
import { invoke } from '@tauri-apps/api/core';
import { createRuntime, readMemory } from './runtime';
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), Channel: class {} }));
describe('renderer profile binding', () => {
  it('pins the profile and captures effective guidance on each dispatch', async () => {
    let mode = 'quiet';
    const a = createRuntime('first', () => mode);
    const b = createRuntime('second', () => '');
    await a.submit('1', 'same', 'hi', () => {});
    mode = 'clear';
    await b.inspect();
    await a.submit('2', 'same', 'next', () => {});
    await a.cancel('2', false);
    await readMemory('second');
    expect(vi.mocked(invoke).mock.calls).toEqual([
      ['send_turn', expect.objectContaining({ profile: 'first', session: 'same', guidance: 'quiet' })],
      ['inspect_runtime', { profile: 'second' }],
      ['send_turn', expect.objectContaining({ profile: 'first', session: 'same', guidance: 'clear' })],
      ['cancel_turn', { profile: 'first', operation: '2', recovered: false }],
      ['memory_report', { profile: 'second' }],
    ]);
  });
});
