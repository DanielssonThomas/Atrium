<script lang="ts">
  import { untrack, onDestroy } from 'svelte';
  import { ModelConnection } from './model-connection.svelte';
  import InstallationMolecule from './InstallationMolecule.svelte';
  import AccountMolecule from './AccountMolecule.svelte';
  import type { Conversation } from '../runtime';
  import { ModelPicker, key } from './model-picker.svelte';
  import type { Services } from '../native';
  import type { ModelImport } from './model-import.svelte';
  import TurnReviewMolecule from './TurnReviewMolecule.svelte';
  import ServerMolecule from './ServerMolecule.svelte';
  import LocalServiceMolecule from './LocalServiceMolecule.svelte';
  import ModelLibraryMolecule from './ModelLibraryMolecule.svelte';
  import ConnectionDetailsMolecule from './ConnectionDetailsMolecule.svelte';
  import ReasoningMolecule from './ReasoningMolecule.svelte';
  import ModelReviewMolecule from './ModelReviewMolecule.svelte';
  let {
    session,
    server,
    importer,
  }: { session: Conversation; server: Services['server']; importer: ModelImport } = $props();
  const setup = $derived(session.setup);
  const connection = untrack(() => new ModelConnection(server, session));
  onDestroy(() => connection.dispose());
  const launcher = $derived(setup?.launcher);
  const services = $derived(setup && `${setup.local.port}:${setup.online}:${session.active}`);
  $effect(() => {
    if (launcher !== undefined) void connection.inspect(launcher);
  });
  $effect(() => {
    if (services) void connection.inspectLoaded();
  });
  const cloud = $derived(connection.cloud.models);
  const connected = $derived(connection.connected);
  const picker = new ModelPicker();
  const busy = $derived(connection.busy);
  const held = $derived(busy || session.active || !!session.snapshot?.uncertain || !!session.snapshot?.decisions);
  const rows = $derived(setup ? picker.visible(setup, cloud) : []);
  const selected = $derived(picker.selected(rows, setup));
</script>

<div class="connection">
  <AccountMolecule
    filtered={picker.source === 'chatgpt'}
    toggleCloud={() => picker.toggleCloud()}
    {connection}
    {session}
    {connected}
    disabled={busy || !!importer.pending}
  />
  {#if session.issue}<p role="alert">{session.issue}</p>{/if}
  {#if session.phase === 'offline'}
    <p>
      {session.retrySeconds
        ? `Retrying in ${session.retrySeconds} s.`
        : 'Automatic retries paused. Review the connection and try again.'}
      {session.active ? 'Reconnecting checks the original turn without resending it.' : ''}
    </p>
  {/if}
  {#if session.snapshot?.uncertain}
    <TurnReviewMolecule
      recovery={session.snapshot.recovery}
      disabled={busy || session.phase !== 'ready'}
      onResolve={(k) => session.resolve(k)}
    />
  {/if}
  {#if setup}
    {#if !setup.launcher}
      <InstallationMolecule disabled={held} install={server.install} refresh={() => session.connect()} />
    {/if}

    <div class="layout">
      <ModelLibraryMolecule
        {cloud}
        {connected}
        loaded={connection.loaded}
        running={session.active}
        {setup}
        {selected}
        {picker}
        {rows}
      />
      <div class="review">
        {#if selected}
          {#key key(selected)}
            {#key session.snapshot?.session}
              <ModelReviewMolecule
                {connection}
                {connected}
                model={selected}
                {setup}
                {session}
                {server}
                {importer}
                {busy}
              >
                {#snippet reasoning(id)}
                  <ReasoningMolecule
                    disabled={busy || !session.settled}
                    read={() => session.reasoning(id)}
                    apply={(level) => session.reasoning(id, level)}
                  />
                {/snippet}
              </ModelReviewMolecule>
            {/key}
          {/key}
        {/if}
        {#if importer.pending}<p role="status">
            Registering {importer.pending}… This can take several minutes.
          </p>
        {:else if importer.notice}<p role="status">{importer.notice}</p>
        {:else if importer.error}<p role="alert">{importer.error}</p>{/if}
        {#if connection.issue && connection.issue !== session.issue}<p role="alert">
            {connection.issue}
          </p>{/if}
        <ConnectionDetailsMolecule
          local={selected?.provider !== 'chatgpt'}
          {setup}
          session={session.snapshot?.session}
        />
      </div>
    </div>
    <div class="services">
      <LocalServiceMolecule {server} {setup} disabled={held} refresh={() => session.connect()} />
      <details open={setup.provider === 'ollama' || selected?.provider === 'ollama'}>
        <summary>Ollama · {setup.online ? 'Online on 11434' : 'Optional'}</summary>
        <ServerMolecule
          {server}
          online={setup.online}
          owns={server.owns}
          stop={server.stop}
          disabled={held || !!importer.pending}
          refresh={() => void session.connect()}
        />
      </details>
    </div>
  {/if}
</div>

<style>
  .connection {
    overflow-wrap: anywhere;
  }
  .services {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 14px 4px;
    border-bottom: 1px solid #ffffff19;
  }
  .services details[open] {
    flex-basis: 100%;
  }
  .services details {
    font-size: 13px;
  }
  .services summary {
    cursor: pointer;
    color: var(--muted);
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1.42fr) minmax(270px, 1fr);
    align-items: start;
    gap: clamp(16px, 3vw, 40px);
    margin-block: 18px;
  }
  .review {
    position: sticky;
    top: 8px;
    padding: clamp(16px, 2vw, 26px);
    border: 1px solid #ffffff23;
    border-radius: 18px;
    background: #ffffff07;
  }
  .connection :global(p) {
    line-height: 1.55;
    color: var(--muted);
  }
  .connection :global([role='alert']) {
    color: var(--warning);
  }

  @media (max-width: 670px) {
    .layout {
      grid-template-columns: 1fr;
    }
    .review {
      position: static;
    }
  }
</style>
