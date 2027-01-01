<script lang="ts">
  import type { Pages } from './pages.svelte';
  import type { Placed } from './layout';

  let { card, pages }: { card: Placed; pages: Pages } = $props();
  const page = $derived(pages.get(card.id));
  const source = $derived(card.content.source);
  const target = $derived.by(() => {
    if (source === 'atrium:sample') return 'Atrium local sample';
    try {
      const url = new URL(source);
      if (
        url.protocol === 'https:' &&
        !url.username &&
        !url.password &&
        url.hostname.includes('.') &&
        !/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) &&
        !/\.(localhost|local|internal|invalid|test)$|\.$/.test(url.hostname)
      )
        return url.href;
    } catch {
      /* No trusted web address. */
    }
    return '';
  });
</script>

<div class="body">
  {#if page}
    <div class="status">
      {#if page.receipt?.denied}
        <span title="External navigation and permissions blocked. Close this card and review the destination."
          >Blocked · review source</span
        >
      {:else}
        <span title={target}
          >{page.receipt?.status === 'ready'
            ? 'Private'
            : page.receipt?.status === 'failed'
              ? 'Unavailable'
              : 'Loading'} · {target}</span
        >
      {/if}
    </div>
    <div data-page>
      {#if page.receipt?.status === 'failed'}
        <button type="button" onclick={() => pages.open(card)}>Retry page</button>
      {/if}
    </div>
  {:else}
    <div class="review">
      {#if target}
        <bdi>{target}</bdi>
        <button type="button" onclick={() => pages.open(card)}>Open private page</button>
        <small>Same origin only. Device permissions, pop-ups and downloads are blocked.</small>
      {:else}
        <span>Page unavailable. Ask for a public HTTPS address.</span>
      {/if}
    </div>
  {/if}
</div>

<style>
  .body {
    display: grid;
    grid-template-rows: 24px minmax(0, 1fr);
    min-height: 0;
  }
  .review {
    grid-row: 1/-1;
    padding: 6px 12px;
    overflow: auto;
    overflow-wrap: anywhere;
    font-size: 13px;
  }
  button,
  small {
    display: block;
    margin: 6px 0;
  }
  .status {
    font-size: 12px;
    padding: 2px 9px;
    color: var(--muted);
    min-width: 0;
  }
  .status span {
    overflow: hidden;
    display: block;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  [data-page] {
    margin: 0 3px 4px;
    overflow: auto;
  }
</style>
