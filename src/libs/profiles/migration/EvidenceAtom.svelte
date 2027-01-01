<script lang="ts">
  import type { Candidate } from './notebook';
  let {
    staged,
    gates,
    disabled,
    checks = $bindable(),
  }: { staged: Candidate; gates: string[]; disabled: boolean; checks: string[] } = $props();
</script>

<h3>Inactive · {staged.identity.name} · {staged.id.slice(0, 8)}</h3>
<p>
  Local read-back matched {staged.records.length} selected records exactly. Only the expected memory files and provenance
  receipt were found. No model was called.
</p>
<p>
  Style to activate · {staged.identity.guidance || 'Default'} · {staged.identity.modes
    .map((m) => m.name)
    .join(', ') || 'No modes'}
</p>
{#each staged.records as row}
  <code>#{row.index} → {row.kind === 'preference' ? 'USER.md' : 'MEMORY.md'} · {row.kind} · {row.text}</code>
{/each}
<p>
  Owner review · Confirm the intended facts are present and relationships point the right way. This does not
  measure model recall. If any comparison fails, cancel and correct the export before reviewing again.
</p>
<fieldset {disabled}>
  <legend>Approve each comparison</legend>
  {#each gates as gate}
    <label><input type="checkbox" value={gate} bind:group={checks} />{gate}</label>
  {/each}
</fieldset>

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
</style>
