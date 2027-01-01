import { expect, it, vi } from 'vitest';
import { Client, type Envelope } from '../live';
import { adapter, snapshot } from './session.fixture';

function fixture() {
  const hermes = adapter();
  const reserve = vi.fn(async () => 'operation');
  const send = vi.fn();
  const disclose = vi.fn<(id: string, result: string) => string | null>(() => null);
  const settle = vi.fn(async () => {});
  const close = vi.fn();
  const client = new Client('profile', 's', hermes, { reserve, send, settle, close, disclose });
  const event: Envelope = {
    type: 'session.delegation.created',
    offset_ms: 42,
    delegation: { id: 'item', target: 'client' },
  };
  return { hermes, reserve, send, settle, close, client, event, disclose };
}
it('pins one operation across corrections, interrupted output and a late Hermes result', async () => {
  const { hermes, reserve, send, settle, close, client, event } = fixture();
  let finish!: (s: typeof snapshot) => void;
  hermes.submit.mockImplementation(() => new Promise((r) => (finish = r)));
  client.open('a');
  client.transcript('a', 42, 'Check the lake');
  client.created('a', event);
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'session.thinking.append', content: '', delegation_id: 'item' }),
  );
  client.transcript('a', 42, 'Check the lake path');
  const first = client.confirm('a', 'item');
  client.created('a', event);
  await client.confirm('a', 'item');
  await vi.waitFor(() => expect(hermes.submit).toHaveBeenCalledOnce());
  expect(hermes.submit).toHaveBeenCalledWith('operation', 's', 'Check the lake path', expect.any(Function));
  expect(reserve).toHaveBeenCalledOnce();
  client.transcript('a', 42, 'unsubmitted');
  client.stop();
  client.stop();
  expect(close).toHaveBeenCalledOnce();
  expect(client.draft).toBe('unsubmitted');
  client.open('b');
  client.transcript('a', 42, 'late');
  expect(client.draft).toBe('unsubmitted');
  finish({ ...snapshot, history: [{ role: 'assistant', text: 'Path open' }], outcome: 'completed' });
  await first;
  expect(client.results.get('operation')).toBe('Path open');
  expect(hermes.cancel).not.toHaveBeenCalled();
  expect(hermes.resolve).not.toHaveBeenCalled();
  expect(settle).toHaveBeenCalledOnce();
  expect(send).toHaveBeenCalledOnce();
});

it('does not resume paid audio or replay ambiguous work after acknowledgment loss', async () => {
  const { hermes, reserve, client, event } = fixture();
  hermes.submit.mockRejectedValueOnce(Error('lost'));
  client.open('a');
  client.transcript('a', 42, 'Check');
  client.created('a', event);
  await client.confirm('a', 'item');
  client.open('b');
  client.transcript('b', 42, 'Check');
  client.created('b', event);
  await client.confirm('b', 'item');
  expect(hermes.submit).toHaveBeenCalledOnce();
  expect(reserve).toHaveBeenCalledOnce();
  expect(client.pending).toBe('operation');
  expect(client.results.size).toBe(0);
});

it('sends only approved confirmed context to the same conversation and no managed Responses work', async () => {
  const { hermes, send, client, event, disclose } = fixture();
  disclose.mockReturnValueOnce('Teal');
  hermes.submit.mockResolvedValue({
    ...snapshot,
    history: [{ role: 'assistant', text: 'Teal' }],
    outcome: 'completed',
  });
  client.open('a');
  client.dialogue('a', 'one', 'My scarf', 'Teal', true);
  client.dialogue('a', 'one', 'My scarf', 'Teal', true);
  client.dialogue('a', 'two', 'private', 'not shared', false);
  client.transcript('a', 42, 'Color?');
  client.created('a', { ...event, delegation: { id: 'x', target: 'responses' } });
  await client.confirm('a', 'x');
  expect(hermes.submit).not.toHaveBeenCalled();
  client.created('a', event);
  await client.confirm('a', 'item');
  const text = hermes.submit.mock.calls[0][2];
  expect(text.match(/My scarf/g)).toHaveLength(1);
  expect(text).not.toContain('private');
  expect(send).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: 'session.commentary.append', delegation_id: 'item', content: 'Teal' }),
  );
});

it('refuses another utterance, keeps private receipts local, and accepts settlement once', async () => {
  const { hermes, send, settle, client, event } = fixture();
  client.open('a');
  client.transcript('a', 44, 'other');
  client.created('a', event);
  await client.confirm('a', 'item');
  expect(hermes.submit).not.toHaveBeenCalled();
  client.transcript('a', 42, 'reviewed');
  hermes.submit.mockResolvedValue({
    ...snapshot,
    history: [{ role: 'assistant', text: 'Sensitive result' }],
    outcome: 'completed',
  });
  await client.confirm('a', 'item');
  await client.complete('a', 'item', 'operation', 'replayed');
  expect(settle).toHaveBeenCalledOnce();
  expect(send).toHaveBeenCalledOnce();
  expect(client.results.get('operation')).toBe('Sensitive result');
  expect(client.open('a')).toBe(false);
});
