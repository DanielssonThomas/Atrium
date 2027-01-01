<script lang="ts">
  import type { Line, Provider } from '../native';
  import { ButtonAtom } from '../ui/button';
  import type { MemoryReport } from './report';

  let {
    saveSharing,
    provider,
    history,
    report,
    inspect,
  }: {
    saveSharing?: (enabled: boolean) => Promise<void>;
    provider?: Provider;
    history: Line[] | undefined;
    report: MemoryReport;
    inspect: (id: string) => void;
  } = $props();

  let saving = $state(false);
  let failed = $state(false);
  let enabled = $derived(report.share_preferences === true);
  async function change(event: Event & { currentTarget: HTMLInputElement }) {
    const next = event.currentTarget.checked;
    event.currentTarget.checked = enabled;
    if (!saveSharing || saving) return;
    saving = true;
    failed = false;
    try {
      await saveSharing(next);
      enabled = next;
    } catch {
      failed = true;
    } finally {
      saving = false;
    }
  }

  const layers = $derived([
    { id: 'conversation', name: 'Conversation', owner: 'Current session', count: history?.length },
    { id: 'preferences', name: 'Preferences', owner: 'Hermes USER.md', count: report.preferences?.length },
    { id: 'notes', name: 'Notes', owner: 'Hermes MEMORY.md', count: report.notes?.length },
  ]);
</script>

<nav aria-label="Memory layers">
  <h4>Memory layers</h4>
  <p>
    {#if provider === 'chatgpt'}
      Hermes stores preferences and notes locally in a separate ChatGPT profile.
    {:else if provider === 'hermes' || provider === 'ollama'}
      Local Hermes memory holds this profile’s preferences and notes.
    {:else}
      Destination unknown for preferences and notes.
    {/if}
  </p>
  {#if (provider === 'hermes' || provider === 'ollama') && saveSharing && report.share_preferences != null}
    <label>
      <input type="checkbox" data-share-preferences checked={enabled} disabled={saving} onchange={change} />
      Share this profile’s preferences with local models
    </label>
    <p>
      Safe mode skips automatic recall. When enabled, each new local message includes this profile’s USER.md
      entries in conversation history. Notes and cloud requests are excluded. Turning this off keeps past
      messages. Start a new chat to leave them behind.
    </p>
    {#if saving}<p role="status">Saving preference sharing…</p>{/if}
    {#if failed}<p role="alert">Couldn’t confirm the change. Reopen Memory to check before sending.</p>{/if}
  {/if}
  <ul>
    {#each layers as layer (layer.id)}
      <li>
        <ButtonAtom aria-controls={layer.id} onclick={() => inspect(layer.id)}>
          <span>{layer.name} <small>{layer.owner}</small></span>
          <strong>
            {#if layer.count === undefined}
              Unavailable
            {:else}
              {layer.count}
              {#if layer.id === 'conversation'}
                {layer.count === 1 ? 'message' : 'messages'}
              {:else}
                {layer.count === 1 ? 'entry' : 'entries'}
              {/if}
            {/if}
          </strong>
        </ButtonAtom>
      </li>
    {/each}
  </ul>
</nav>

<style>
  nav {
    margin-top: 16px;
  }
  h4 {
    margin: 0;
    font-size: 15px;
  }
  p,
  small {
    color: var(--muted);
    font-size: 12px;
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
    gap: var(--space);
    padding: 0;
    list-style: none;
  }
  li :global(button) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    width: 100%;
    height: 100%;
    gap: var(--space);
    padding: 14px;
    text-align: left;
    border-top: 3px solid var(--focus);
  }
  li + li :global(button) {
    border-top-color: var(--muted);
  }
  small {
    display: block;
    margin-top: 4px;
  }
  strong {
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
</style>
