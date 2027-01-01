<script lang="ts">
  import { ButtonAtom } from '../../ui/button';
  import type { StagedFile } from './attachments';
  let { files, onRemove }: { files: StagedFile[]; onRemove: (id: number) => void } = $props();
</script>

<ul aria-label="Staged files">
  {#each files as file (file.id)}
    <li>
      <span
        >{file.name}{#if file.error}: <strong>{file.error}</strong>{/if}</span
      >
      <ButtonAtom aria-label={`Remove ${file.name}`} onclick={() => onRemove(file.id)}>Remove</ButtonAtom>
      {#if file.png}
        <img src={`data:image/png;base64,${file.png}`} alt={file.name} />
        <small>Use one PNG with a skill and a vision-capable Hermes Local model.</small>
      {/if}
      {#if file.text !== undefined}<pre>{file.text}</pre>{/if}
    </li>
  {/each}
</ul>

<style>
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  li {
    padding: 4px;
    overflow-wrap: anywhere;
  }
  li :global(button) {
    margin-left: 8px;
  }
  ul {
    max-height: 20vh;
    overflow: auto;
  }
  strong {
    color: var(--pearl);
  }
  img {
    display: block;
    max-width: 100%;
    max-height: 100px;
  }
  pre {
    max-height: 100px;
    overflow: auto;
    white-space: pre-wrap;
    margin: 4px 0;
  }
</style>
