import { foreground } from './activity';
import { ModelImport } from './model-import.svelte';
import { onMount } from 'svelte';
import { Conversation } from '../runtime';
import type { Services } from '../native';
import type { Profiles } from '../profiles';
import { Voice, type AudioGate } from '../voice';
import { Visualizer } from '../visualizer';

// A profile owns one view of its independent gateway. Modes only change presentation and guidance.
export function workspace(
  profiles: Profiles,
  drafts: Map<string, string>,
  services: Services,
  gate: AudioGate,
) {
  const { createRuntime, playbackSource, speech, wake, server } = services;
  const id = profiles.current.id;
  const session: Conversation = new Conversation(
    createRuntime(id, () => {
      if (profiles.current.id !== id) throw new Error('Assistant changed before submission.');
      if (profiles.mode?.route && profiles.mode.route.model !== session.snapshot?.model)
        throw new Error('Choose a compatible mode or reconnect the required model.');
      return (profiles.mode ?? profiles.current).guidance;
    }),
  );
  session.draft = drafts.get(id) ?? '';
  const voice = new Voice(
    speech,
    (text) => {
      if (profiles.current.id === id)
        session.draft += (session.draft && !/\s$/.test(session.draft) ? ' ' : '') + text;
    },
    gate,
    { engine: wake, profile: id, name: profiles.current.name },
  );
  const visualizer = new Visualizer(playbackSource, id);
  const activity = $derived(foreground(session, voice));
  function updatePlayback(visible: boolean) {
    visualizer.update(
      !activity &&
        !voice.muted &&
        !voice.speaking &&
        !voice.recording &&
        !voice.pending &&
        !session.operation &&
        !session.snapshot?.active_runs &&
        session.phase !== 'connecting' &&
        session.phase !== 'checking' &&
        !session.snapshot?.decisions &&
        !session.snapshot?.uncertain &&
        visible,
    );
  }
  onMount(() => {
    void session.connect();
    return () => {
      drafts.set(id, session.draft);
      visualizer.dispose();
      voice.dispose();
      session.dispose();
    };
  });
  return {
    id,
    importer: new ModelImport(server),
    session,
    voice,
    visualizer,
    get memoryPanel() {
      return {
        read: () => services.readMemory(id),
        saveSharing: (enabled: boolean) =>
          services.setPreferenceSharing(id, session.snapshot?.session ?? '', enabled),
        forget: () => services.forgetCounts(id),
        sessionKey: JSON.stringify([id, session.snapshot?.session]),
        provider: session.setup?.provider,
        profile: profiles.current.name,
        history: session.snapshot?.history,
        waiting: session.phase === 'checking' || session.phase === 'connecting' || !!session.operation,
      };
    },
    get contextPanel() {
      const current = session.snapshot;
      const usage = current?.context;
      return {
        session: current?.session ?? '',
        busy: !session.canSend,
        hasDraft: !!session.draft,
        handoff: usage?.handoff,
        observed: usage?.observed ?? null,
        lastInput: usage?.last_input ?? null,
        lastOutput: usage?.last_output ?? null,
        tokens: usage?.tokens ?? null,
        limit: usage?.limit ?? null,
        source: usage?.source ?? null,
      };
    },
    get surfaceScope() {
      return JSON.stringify([
        session.phase,
        session.snapshot?.session,
        session.operation,
        session.snapshot?.pending,
      ]);
    },
    submit(text: string, png?: string) {
      void session.send(text, png).then(voice.reader());
    },
    shortcut(e: KeyboardEvent, close: () => void, dictate: boolean) {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        if (this.audioActive) voice.stop();
        else close();
      }
      if (!e.repeat && e.altKey && e.code === 'KeyV' && dictate) {
        e.preventDefault();
        voice.toggle();
      }
    },
    get audioActive() {
      return voice.recording || voice.pending || voice.speaking || voice.transcribing;
    },
    get assistant() {
      return profiles.current.name + (profiles.mode ? ' · ' + profiles.mode.name : '');
    },
    get latest() {
      return (
        session.snapshot?.history
          .slice()
          .reverse()
          .find((line) => line.role === 'assistant')?.text ?? ''
      );
    },
    get activity() {
      return activity;
    },
    updatePlayback,
  };
}
