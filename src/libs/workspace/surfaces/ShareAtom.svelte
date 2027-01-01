<script lang="ts">
  import { onDestroy } from 'svelte';
  let { id, share }: { id: string; share: (id: string) => void } = $props();
  let active = $state(false);
  onDestroy(() => share(''));
</script>

<button
  type="button"
  aria-pressed={active}
  onclick={() => {
    active = !active;
    share(active ? id : '');
  }}>{active ? 'Stop sharing chart' : 'Share chart with client'}</button
>

<style>
  button {
    flex: none;
    white-space: nowrap;
  }
</style>
