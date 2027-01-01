<script lang="ts">
  import type { Conversation } from '../runtime';
  let { session, assistant }: { session: Conversation; assistant: string } = $props();
  let log: HTMLElement;
  $effect(() => {
    const changed = session.partial || session.snapshot?.history.length;
    if (changed) log.scrollTop = log.scrollHeight;
  });
</script>

<section bind:this={log} aria-label="Conversation history" role="log">
  {#each session.snapshot?.history ?? [] as line}
    <article class={{ own: line.role === 'user' }}>
      <strong>{line.role === 'user' ? 'You' : assistant}</strong>{line.text}
    </article>
  {:else}
    {#if !session.submitted}<p>Your conversation will appear here.</p>{/if}
  {/each}
  {#if session.submitted}<article class="own"><strong>You</strong>{session.submitted}</article>{/if}
  {#if session.partial}<article><strong>{assistant}</strong>{session.partial}</article>{/if}
  {#if session.snapshot?.decisions}<p>
      Review {session.snapshot.decisions} pending decisions in Hermes.
    </p>{/if}
  {#if session.snapshot?.outcome}<small>Last turn · {session.snapshot.outcome}</small>{/if}
</section>

<style>
  section {
    position: absolute;
    inset: calc(44px + var(--corner)) max(8%, 60px) 118px;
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
