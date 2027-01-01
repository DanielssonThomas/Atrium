<script lang="ts">
  import { onMount } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  import type { Services } from '../native';
  let {
    server,
    refresh,
    disabled = false,
    online = false,
    owns,
    stop,
  }: {
    server: Pick<Services['server'], 'locate' | 'start'>;
    refresh: () => void;
    disabled?: boolean;
    online?: boolean;
    owns?: () => Promise<boolean>;
    stop?: () => Promise<void>;
  } = $props();
  let executable = $state<string | null>();
  let ownership = $state<'checking' | 'owned' | 'external'>('checking');
  let confirming = $state(false);
  let error = $state('');
  let busy = $state(false);
  let closed = false;
  onMount(() => {
    void server
      .locate()
      .then((path) => {
        executable = path;
      })
      .catch(() => {
        executable = null;
      });
    return () => {
      closed = true;
    };
  });
  $effect(() => {
    if (!online) {
      confirming = false;
      return;
    }
    let active = true;
    ownership = 'checking';
    if (!owns || !stop) ownership = 'external';
    else
      void owns()
        .then((owned) => {
          if (active) ownership = owned ? 'owned' : 'external';
        })
        .catch(() => {
          if (active) ownership = 'external';
        });
    return () => {
      active = false;
    };
  });
  async function start() {
    if (!executable || busy || disabled) return;
    busy = true;
    error = '';
    try {
      await server.start(executable);
      if (!closed) refresh();
    } catch (reason) {
      error = String(reason);
    } finally {
      busy = false;
    }
  }
  async function stopServer() {
    if (!online || ownership !== 'owned' || !stop || busy || disabled) return;
    busy = true;
    error = '';
    try {
      await stop();
      confirming = false;
      if (!closed) refresh();
    } catch (reason) {
      error = String(reason);
    } finally {
      busy = false;
    }
  }
</script>

{#if online}
  <h3>Ollama is online</h3>
  {#if ownership === 'checking'}
    <p>Checking who manages Ollama…</p>
  {:else if ownership === 'owned'}
    <p>Started by Atrium. Stopping Ollama leaves Atrium open.</p>
    {#if confirming}
      <p>Stop this Ollama server?</p>
      <ButtonAtom disabled={busy || disabled} onclick={stopServer}
        >{busy ? 'Stopping…' : 'Confirm stop'}</ButtonAtom
      >
      <ButtonAtom
        disabled={busy}
        onclick={() => {
          confirming = false;
        }}>Cancel</ButtonAtom
      >
    {:else}
      <ButtonAtom
        disabled={busy || disabled}
        onclick={() => {
          confirming = true;
        }}>Stop Ollama</ButtonAtom
      >
    {/if}
  {:else}
    <p>
      Ollama is managed outside Atrium, or its ownership could not be verified. Stop it using its own
      controls.
    </p>
  {/if}
{:else if executable}
  <h3>Ollama is offline</h3>
  <code>{executable}</code>
  <p>
    Start a local server on this PC with cloud features off and a 65,536-token default window. It stays
    running after Atrium closes. Sending a message may use your GPU.
  </p>
  <ButtonAtom disabled={busy || disabled} onclick={start}>{busy ? 'Starting…' : 'Start Ollama'}</ButtonAtom>
{:else if executable === null}
  <p>Start Ollama on this PC and refresh. Check your Windows installation if the local service is missing.</p>
{:else}
  <p>Looking for Ollama…</p>
{/if}
{#if error}<p role="alert">{error}</p>{/if}

<style>
  code {
    display: block;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
    color: var(--muted);
    font-size: 12px;
  }
  [role='alert'] {
    color: var(--warning);
  }
</style>
