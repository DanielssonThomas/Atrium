<script lang="ts">
  import { untrack, onMount, type Snippet } from 'svelte';
  import type { Services, Setup } from '../native';
  import type { Conversation } from '../runtime';
  import { ButtonAtom } from '../ui/button';
  import { type ModelImport, footprint } from './model-import.svelte';
  import { isSaved, type ModelChoice, unavailable as isUnavailable } from './model-picker.svelte';
  import type { ModelConnection } from './model-connection.svelte';
  let {
    model,
    setup,
    session,
    server,
    importer,
    connection,
    connected,
    busy,
    reasoning,
  }: {
    model: ModelChoice;
    setup: Setup;
    session: Conversation;
    server: Services['server'];
    importer: ModelImport;
    connection: ModelConnection;
    connected: boolean;
    busy: boolean;
    reasoning: Snippet<[string]>;
  } = $props();
  let automatic = $state(true);
  let confirming = $state(false);
  let executable = $state<string | null>();
  const original = untrack(() => session.snapshot?.session);
  const cloud = $derived(model.provider === 'chatgpt');
  const current = $derived(isSaved(model, setup));
  const switching = $derived(!!setup.selected && !current);
  const short = $derived(!!model.file && model.context !== null && model.context < setup.min_context);
  const unavailable = $derived(isUnavailable(model, setup));
  const blocked = $derived(
    switching && (!session.settled || !original || original !== session.snapshot?.session),
  );
  onMount(() => {
    if (model.file && model.alias && !setup.models.includes(model.alias))
      void server
        .locate()
        .then((path) => (executable = path))
        .catch(() => (executable = null));
  });
  function connect() {
    if (switching && !confirming) {
      confirming = true;
      return;
    }
    confirming = false;
    void connection.connect(model, setup, automatic, original);
  }
</script>

<article>
  <small
    >{cloud
      ? 'ChatGPT · Subscription'
      : `${model.file ? 'Hermes Local' : 'Ollama'} · ${footprint(model)}`}</small
  >
  <h3>{model.name}</h3>
  {#if current && connected}
    <p class="active">
      {session.active ? 'Running · Processing this turn' : 'Connected · Ready for messages'}
    </p>
    {#if original && !session.active}{@render reasoning(original)}{/if}
  {:else}
    {#if !cloud && model.size_mib != null && setup.available_mib != null && model.size_mib > setup.available_mib}
      <p role="status">
        This model exceeds the {setup.available_mib} MiB of RAM available at refresh. GPU memory may help.
        Choose a smaller model or close other apps and refresh.
      </p>
    {/if}
    {#if short}
      <p>
        This file has a short context. Choose a model with at least {setup.min_context.toLocaleString(
          'en-US',
        )} tokens.
      </p>
    {:else if unavailable}
      <p>
        {model.file
          ? 'Hermes Local has no compatible preset. Check the installation or restart it after adding models.'
          : 'The live Ollama server does not list this tag. Check its model folder.'}
      </p>
    {:else if cloud}
      <p>
        Messages go to ChatGPT through Hermes and use your plan allowance. This assistant has a separate
        Hermes profile for cloud conversations and memory.
      </p>
    {:else if model.file}
      <p>
        {setup.local.port
          ? 'Uses the original GGUF in Hermes.'
          : 'Connect starts Hermes Local and checks this file in place.'} Sending a message may use your GPU.
      </p>
    {:else}
      <p>
        {setup.online ? 'Use the local Ollama server.' : 'Connect starts Ollama locally on port 11434.'} Sending
        a message may use your GPU.
      </p>
    {/if}
    {#if !setup.selected && !short && !unavailable}
      <label><input type="checkbox" bind:checked={automatic} /> Start the gateway if absent</label>
    {/if}
    {#if blocked}<p>Reconnect and finish pending work before switching.</p>
    {:else if switching}
      <p>Switching starts a fresh conversation. The old one stays in Hermes. Your draft stays here.</p>
    {/if}
    <ButtonAtom
      class="primary"
      disabled={busy || short || unavailable || blocked || !setup.launcher || !!importer.pending}
      onclick={connect}
      >{connection.pending === model.name
        ? 'Connecting…'
        : confirming
          ? 'Switch and start fresh'
          : 'Connect'}</ButtonAtom
    >
    {#if confirming}<ButtonAtom onclick={() => (confirming = false)}>Cancel</ButtonAtom>{/if}
  {/if}
  {#if model.file}
    <p>
      {model.architecture} · {model.context
        ? `${model.context.toLocaleString('en-US')} tokens`
        : 'Context unknown'}{model.parts > 1 ? ` · ${model.parts} parts` : ''}
    </p>
    <details><summary>File location</summary><code>{model.file}</code></details>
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
  article :global(button.primary) {
    width: 100%;
    margin: 4px 0;
    min-height: 42px;
    font-weight: 600;
  }
  .active {
    color: #a7e5cd;
  }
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
