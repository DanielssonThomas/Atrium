<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Broker } from './broker';
  let { id, broker }: { id: string; broker: Broker } = $props();
  const shared = $derived(broker.shared);
  const active = $derived($shared === id);
  onDestroy(() => broker.share(''));
</script>

<button type="button" aria-pressed={active} onclick={() => broker.share(active ? '' : id)}
  >{active ? 'Stop sharing chart' : 'Share chart with client'}</button
>

<style>
  button {
    flex: none;
    white-space: nowrap;
  }
</style>
