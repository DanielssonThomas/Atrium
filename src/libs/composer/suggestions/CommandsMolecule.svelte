<script lang="ts">
  import { ButtonAtom } from '../../ui/button';
  import type { Command } from './commands';
  let {
    commands,
    active,
    onChoose,
  }: { commands: Command[]; active: number; onChoose: (command: Command) => void } = $props();
  let list: HTMLUListElement;
  $effect(() => {
    list.children[active]?.scrollIntoView?.({ block: 'nearest' });
  });
</script>

<ul bind:this={list} aria-label="Commands">
  {#each commands as command, index (command.name)}
    <li>
      <ButtonAtom aria-current={index === active ? 'true' : undefined} onclick={() => onChoose(command)}>
        /{command.name} <span>{command.description}</span>
      </ButtonAtom>
    </li>
  {/each}
</ul>

<style>
  ul {
    max-height: min(30vh, 15rem);
    overflow-y: auto;
    overflow-wrap: anywhere;
    list-style: none;
    padding: 0;
    margin: 0;
  }
  li :global(button) {
    width: 100%;
    text-align: left;
    cursor: pointer;
    padding: 5px 10px;
    height: auto;
    border: 0;
  }
  li :global(button[aria-current='true']) {
    background: #ffffff19;
  }
  span {
    color: var(--muted);
  }
</style>
