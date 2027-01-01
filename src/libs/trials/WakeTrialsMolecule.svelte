<script lang="ts">
  import { untrack } from 'svelte';
  import { ButtonAtom } from '../ui/button';

  let { configuration, hits, active }: { configuration: string; hits: number; active: boolean } = $props();
  type Kind = 'intended' | 'negative' | 'ambient';
  type Condition =
    | 'quiet'
    | 'noise'
    | 'music'
    | 'incidental mention'
    | 'conversation'
    | 'initials'
    | 'assistant playback'
    | 'similar words'
    | 'inactive names'
    | 'other';
  type Result = {
    kind: Kind;
    condition: Condition;
    total: number;
    detected: number;
    hits: number;
    ms: number;
  };
  let kind = $state<Kind>('intended');
  let condition = $state<Condition>('quiet');
  let results = $state<Result[]>([]);
  let trial = $state<{ start: number; began: number; kind: Kind; condition: Condition } | null>(null);
  let currentScope = untrack(() => configuration);
  let notice = $state('');

  $effect.pre(() => {
    if (configuration !== currentScope) {
      currentScope = configuration;
      results = [];
      trial = null;
      notice = 'Trials cleared because the configuration changed.';
    }
    if (!active && trial) {
      trial = null;
      notice = 'Trial cancelled because the detector became inactive.';
    }
  });

  function start() {
    if (!active) return;
    trial = { start: hits, began: performance.now(), kind, condition };
    notice = '';
  }
  function finish() {
    if (!trial || !active) return;
    if (hits < trial.start) {
      trial = null;
      notice = 'Trial cancelled because the detector count restarted.';
      return;
    }
    const count = hits - trial.start;
    const ms = performance.now() - trial.began;
    const existing = results.find(
      (result) => result.kind === trial?.kind && result.condition === trial?.condition,
    );
    if (existing) {
      existing.total += 1;
      existing.detected += Number(count > 0);
      existing.hits += count;
      existing.ms += ms;
    } else {
      results.push({
        kind: trial.kind,
        condition: trial.condition,
        total: 1,
        detected: Number(count > 0),
        hits: count,
        ms,
      });
    }
    trial = null;
  }
  function reset() {
    trial = null;
    results = [];
    notice = 'Trials reset.';
  }
</script>

<details>
  <summary>Manual wake trials</summary>
  <p>
    These local trials cover only the conditions you test. They do not establish qualification. No audio is
    stored. Counts reset when this panel closes or the configuration changes.
  </p>
  <label
    >Trial type
    <select bind:value={kind} disabled={trial !== null}>
      <option value="intended">Intended wake</option>
      <option value="negative">Negative (no wake intended)</option>
      <option value="ambient">Ambient exposure · no intended wakes</option>
    </select>
  </label>
  <label
    >Condition
    <select bind:value={condition} disabled={trial !== null}>
      <option value="quiet">Quiet</option>
      <option value="noise">Noise</option>
      <option value="music">Music over speakers</option>
      <option value="conversation">Background conversation</option>
      <option value="initials">Initials</option>
      <option value="incidental mention">Name in a sentence</option>
      <option value="assistant playback">Assistant playback</option>
      <option value="similar words">Similar words</option>
      <option value="inactive names">Inactive names</option>
      <option value="other">Other</option>
    </select>
  </label>
  {#if kind === 'ambient'}
    <p>
      Leave the detector test running during normal use without saying the wake phrase on purpose. Finish
      before changing conditions. Only completed intervals count. Screen for two hours and repeat for 24 hours
      before reviewing a candidate. Record sleep or missing samples separately.
    </p>
  {/if}
  {#if !active}<p>The test detector is inactive. Start a detector test first.</p>{/if}
  {#if trial}
    <p>
      Trial in progress. {trial.kind === 'ambient'
        ? 'Finish when the interval ends.'
        : 'Speak, then finish the trial.'}
    </p>
    <ButtonAtom onclick={finish} disabled={!active}>Finish trial</ButtonAtom>
  {:else}
    <ButtonAtom onclick={start} disabled={!active}>Start trial</ButtonAtom>
  {/if}
  <ButtonAtom onclick={reset}>Reset trials</ButtonAtom>
  {#if notice}<p role="status">{notice}</p>{/if}
  {#if results.length}
    <ul>
      {#each results as result (result.kind + result.condition)}
        <li>
          {#if result.kind === 'ambient'}
            {result.condition} · {result.hits} hits in {(result.ms / 1000).toFixed(1)} s ·
            {result.ms > 0
              ? ((result.hits * 3600000) / result.ms).toFixed(2) + ' false wakes/hour'
              : 'Duration unavailable'}
          {:else}
            {result.condition}: {result.detected} detected of {result.total}
            {result.kind}; {result.hits} detector hits
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</details>

<style>
  summary {
    cursor: pointer;
  }
  label {
    display: grid;
    gap: 6px;
    margin-block: var(--space);
  }
  select {
    min-width: 0;
    width: 100%;
  }
  p,
  li {
    color: var(--muted);
    line-height: 1.45;
  }
</style>
