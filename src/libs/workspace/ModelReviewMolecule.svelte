<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  import type { LocalModel, Services, Setup } from '../native';
  import type { Conversation } from '../runtime';
  import { type ModelImport, footprint } from './model-import.svelte';

  let {
    model,
    setup,
    session,
    importer,
    server,
    busy,
  }: {
    model: LocalModel;
    setup: Setup;
    session: Conversation;
    importer: ModelImport;
    server: Services['server'];
    busy: boolean;
  } = $props();
  let automatic = $state(true);
  let executable = $state<string | null>();
  let switching = $state(false);
  const tag = $derived(model.name);
  const provider = $derived(model.file ? 'hermes' : 'ollama');
  const available = $derived(
    provider === 'hermes' ? setup.local.models.includes(tag) : setup.models.includes(tag),
  );
  const original = untrack(() => session.snapshot?.session);
  onMount(() => {
    if (model.file && model.alias && !setup.models.includes(model.alias))
      void server
        .locate()
        .then((path) => (executable = path))
        .catch(() => (executable = null));
  });
  async function change() {
    if (!tag || !original || switching) return;
    switching = true;
    try {
      await session.restart(original, tag, provider);
    } catch {
      // Conversation exposes the connection issue and retains the old foreground.
    } finally {
      switching = false;
    }
  }
</script>

<article>
  <small>{model.file ? 'Hermes Local' : 'OLLAMA'} · {footprint(model)}</small>
  <h3>{model.name}</h3>
  {#if model.file}
    <p>
      {model.architecture} · {model.context
        ? `${model.context.toLocaleString('en-US')} tokens`
        : 'Context unknown'}{model.parts > 1 ? ` · ${model.parts} parts` : ''}
    </p>
    <details><summary>File location</summary><code>{model.file}</code></details>
  {/if}
  {#if available}
    {#if setup.selected === tag && provider === setup.provider}
      <p>This is the current reasoning model. Voice settings are independent.</p>
    {:else if setup.selected}
      <p>
        Switching starts a new conversation. Your unsent draft and profile memory stay here. The old
        conversation stays in Hermes.
      </p>
      {#if !session.settled || !original || original !== session.snapshot?.session}
        <p>Reconnect and finish pending work and decisions before switching.</p>
      {/if}
      <ButtonAtom
        class="primary"
        disabled={busy ||
          !session.settled ||
          !original ||
          original !== session.snapshot?.session ||
          switching}
        onclick={change}>{switching ? 'Switching…' : 'Switch and start fresh'}</ButtonAtom
      >
    {:else}
      <label><input type="checkbox" bind:checked={automatic} /> Start the gateway if absent</label>
      <p>
        Connect saves your choice and runs Hermes in a separate home. Hermes may download dependencies. It
        won't start at login.
      </p>
      <ButtonAtom
        class="primary"
        disabled={busy || !setup.launcher}
        onclick={() => tag && session.configure(tag, automatic, provider)}
        >Connect {model.file ? 'Hermes Local' : 'via Ollama'}</ButtonAtom
      >
    {/if}
  {:else if !model.file}
    <p>
      {setup.online
        ? 'This tag is stored on disk but the running Ollama server does not list it. Check the server’s model directory and refresh.'
        : 'Start Ollama to use this model.'}
    </p>
  {:else if model.context != null && model.context < setup.min_context}
    <p>
      This model’s context is too short for Hermes. Choose a version with at least {setup.min_context.toLocaleString(
        'en-US',
      )} tokens.
    </p>
  {:else if !setup.local.port}
    <p>Start Hermes Local above to use this file directly. Your GGUF stays in place.</p>
  {:else}
    <p>
      Hermes did not confirm a large enough context for this file. Restart Hermes Local if you just added it.
    </p>
  {/if}
  {#if model.file && model.alias && !setup.models.includes(model.alias) && setup.online}
    <details>
      <summary>Optional · Register a copy in Ollama</summary>
      {#if executable}
        <p>
          Ollama may use another {footprint(model)} of disk space. Registration keeps the original, creates a local
          text model with a 65,536-token window and leaves the conversation unchanged.
        </p>
        <code>{model.alias}</code>
        <details><summary>Ollama executable</summary><code>{executable}</code></details>
        <ButtonAtom
          disabled={busy || !!importer.pending}
          onclick={() => executable && importer.register(executable, model, () => session.connect())}
          >Register in Ollama</ButtonAtom
        >
      {:else if executable === null}
        <p>Install the Windows Ollama app or register the file in Ollama and refresh.</p>
      {:else}
        <p>Checking for Ollama…</p>
      {/if}
    </details>
  {/if}
</article>

<style>
  article {
    overflow-wrap: anywhere;
  }
  small {
    font-size: 11px;
    letter-spacing: 0.08em;
    color: var(--muted);
  }
  h3 {
    margin: 8px 0;
    font-size: 19px;
    font-weight: 550;
  }
  label,
  details {
    display: block;
    margin: 16px 0;
  }
  input {
    accent-color: var(--pearl);
  }
  summary {
    cursor: pointer;
    color: var(--muted);
    font-size: 13px;
  }
  code {
    display: block;
    font-size: 12px;
    padding: 10px 0;
  }
</style>
