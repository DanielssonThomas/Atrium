<script lang="ts">
  import type { Services, Setup } from '../native';
  import { ButtonAtom } from '../ui/button';

  let {
    server,
    setup,
    refresh,
    disabled,
  }: { server: Services['server']; setup: Setup; refresh: () => Promise<void>; disabled: boolean } = $props();
  let pending = $state('');
  let issue = $state('');
  let confirm = $state(false);
  const port = $derived(setup.local.port);
  async function update() {
    if (disabled || pending) return;
    const stopping = !!port;
    if (stopping && !confirm) {
      confirm = true;
      return;
    }
    if (!stopping && !setup.launcher) return;
    pending = stopping ? 'Stopping…' : 'Starting…';
    issue = '';
    try {
      if (stopping) await server.stopLocal();
      else if (setup.launcher) await server.startLocal(setup.launcher);
      await refresh();
    } catch (error) {
      issue = String(error);
    } finally {
      pending = '';
      confirm = false;
    }
  }
</script>

<section>
  <div>
    <strong>Hermes Local</strong>
    <small
      >{port
        ? `Port ${port} · ${setup.local.models.length} compatible models`
        : setup.local.installed
          ? 'Use GGUF files directly. The service stays open after you exit.'
          : 'Install Hermes Local and download a model in Hermes.'}</small
    >
  </div>
  {#if port || setup.local.installed}
    <ButtonAtom disabled={disabled || !!pending} onclick={update}
      >{pending ||
        (port ? (confirm ? 'Confirm stop' : 'Stop Hermes Local') : 'Start Hermes Local')}</ButtonAtom
    >
    {#if port && confirm}<ButtonAtom disabled={!!pending} onclick={() => (confirm = false)}>Cancel</ButtonAtom
      >{/if}
  {/if}
  {#if issue}<p role="alert">{issue}</p>{/if}
</section>

<style>
  section {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    min-width: 0;
  }
  strong {
    font-weight: 550;
    font-size: 14px;
  }
  small {
    display: block;
    color: var(--muted);
    font-size: 12px;
    margin-top: 3px;
  }
  p {
    flex-basis: 100%;
  }
</style>
