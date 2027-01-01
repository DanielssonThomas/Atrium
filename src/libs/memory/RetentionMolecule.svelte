<script lang="ts">
  import { onDestroy } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  let { forget, onClear }: { forget: () => Promise<void>; onClear: () => void } = $props();
  let confirm = $state(false);
  let busy = $state(false);
  let error = $state(false);
  let active = true;
  onDestroy(() => {
    active = false;
  });
  async function clear() {
    if (!confirm || busy) return;
    busy = true;
    error = false;
    try {
      await forget();
      if (active) onClear();
    } catch {
      error = true;
    } finally {
      busy = false;
    }
  }
</script>

{#if confirm}
  <p>
    Remove this assistant’s dated memory counts across all stores, including earlier counts? Entries in Hermes
    and usage statistics stay intact. The next visit can record a new observation.
  </p>
  <ButtonAtom disabled={busy} onclick={() => (confirm = false)}>Keep counts</ButtonAtom>
  <ButtonAtom disabled={busy} onclick={clear}>Clear counts</ButtonAtom>
  {#if error}<p role="alert">Could not clear the counts. Try again when the conversation is idle.</p>{/if}
{:else}
  <ButtonAtom
    onclick={() => {
      error = false;
      confirm = true;
    }}>Clear observed counts…</ButtonAtom
  >
{/if}
