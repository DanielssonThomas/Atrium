<script lang="ts">
  import { tick } from 'svelte';
  import type { Archived as Entry } from '../native';
  import { ButtonAtom } from '../ui/button';

  let {
    disabled,
    list,
    reopen,
    fresh,
  }: {
    disabled: boolean;
    list: () => Promise<Entry[]>;
    reopen: (session: string) => Promise<void>;
    fresh: () => Promise<void>;
  } = $props();

  const destinations = { hermes: 'Hermes Local', chatgpt: 'ChatGPT', ollama: 'Ollama' };
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
  let view = $state<'closed' | 'library' | 'fresh'>('closed');
  let entries = $state.raw<Entry[]>([]);
  let choice = $state(0);
  let busy = $state(false);
  let error = $state('');
  const locked = $derived(disabled || busy);
  const selected = $derived(entries[choice - 1]);
  let trigger: HTMLButtonElement;
  let selector = $state<HTMLSelectElement>();
  let actions = $state<HTMLDivElement>();

  function focusCancel() {
    actions?.querySelector('button')?.focus();
  }

  function label(entry: Entry) {
    const changed = date.format(entry.changed * 1000);
    const count = entry.messages === 1 ? '1 message' : `${entry.messages} messages`;
    return `${changed} · ${destinations[entry.provider]} · ${entry.model} · ${count}`;
  }

  function close() {
    if (busy) return;
    view = 'closed';
    choice = 0;
    error = '';
    trigger?.focus();
  }

  async function showLibrary(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
    if (locked) return;
    if (view === 'library' && trigger === event.currentTarget) return close();
    if (view !== 'library') trigger = event.currentTarget;
    view = 'library';
    choice = 0;
    entries = [];
    error = '';
    busy = true;
    try {
      entries = await list();
    } catch {
      error = 'Could not load conversations.';
    } finally {
      busy = false;
    }
    await tick();
    if (entries.length) selector?.focus();
    else focusCancel();
  }

  async function newChat(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
    if (locked) return;
    trigger = event.currentTarget;
    view = 'fresh';
    choice = 0;
    error = '';
    await tick();
    focusCancel();
  }

  async function confirm() {
    if (locked || (view !== 'fresh' && !selected)) return;
    busy = true;
    error = '';
    try {
      if (view === 'fresh') await fresh();
      else await reopen(selected.session);
    } catch {
      error = view === 'fresh' ? 'Could not start a new chat.' : 'Could not reopen the conversation.';
    } finally {
      busy = false;
    }
    await tick();
    if (!error) close();
    else focusCancel();
  }
</script>

<section class="library" aria-label="Manage conversations">
  <div class="row">
    <ButtonAtom disabled={locked} aria-expanded={view === 'library'} onclick={showLibrary}
      >Conversations</ButtonAtom
    >
    <ButtonAtom disabled={locked} aria-expanded={view === 'fresh'} onclick={newChat}>New chat</ButtonAtom>
  </div>
  {#if view !== 'closed'}
    {#if view === 'library'}
      {#if entries.length}
        <select
          bind:this={selector}
          aria-label="Previous conversation"
          disabled={locked}
          bind:value={choice}
          onchange={() => (error = '')}
        >
          <option value={0}>Choose a conversation</option>
          {#each entries as entry, index (entry.session)}
            <option value={index + 1}>{label(entry)}</option>
          {/each}
        </select>
      {:else if busy}
        <span role="status">Loading conversations…</span>
      {:else if !error}
        <span role="status">No previous conversations.</span>
      {/if}
    {/if}
    {#if view === 'fresh' || selected}
      <span role="status">
        {view === 'fresh'
          ? 'Start with an empty history?'
          : `Reopen with ${destinations[selected.provider]} · ${selected.model}?`}
        Your draft stays in the composer.
      </span>
    {/if}
    {#if error}<span role="alert">{error}</span>{/if}
    <div class="row" bind:this={actions}>
      <ButtonAtom disabled={busy} onclick={close}>Cancel</ButtonAtom>
      {#if view === 'fresh' || selected}
        <ButtonAtom disabled={locked} onclick={confirm}
          >{view === 'fresh' ? 'Start new chat' : 'Reopen'}</ButtonAtom
        >
      {:else if error}
        <ButtonAtom disabled={locked} onclick={showLibrary}>Retry</ButtonAtom>
      {/if}
    </div>
  {/if}
</section>

<style>
  .library {
    width: min(100%, 680px);
    margin: 0 auto;
    max-height: 50%;
    overflow: auto;
    padding: 5px;
    color: var(--muted);
    overflow-wrap: anywhere;
  }
  .row {
    display: flex;
    gap: var(--space);
    flex-wrap: wrap;
  }
  select,
  span {
    display: block;
    width: 100%;
    margin: var(--space) 0;
  }
  [role='alert'] {
    color: var(--warning);
  }
</style>
