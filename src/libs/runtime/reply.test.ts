import { expect, it } from 'vitest';
import { Conversation } from './session.svelte';
import { adapter, snapshot } from './session.fixture';

const user = { role: 'user', text: 'Question' };
const reply = { role: 'assistant', text: 'Same' };
const answer = { ...snapshot, outcome: 'completed', history: [user, reply] };

it('projects admitted replacements and one distinct reply for each identical direct turn', async () => {
  const api = adapter(),
    session = new Conversation(api);
  await session.connect();
  api.submit.mockImplementationOnce(async (operation, _, __, publish) => {
    publish({ operation, admission: 'a', text: 'a' });
    publish({ operation, admission: 'a', text: 'ab' });
    publish({ operation, admission: 'b', text: 'other turn' });
    publish({ operation: 'stale', admission: 'a', text: 'old' });
    expect(session.reply).toMatchObject({ operation, text: 'ab', state: 'streaming' });
    return answer;
  });
  expect(await session.send(user.text)).toBe('Same');
  const first = session.reply;
  expect(first).toMatchObject({ state: 'complete', text: 'Same' });
  api.submit.mockResolvedValueOnce({ ...answer, history: [...answer.history, ...answer.history] });
  expect(await session.send(user.text)).toBe('Same');
  expect(session.reply?.operation).not.toBe(first?.operation);
  expect(api.submit).toHaveBeenCalledTimes(2);
  await session.restart(snapshot.session);
  expect(session.reply).toBeUndefined();
  session.dispose();
});

it('withholds old prose on action only, interrupted, pending and unverified outcomes', async () => {
  const api = adapter(),
    session = new Conversation(api);
  api.resume.mockResolvedValueOnce(answer);
  await session.connect();
  expect(session.reply).toBeUndefined();
  const action = { ...answer, history: [...answer.history, user] };
  api.submit.mockResolvedValueOnce(action);
  expect(await session.send(user.text)).toBeUndefined();
  expect(session.reply).toMatchObject({ state: 'complete', text: '' });
  api.submit.mockResolvedValueOnce({
    ...action,
    history: [...action.history, { ...user, text: 'someone else' }, reply],
  });
  expect(await session.send(user.text)).toBeUndefined();
  expect(session.reply?.state).toBe('review');
  api.submit.mockImplementationOnce(async (operation, _, __, publish) => {
    publish({ operation, admission: 'c', text: 'incomplete' });
    return { ...action, outcome: 'interrupted' };
  });
  await session.send(user.text);
  expect(session.reply).toMatchObject({ state: 'interrupted', text: 'incomplete' });
  api.submit.mockResolvedValueOnce({ ...action, decisions: 1, pending: 'pending' });
  await session.send(user.text);
  expect(session.reply?.state).toBe('decision');
  api.resume.mockResolvedValueOnce(answer);
  await session.connect();
  expect(session.reply?.state).toBe('review');
  expect(api.submit).toHaveBeenCalledTimes(4);
  session.dispose();
});

it('keeps lost progress incomplete and clears it on a session replacement', async () => {
  const api = adapter(),
    session = new Conversation(api);
  await session.connect();
  api.submit.mockImplementationOnce(async (operation, _, __, publish) => {
    publish({ operation, admission: 'a', text: 'draft answer' });
    throw Error('lost');
  });
  await session.send('hello');
  expect(session.reply).toMatchObject({ state: 'unknown', text: 'draft answer' });
  api.resume.mockResolvedValueOnce({ ...answer, uncertain: true });
  await session.connect();
  expect(session.reply?.state).toBe('unknown');
  api.resume.mockResolvedValueOnce({ ...answer, session: 'other' });
  await session.connect();
  expect(session.reply).toBeUndefined();
  expect(api.submit).toHaveBeenCalledOnce();
  session.dispose();
});

it('retains the interrupted turn on cancellation and ignores completion after disposal', async () => {
  const api = adapter();
  const session = new Conversation(api);
  await session.connect();
  api.submit.mockImplementationOnce(async (operation, _, __, publish) => {
    publish({ operation, admission: 'a', text: 'half' });
    await session.stop();
    expect(api.cancel).toHaveBeenCalledExactlyOnceWith(operation, false);
    return { ...answer, outcome: 'cancelled' };
  });
  expect(await session.send(user.text)).toBeUndefined();
  expect(session.reply).toMatchObject({ state: 'cancelled', text: 'half' });
  api.submit.mockImplementationOnce(async (operation, _, __, publish) => {
    session.dispose();
    publish({ operation, admission: 'b', text: 'stale' });
    return answer;
  });
  expect(await session.send(user.text)).toBeUndefined();
  expect(session.reply).toBeUndefined();
  expect(api.submit).toHaveBeenCalledTimes(2);
});

it('accepts backend context only for the confirmed submitted row', async () => {
  const api = adapter();
  const session = new Conversation(api);
  await session.connect();
  const contextual = {
    ...answer,
    submitted_index: 0,
    history: [{ ...user, text: 'Reviewed handoff\n\nUser message:\nQuestion' }, reply],
  };
  api.submit.mockResolvedValueOnce(contextual);
  expect(await session.send(user.text)).toBe(reply.text);
  expect(session.reply).toMatchObject({ state: 'complete', text: reply.text });
  api.submit.mockResolvedValueOnce({
    ...contextual,
    history: [...contextual.history, ...contextual.history],
  });
  expect(await session.send(user.text)).toBeUndefined();
  expect(session.reply?.state).toBe('review');
  session.dispose();
});
