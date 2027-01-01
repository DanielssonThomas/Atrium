<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import type { Profiles } from './profiles.svelte';
  let {
    profiles,
    selected = $bindable(),
    attempt,
    edit,
  }: {
    profiles: Profiles;
    selected: string;
    attempt: (action?: () => void) => void;
    edit: () => void;
  } = $props();
  function cancel() {
    selected = '';
    attempt();
  }
</script>

<h3>{profiles.current.name}</h3>
<label
  >Assistant
  <select
    value={selected || profiles.current.id}
    onchange={(event) => {
      selected = event.currentTarget.value;
      attempt();
    }}
  >
    {#each profiles.all as item (item.id)}
      <option value={item.id}>{item.name}{item.id === 'atrium' ? '' : ` · ${item.id.slice(0, 6)}`}</option>
    {/each}
  </select>
</label>
{#if selected && selected !== profiles.current.id}
  <p>Switch to a separate workspace. Return here to resume this one.</p>
  <ButtonAtom
    class="primary"
    onclick={() =>
      attempt(() => {
        profiles.select(selected);
        selected = '';
      })}>Activate</ButtonAtom
  >
  <ButtonAtom
    onclick={() => {
      cancel();
    }}>Cancel</ButtonAtom
  >
{:else}
  {#if profiles.current.modes.length}
    <label
      >Mode
      <select
        value={profiles.mode?.id ?? ''}
        onchange={(event) => {
          const select = event.currentTarget;
          attempt(() => profiles.choose(select.value || null));
          select.value = profiles.mode?.id ?? '';
        }}
      >
        <option value="">Base style</option>
        {#each profiles.current.modes as mode (mode.id)}
          <option value={mode.id}>{mode.name}</option>
        {/each}
      </select>
    </label>
  {/if}
  <p>{(profiles.mode ?? profiles.current).guidance || 'Default reply style'}</p>
  {#if profiles.current.id !== 'atrium'}
    <ButtonAtom onclick={edit}>Edit style</ButtonAtom>
    <p>Style guidance applies from the next turn.</p>
    <details>
      <summary>Original package JSON</summary>
      <textarea readonly rows="6" aria-label="Original package JSON" value={profiles.exportPackage()}
      ></textarea>
    </details>
  {/if}
{/if}

<style>
  label {
    display: grid;
    gap: 6px;
    margin: 12px 0;
  }
  textarea,
  select {
    min-width: 0;
    width: 100%;
  }
  p {
    color: var(--muted);
  }
  h3 {
    margin-top: 0;
  }
</style>
