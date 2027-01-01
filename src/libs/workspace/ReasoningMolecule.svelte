<script lang="ts">
  import { onMount } from 'svelte';
  import { ButtonAtom } from '../ui/button';

  import type { Reasoning as Policy } from '../native';
  let {
    disabled,
    read,
    apply,
  }: {
    disabled: boolean;
    read: () => Promise<Policy>;
    apply: (effort: string) => Promise<Policy>;
  } = $props();

  let policy = $state<Policy>();
  let selected = $state('');
  let busy = $state(false);
  let failure = $state('');
  let locked = $derived(disabled || busy);
  let canApply = $derived(
    !locked && selected && policy?.levels.includes(selected) && selected !== policy.current,
  );

  async function refresh(effort?: string) {
    if (busy) return;
    busy = true;
    failure = '';
    try {
      policy = await (effort ? apply(effort) : read());
      selected = policy.current ?? '';
    } catch (error) {
      policy = undefined;
      failure = String(error) || 'Reasoning effort unavailable.';
    } finally {
      busy = false;
    }
  }

  onMount(() => {
    void refresh();
  });
</script>

<section aria-label="Reasoning effort">
  <h4>Reasoning effort</h4>
  <div role="status">
    {#if busy}
      {policy ? 'Applying effort…' : 'Checking effort…'}
    {:else if failure}
      {failure}
    {:else if policy}
      {policy.current ? `Current effort · ${policy.current}` : 'Model default'}
      {#if !policy.levels.length}
        <p>No verified effort levels for this model.</p>
      {/if}
    {/if}
  </div>
  {#if failure}
    <ButtonAtom disabled={locked} onclick={() => refresh()}>Retry</ButtonAtom>
  {:else if policy?.levels.length}
    <div class="controls">
      <select aria-label="Reasoning effort" bind:value={selected} disabled={locked}>
        {#if !policy.levels.includes(policy.current ?? '')}
          <option value={policy.current ?? ''} disabled>{policy.current ?? 'Model default'}</option>
        {/if}
        {#each policy.levels as level}
          <option value={level}>{level}</option>
        {/each}
      </select>
      <ButtonAtom disabled={!canApply} onclick={() => canApply && refresh(selected)}>Apply</ButtonAtom>
    </div>
  {/if}
</section>

<style>
  section {
    display: grid;
    gap: 8px;
    justify-items: start;
    border-top: 1px solid var(--line, #ffffff20);
    padding-block: 16px;
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  h4,
  p {
    margin: 0;
  }
  [role='status'] {
    color: var(--muted);
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    width: 100%;
  }
  select {
    flex: 1;
    min-width: 0;
  }
</style>
