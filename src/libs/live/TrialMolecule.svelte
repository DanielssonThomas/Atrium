<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  import BudgetAtom from './BudgetAtom.svelte';
  import { Rehearsal } from './rehearsal.svelte';
  import type { Services } from '../native';
  let {
    profile,
    muted,
    broker,
  }: { broker: Services['limits']['rehearse']; profile: string; muted: boolean } = $props();
  const trial = untrack(() => new Rehearsal(profile, broker));
  const key = untrack(() => 'atrium.live.model.' + profile);
  const model = 'gpt-live-1.2';
  let selected = $state('');
  let error = $state(false);
  function save(value: string) {
    try {
      localStorage.setItem(key, value);
      selected = value;
      error = false;
    } catch {
      error = true;
    }
  }
  onMount(() => {
    try {
      if (localStorage.getItem(key) === model) selected = model;
    } catch {
      error = true;
    }
    const timer = setInterval(() => void trial.poll(), 500);
    return () => {
      clearInterval(timer);
      trial.stop();
    };
  });
  $effect(() => {
    if (muted && (trial.generation || trial.pending)) untrack(() => trial.stop('Muted · local return.'));
  });
</script>

<details
  ontoggle={(e) => {
    if (!e.currentTarget.open) trial.stop();
  }}
>
  <summary>Local rehearsal · GPT-Live</summary>
  <p>
    No microphone or network. A fixed example simulates audio and a Hermes task. Costs are fictional and
    shared across profiles. Real Live requires separate trial approval and verified pricing.
  </p>
  <label
    >Voice model preference
    <select
      value={selected}
      disabled={trial.pending || !!trial.generation}
      onchange={(e) => save(e.currentTarget.value)}
    >
      <option value="">Local only</option>
      <option value={model}>{model} · client delegation</option>
    </select>
  </label>
  {#if error}<p role="alert">Could not load or save this model preference.</p>{/if}
  {#if trial.generation}
    <p>Simulated cloud input · {trial.reading?.elapsed ?? 0}s · {trial.speaking ? 'Speaking' : 'Ready'}</p>
    <div>
      <ButtonAtom
        onclick={() => {
          if (trial.speaking) trial.speaking = false;
          else void trial.poll(true);
        }}>{trial.speaking ? 'Interrupt speech' : 'Simulate dialogue'}</ButtonAtom
      >
      <ButtonAtom disabled={!!trial.work} onclick={() => trial.delegate()}>Delegate sample</ButtonAtom>
      <ButtonAtom onclick={() => trial.stop()}>Return to local</ButtonAtom>
    </div>
  {:else}
    <p>Input · Local {muted ? '(muted)' : ''}</p>
    <ButtonAtom disabled={!selected || muted || trial.pending} onclick={() => trial.start()}
      >Start rehearsal</ButtonAtom
    >
  {/if}
  <p role="status">{trial.message}</p>
  {#if trial.work || trial.result}<p>{trial.work ? 'Sample running · ' + trial.work : trial.result}</p>{/if}
  <BudgetAtom report={trial.reading} />
</details>

<style>
  summary {
    cursor: pointer;
    font-size: 14px;
  }
  details {
    border-top: 1px solid var(--line);
    padding-top: 12px;
    overflow-wrap: anywhere;
  }
  select {
    display: block;
    width: 100%;
    margin-top: 5px;
    padding: 8px;
    color: inherit;
    background: var(--panel);
    color-scheme: dark;
  }
  p,
  label {
    font-size: 12px;
    line-height: 1.5;
    color: var(--muted);
  }
  div {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
