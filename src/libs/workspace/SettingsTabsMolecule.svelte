<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  import { sections, type Section } from './settings';

  let { active = $bindable(), children }: { active: Section; children?: Snippet<[Section]> } = $props();
  const id = $props.id();
  // Mount on first visit, retaining edits and pending operations as people compare tabs.
  const visited = $state<Section[]>([]);
  function select(section: Section) {
    if (!visited.includes(active)) visited.push(active);
    active = section;
  }
  function move(event: KeyboardEvent, index: number) {
    const count = sections.length;
    const target = new Map([
      ['Home', 0],
      ['End', count - 1],
      ['ArrowLeft', (index + count - 1) % count],
      ['ArrowRight', (index + 1) % count],
    ]).get(event.key);
    if (target === undefined) return;
    event.preventDefault();
    const [section] = sections[target];
    select(section);
    document.getElementById(id + section)?.focus();
  }
</script>

<div role="tablist" aria-label="Settings">
  {#each sections as [section, title], index}
    <ButtonAtom
      role="tab"
      id={id + section}
      aria-controls={`${id}${section}-panel`}
      aria-selected={active === section}
      tabindex={active === section ? 0 : -1}
      onclick={() => select(section)}
      onkeydown={(event) => move(event, index)}>{title}</ButtonAtom
    >
  {/each}
</div>
{#each sections as [section]}
  <div
    role="tabpanel"
    aria-labelledby={id + section}
    id={`${id}${section}-panel`}
    hidden={active !== section}
    class={{ wide: section === 'Connection' || section === 'Appearance' }}
  >
    {#if active === section || visited.includes(section)}
      {@render children?.(section)}
    {/if}
  </div>
{/each}

<style>
  [role='tablist'] {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--line);
    margin-bottom: 22px;
  }
  [role='tablist'] :global(button) {
    background: transparent;
    border-color: transparent;
    color: var(--muted);
    padding-inline: clamp(8px, 1.25vw, 22px);
  }
  [role='tablist'] :global(button[aria-selected='true']) {
    background: var(--pearl);
    color: var(--canvas);
  }
  @media (max-width: 860px) {
    [role='tablist'] {
      gap: 2px;
    }
    [role='tablist'] :global(button) {
      padding-inline: 8px;
    }
  }
  [role='tabpanel']:not(.wide) {
    max-width: 720px;
    margin: 0 auto;
    border-radius: 18px;
    border: 1px solid #ffffff19;
    background: #ffffff06;
    padding: clamp(18px, 3vw, 32px);
  }
  [role='tabpanel'] :global(p) {
    line-height: 1.55;
    color: var(--muted);
  }
  [role='tabpanel'] :global([role='alert']) {
    color: var(--warning);
  }
</style>
