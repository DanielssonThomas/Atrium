<script lang="ts">
  import { onMount } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  import type { Services } from '../native';
  let {
    server,
    refresh,
    disabled = false,
  }: {
    server: Pick<Services['server'], 'locate' | 'start'>;
    refresh: () => void;
    disabled?: boolean;
  } = $props();
  let executable = $state<string | null>();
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
</script>

{#if executable}
  <h3>Ollama is offline</h3>
  <code>{executable}</code>
  <p>
    Start a local server on this PC with cloud features off and a 65,536-token default window. It stays
    running after Atrium closes. Sending a message may use your GPU.
  </p>
  <ButtonAtom disabled={busy || disabled} onclick={start}>{busy ? 'Starting…' : 'Start Ollama'}</ButtonAtom>
  {#if error}<p role="alert">{error}</p>{/if}
{:else if executable === null}
  <p>Start Ollama on this PC and refresh. Check your Windows installation if the local service is missing.</p>
{:else}
  <p>Looking for Ollama…</p>
{/if}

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
