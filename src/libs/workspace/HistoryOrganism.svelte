<script lang="ts">
  import { tick } from 'svelte';
  import type { Conversation } from '../runtime';

  import ConversationLibraryMolecule from './ConversationLibraryMolecule.svelte';
  import HistorySearchMolecule from './HistorySearchMolecule.svelte';

  let { session, assistant }: { session: Conversation; assistant: string } = $props();
  const id = $derived(session.snapshot?.session ?? '');
  const history = $derived(session.snapshot?.history ?? []);
  // Reset the editable query only when the conversation identity changes.
  let query = $state('');
  let conversation: string | undefined;
  $effect.pre(() => {
    const id = session.snapshot?.session;
    if (conversation !== id) {
      conversation = id;
      query = '';
    }
  });
  const term = $derived(query.trim().toLowerCase());
  const matches = $derived(term ? history.filter((line) => line.text.toLowerCase().includes(term)) : history);
  let log: HTMLElement;
  async function jump() {
    query = '';
    await tick();
    const row = log.querySelector<HTMLElement>('[data-reply-line]');
    log.focus();
    if (row) row.scrollIntoView?.({ block: 'nearest' });
    else log.scrollTop = log.scrollHeight;
  }
  $effect(() => {
    const changed = session.partial || session.snapshot?.history.length;
    if (changed && !term) log.scrollTop = log.scrollHeight;
  });
</script>

<div class="history">
  {#if id}
    {#key id}
      <ConversationLibraryMolecule
        disabled={!session.settled}
        list={() => session.conversations()}
        reopen={(target) => session.reopen(id, target)}
        fresh={() => session.restart(id)}
      />
    {/key}
  {/if}
  <HistorySearchMolecule bind:query count={matches.length} />
  {#if session.issue}
    <p role="alert">{session.issue}</p>
  {:else if session.snapshot?.uncertain}
    <p role="alert">Delivery is unconfirmed. Review the original turn in Connection before trying again.</p>
  {/if}
  {#if session.reply}<button type="button" onclick={jump}>Jump to reply</button>{/if}
  <section tabindex="-1" bind:this={log} aria-label="Conversation history" role="log">
    {#each matches as line}
      <article
        data-reply-line={session.reply?.index !== undefined && history[session.reply.index] === line
          ? true
          : undefined}
        class={{ own: line.role === 'user' }}
      >
        <strong>{line.role === 'user' ? 'You' : assistant}</strong>{line.text}
      </article>
    {:else}
      {#if term}<p>No matching messages.</p>{:else if !session.submitted}<p>
          Your conversation will appear here.
        </p>{/if}
    {/each}
    {#if session.submitted}<article class="own"><strong>You</strong>{session.submitted}</article>{/if}
    {#if session.partial}<article data-reply-line><strong>{assistant}</strong>{session.partial}</article>{/if}
    {#if session.snapshot?.decisions}<p>
        Review {session.snapshot.decisions} pending decisions in Hermes.
      </p>{/if}
    {#if session.snapshot?.outcome}<small>Last turn · {session.snapshot.outcome}</small>{/if}
  </section>
</div>

<style>
  .history {
    display: flex;
    flex-direction: column;
    position: absolute;
    inset: calc(44px + var(--corner)) max(8%, 60px) 118px;
  }
  section {
    overflow: auto;
    scrollbar-width: thin;
    padding: 0 12px;
  }
  article,
  p,
  small {
    display: block;
    max-width: 680px;
    margin: 16px auto;
    text-wrap: pretty;
    line-height: 1.6;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
  .own {
    background: #ffffff09;
    border: 1px solid #ffffff0f;
    border-radius: 18px;
    padding: 14px 20px;
  }
  strong {
    display: block;
    font-size: 12px;
    color: var(--muted);
    margin-bottom: 5px;
  }
  p,
  small {
    color: var(--muted);
    text-align: center;
  }
</style>
