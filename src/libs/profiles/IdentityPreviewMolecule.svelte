<script lang="ts">
  import type { Identity } from './identity';
  import { ButtonAtom } from '../ui/button';

  let { candidate, install }: { candidate: Identity; install: () => void } = $props();
</script>

<h3>{candidate.name} · v{candidate.version}</h3>
<p>Creates a separate local profile. No permissions requested. Review every instruction before installing.</p>
{#each [candidate, ...candidate.modes.map((mode) => ({ ...candidate, ...mode }))] as colors, index}
  <section>
    <strong>{index === 0 ? 'Base style' : colors.name}</strong>
    <p>{colors.guidance || 'Default reply style'}</p>
    <div>
      <i style:background={colors.pearl}></i>{colors.pearl}
      <i style:background={colors.silver}></i>{colors.silver}
    </div>
    <small>{colors.finish} finish</small>
    {#if candidate.modes[index - 1]?.route}
      <p>
        Requires model {candidate.modes[index - 1].route?.model}. Connect separately before selecting this
        mode.
      </p>
    {/if}
  </section>
{/each}
<ButtonAtom class="primary" onclick={install}>Install</ButtonAtom>

<style>
  section {
    border-left: 2px solid var(--line);
    padding-left: var(--space);
    margin-block: 14px;
  }
  p {
    color: var(--muted);
    white-space: pre-wrap;
    margin: 6px 0;
  }
  div {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  i {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 1px solid var(--line);
  }
</style>
