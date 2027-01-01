// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { Profiles } from '../profiles';
import { Conversation } from './session.svelte';
import { adapter, snapshot } from './session.fixture';

it('preserves a streaming operation and reconnects to its original pending decision after mode changes', async () => {
  localStorage.clear();
  const profiles = new Profiles();
  const id = profiles.install({
    schema: 1,
    version: 1,
    name: 'Sample',
    guidance: 'Base',
    pearl: '#ffffff',
    silver: '#777777',
    finish: 'matte',
    modes: [
      { id: 'one', name: 'One', guidance: 'Short' },
      { id: 'two', name: 'Two', guidance: 'Long', route: { model: 'local' } },
    ],
  });
  profiles.select(id);
  profiles.choose('one');
  const api = adapter();
  const conversation = new Conversation(api);
  const accepted: string[] = [];
  const settled = { ...snapshot, history: [{ role: 'assistant', text: 'Teal scarf' }], outcome: 'completed' };
  await conversation.connect();
  api.submit.mockImplementationOnce(async (operation, session, text, publish) => {
    accepted.push(profiles.mode?.guidance ?? '');
    publish({ operation, admission: 'a', text: 'Teal' });
    conversation.draft = 'unsent';
    expect(() => profiles.choose('two', 'unavailable')).toThrow(/model/i);
    expect(profiles.mode?.id).toBe('one');
    profiles.choose('two', 'local');
    profiles.choose('one');
    profiles.choose('two', 'local');
    expect(conversation.operation).toBe(operation);
    expect(conversation.snapshot?.session).toBe(session);
    expect(conversation.partial).toBe('Teal');
    expect(text).toBe('Question');
    return { ...settled, decisions: 1, pending: 'task' };
  });
  try {
    await conversation.send('Question');
    profiles.choose('one');
    profiles.choose('two', 'local');
    api.resume.mockResolvedValueOnce({ ...settled, decisions: 1, pending: 'task' });
    await conversation.connect();
    expect(conversation.canSend).toBe(false);
    expect(conversation.snapshot).toMatchObject({ pending: 'task', decisions: 1, session: 's' });
    expect(conversation.draft).toBe('unsent');
    expect(profiles.current.id).toBe(id);
    expect(api.submit).toHaveBeenCalledOnce();
    expect(api.cancel).not.toHaveBeenCalled();
    expect(api.resolve).not.toHaveBeenCalled();
    api.resume.mockResolvedValueOnce(settled);
    await conversation.connect();
    api.submit.mockImplementationOnce(async () => {
      accepted.push(profiles.mode?.guidance ?? '');
      return settled;
    });
    await conversation.send('Next');
    expect(accepted).toEqual(['Short', 'Long']);
    expect(conversation.snapshot?.history).toEqual(settled.history);
  } finally {
    conversation.dispose();
    localStorage.clear();
  }
});
