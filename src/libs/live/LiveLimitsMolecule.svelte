<script lang="ts">
  import { untrack } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  import { fields, format, parse, type Draft, type Limits } from './limits';

  let {
    read,
    save,
  }: {
    read: () => Promise<Limits>;
    save: (limits: Limits | null) => Promise<Limits>;
  } = $props();

  let draft = $state<Draft>();
  let pending = $state(false);
  let error = $state('');
  let status = $state('');
  let valid = $derived(draft && parse(draft));
  let revision = 0;

  async function update(operation: () => Promise<Limits>, message: string) {
    if (pending) return;
    const request = ++revision;
    pending = true;
    status = '';
    error = '';
    try {
      const result = await operation();
      if (revision !== request) return;
      draft = format(result);
      status = message;
    } catch {
      if (revision === request) error = draft ? 'Could not save limits.' : 'Could not load limits.';
    } finally {
      if (revision === request) pending = false;
    }
  }

  function load(source: typeof read) {
    draft = undefined;
    pending = false;
    void update(source, '');
  }

  $effect(() => {
    const source = read;
    untrack(() => load(source));
    return () => {
      revision++;
    };
  });

  function submit(value: Limits | null) {
    void update(() => save(value), value ? 'Limits saved.' : 'Defaults restored.');
  }
</script>

<details>
  <summary>Cloud limits</summary>
  <p>Live is off. Paid voice requires authorization and verified pricing. Local voice remains available.</p>
  <p>All profiles share these limits. A zero budget blocks paid starts. Reset keeps existing charges.</p>
  <p>Local rehearsal is available below. No microphone or network is used.</p>
  {#if draft}
    {#each fields as [key, label, money]}
      <label>
        {label}
        <input
          inputmode={money ? 'decimal' : 'numeric'}
          disabled={pending}
          bind:value={draft[key]}
          oninput={() => {
            status = '';
            error = '';
          }}
        />
      </label>
    {/each}
    {#if !valid}
      <p role="alert">
        Use positive whole seconds, USD amounts of zero or more with up to two decimals, and a whole warning
        percentage from 1 to 99. Maximum 2147483647 seconds or 21474836.47 USD.
      </p>
    {/if}
    <div>
      <ButtonAtom disabled={pending || !valid} onclick={() => valid && submit(valid)}>Save limits</ButtonAtom>
      <ButtonAtom disabled={pending} onclick={() => submit(null)}>Reset defaults</ButtonAtom>
    </div>
  {:else if !pending}
    <ButtonAtom onclick={() => load(read)}>Retry</ButtonAtom>
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
  <small role="status">{pending ? (draft ? 'Saving...' : 'Loading...') : status}</small>
</details>

<style>
  summary {
    cursor: pointer;
  }
  p,
  small {
    color: var(--muted);
    line-height: 1.45;
  }
  [role='alert'] {
    color: var(--warning);
  }
  label {
    display: grid;
    gap: calc(var(--space) / 2);
    margin-bottom: var(--space);
    min-width: 0;
  }
  input {
    min-width: 0;
    height: 36px;
    padding: 0 var(--space);
    border-radius: var(--radius);
    background: var(--canvas);
    border: 1px solid var(--line);
    color: inherit;
  }
  div {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space);
  }
</style>
