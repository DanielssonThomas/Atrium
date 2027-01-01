import type { Conversation } from '../runtime';
import type { Voice } from '../voice';

export function foreground(session: Conversation, voice: Voice) {
  if (voice.listening) return 'listening';
  if (voice.talking) return 'talking';
  if (session.active || voice.transcribing) return 'thinking';
  return null;
}

export function activityLabel(session: Conversation, voice: Voice) {
  const state = foreground(session, voice);
  const parts = [session.label];
  if (state === 'listening') parts.push('Listening locally');
  if (voice.talking) parts.push('Talking');
  if (session.phase === 'ready' && !session.snapshot?.uncertain && session.active) {
    if (state === 'thinking' && session.label !== 'Thinking' && !session.stopping) parts.push('Thinking');
    const snapshot = session.snapshot;
    const runs = snapshot && 'active_runs' in snapshot ? snapshot.active_runs : null;
    if (typeof runs === 'number' && runs > 0) parts.push(runs === 1 ? '1 active run' : `${runs} active runs`);
  }
  return parts.join(' · ');
}
