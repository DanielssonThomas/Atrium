<script lang="ts">
  import EvidenceAtom from './EvidenceAtom.svelte';
  import { onDestroy } from 'svelte';
  import { ButtonAtom } from '../../ui/button';
  import type { Services } from '../../native';
  import type { Profiles } from '../profiles.svelte';
  import { approve, check, fresh, inspect, type Candidate, type Review } from './notebook';

  let {
    profiles,
    migrate,
    close,
  }: {
    profiles: Profiles;
    migrate?: Services['migrate'];
    close: () => void;
  } = $props();
  let review = $state.raw<Review>();
  let staged = $state.raw<Candidate>();
  let persona = $state(false);
  let rows = $state<number[]>([]);
  let modes = $state<string[]>([]);
  let checks = $state<string[]>([]);
  let problem = $state('');
  let busy = $state(false);
  let confirming = $state(false);
  async function confirm() {
    if (!review) return;
    await fresh(review);
    confirming = true;
  }
  async function reselect(source: File) {
    if (!review) return;
    confirming = false;
    // A File may cache an older snapshot even after the underlying file changed.
    if (source.size > 65536) throw Error('The source changed. Review it again.');
    const next = { ...review, source };
    await fresh(next);
    if (closed) return;
    review = next;
    if (staged) await activate();
    else await stage();
  }
  let closed = false;
  onDestroy(() => {
    closed = true;
  });
  const identity = $derived(review?.identity);
  const gates = [
    'Persona and modes',
    'Expected preferences and facts present',
    'Relationship direction and source',
    'Profile isolation and exclusions',
  ];

  async function run(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    problem = '';
    try {
      await action();
    } catch (e) {
      checks = [];
      problem = e instanceof Error ? e.message : 'Import could not be verified. Reopen this export to retry.';
    } finally {
      busy = false;
    }
  }

  async function stage() {
    if (!review || !migrate) throw Error('Desktop migration unavailable.');
    const candidate = await approve(review, modes, rows, persona, profiles.current.id);
    if (closed) return;
    await check(review, candidate, migrate, true);
    staged = candidate;
  }

  async function activate() {
    if (!review || !staged || !migrate || checks.length !== gates.length) return;
    if (staged.owner !== profiles.current.id)
      throw Error('Return to the assistant that reviewed this notebook.');
    await check(review, staged, migrate);
    if (closed) return;
    profiles.activateVerified(staged.id, staged.identity);
    try {
      localStorage.removeItem(staged.key);
    } catch {
      /* The activated profile is independently durable. */
    }
    close();
  }
</script>

<h3>Migrate notebook</h3>
{#if !review || !identity}
  <p>
    Choose an isolated JSON export with an identity and notebook. Use synthetic data for qualification. Leave
    out secrets, system instructions and credentials. Only the local Hermes memory store is supported.
  </p>
  <label
    >Read local export
    <input
      type="file"
      accept=".json,application/json"
      disabled={busy}
      onchange={(e) => {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.value = '';
        if (file)
          void run(async () => {
            review = await inspect(file);
          });
      }}
    />
  </label>
{:else}
  <p>{identity.name} · v{identity.version} · {identity.pearl} / {identity.silver} · {identity.finish}</p>
  <fieldset disabled={busy || confirming || !!staged}>
    <legend>Separate local profile</legend>
    <label
      ><input type="checkbox" bind:checked={persona} /> Persona → style guidance · {identity.guidance ||
        'Default'}</label
    >
    {#each identity.modes as mode}
      <label
        ><input type="checkbox" value={mode.id} bind:group={modes} />
        Mode → {mode.name} · {mode.guidance || 'Inherit'} · {mode.pearl ?? identity.pearl} / {mode.silver ??
          identity.silver}
        · {mode.finish ?? identity.finish} · {mode.route?.model ?? 'Current model'}
      </label>
    {/each}
    {#each review.rows as row}
      <label>
        <input type="checkbox" disabled={!row.record} value={row.index} bind:group={rows} />
        #{row.index} · {row.status} · {row.record?.kind ?? 'Skipped'} · {row.reason}
        {#if row.record}
          {#if row.status === 'Rewritten'}<code>Before “{row.before}”</code>{/if}
          <code>“{row.record.text}”</code>
        {/if}
      </label>
    {/each}
  </fieldset>
  {#if !staged}
    <p>
      Only checked items will accompany this identity. Review the text for private instructions or conflicts.
      If interrupted, reopen this file and approve the same selection to resume.
    </p>
    <ButtonAtom class="primary" disabled={busy || confirming || !migrate} onclick={() => run(confirm)}
      >Approve import</ButtonAtom
    >
  {:else}
    <EvidenceAtom {staged} {gates} disabled={busy || confirming} bind:checks />
    <p>Return to {profiles.current.name} from the Assistant menu at any time.</p>
    <ButtonAtom
      class="primary"
      disabled={busy || confirming || checks.length !== gates.length}
      onclick={() => run(confirm)}>Activate verified profile</ButtonAtom
    >
  {/if}
{/if}
{#if confirming}
  <label
    >Reselect the same export to verify it is unchanged
    <input
      type="file"
      accept=".json,application/json"
      disabled={busy}
      onchange={(e) => {
        const file = e.currentTarget.files?.[0];
        if (file) void run(() => reselect(file));
      }}
    />
  </label>
{/if}
<ButtonAtom disabled={busy} onclick={close}>Cancel</ButtonAtom>
{#if busy}<p role="status">Checking local records…</p>{/if}
{#if problem}<p role="alert">{problem}</p>{/if}

<style>
  fieldset {
    margin-block: 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    min-width: 0;
  }
  label,
  code {
    display: block;
    padding: 6px;
    overflow-wrap: anywhere;
  }
  code {
    white-space: pre-wrap;
    color: var(--muted);
  }
  [role='alert'] {
    color: var(--warning);
  }
</style>
