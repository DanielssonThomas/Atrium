<script lang="ts">
  import type { Compression } from '../native';
  import { ButtonAtom } from '../ui/button';

  let {
    session,
    busy,
    renew,
    compression,
    refresh,
  }: {
    session: string;
    busy: boolean;
    renew?: (expected: string, note: string) => Promise<void>;
    compression?: (expected: string, percent?: number, previous?: number) => Promise<Compression>;
    refresh?: () => Promise<void>;
  } = $props();
  let action = $state<'renew' | 'compress'>();
  let note = $state('');
  let percent = $state<number>();
  let policy = $state<Compression>();
  let pending = $state(false);
  let error = $state('');
  let saved = $state(false);
  const blocked = $derived(busy || pending || !session);
  const valid = $derived(!!note.trim() && new TextEncoder().encode(note.trim()).length <= 4096);
  function close() {
    action = undefined;
    error = '';
    saved = false;
    note = '';
    policy = undefined;
    percent = undefined;
  }
  async function run(task: () => Promise<void>) {
    if (blocked) return;
    pending = true;
    error = '';
    try {
      await task();
    } catch (e) {
      error = String(e);
    } finally {
      pending = false;
    }
  }
  function submit() {
    const send = renew;
    if (send && valid) void run(() => send(session, note.trim()));
  }
  function review(save = false) {
    action = 'compress';
    if (!compression) return;
    const load = compression;
    void run(async () => {
      saved = false;
      policy = await load(session, save ? percent : undefined, save ? policy?.ratio : undefined);
      percent = Math.round(policy.ratio * 100);
      saved = save;
    });
  }
</script>

<div class="options">
  {#if !action}
    <ButtonAtom disabled={blocked} onclick={() => (action = 'renew')}>Preserve and renew…</ButtonAtom>
    <ButtonAtom disabled={blocked} onclick={() => review()}>Compress with Hermes…</ButtonAtom>
    {#if refresh}<ButtonAtom disabled={blocked} onclick={() => refresh?.()}>Refresh context</ButtonAtom>{/if}
  {:else}
    {#if action === 'renew'}
      <p>
        Start a new local conversation. Only your reviewed note carries over. Approvals stay in the original
        conversation and your draft is kept.
      </p>
      <label
        >Handoff note
        <textarea
          rows="5"
          bind:value={note}
          maxlength="4096"
          disabled={pending}
          placeholder="Goal, decisions, evidence, unreported outcomes and next steps"
        ></textarea></label
      >
      <small>The next message you send includes this note in Hermes history. Automatic renewal is off.</small>
      {#if note && !valid}<small>Enter a nonempty note up to 4 KiB.</small>{/if}
      <ButtonAtom disabled={blocked || !valid || !renew} onclick={submit}>Renew conversation</ButtonAtom>
    {:else}
      <p>
        Hermes can replace earlier messages with a summary that may omit details. This changes automatic
        compression settings for the local profile. No summary runs now.
      </p>
      <label
        >Compression threshold (%)
        <input
          type="number"
          min="1"
          max="99"
          step="1"
          bind:value={percent}
          disabled={pending || !policy}
        /></label
      >
      {#if policy}
        <small
          >Configured · {policy.enabled ? 'On' : 'Off'} · {Math.round(policy.ratio * 100)}% default · {Math.round(
            policy.selected * 100,
          )}% for this model
          {policy.cap ? ' · ' + policy.cap.toLocaleString() + ' token cap' : ''}. Hermes can adjust the
          trigger for window size and output space.</small
        >
        <ButtonAtom
          disabled={blocked ||
            !Number.isInteger(percent) ||
            !percent ||
            percent < 1 ||
            percent > 99 ||
            percent === policy.ratio * 100}
          onclick={() => review(true)}>Save threshold</ButtonAtom
        >
        {#if saved}<small role="status"
            >Saved. Open a new conversation for the updated profile settings.</small
          >{/if}
      {:else if pending}
        <small role="status">Reading settings…</small>
      {/if}
    {/if}
    <ButtonAtom disabled={pending} onclick={close}>Back</ButtonAtom>
    {#if error}<p role="alert">{error}</p>{/if}
  {/if}
</div>

<style>
  .options {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: 10px;
    margin-block: 12px;
  }
  label {
    width: 100%;
  }
  textarea,
  input {
    display: block;
    width: 100%;
    margin-top: 6px;
    border: 1px solid var(--line);
    background: var(--panel);
    color: inherit;
    border-radius: 8px;
    padding: 8px;
    font: inherit;
  }
  textarea {
    resize: vertical;
  }
  p {
    margin: 0;
    line-height: 1.4;
  }
  small {
    color: var(--muted);
    line-height: 1.5;
  }
</style>
