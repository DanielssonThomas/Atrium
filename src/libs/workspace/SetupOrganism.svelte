<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import type { Conversation } from '../runtime';
  import { ModelPicker } from './model-picker.svelte';
  import type { Services } from '../native';
  import type { ModelImport } from './model-import.svelte';
  import TurnReviewMolecule from './TurnReviewMolecule.svelte';
  import ServerMolecule from './ServerMolecule.svelte';
  import LocalServiceMolecule from './LocalServiceMolecule.svelte';
  import ModelLibraryMolecule from './ModelLibraryMolecule.svelte';
  import ConnectionDetailsMolecule from './ConnectionDetailsMolecule.svelte';
  import ModelReviewMolecule from './ModelReviewMolecule.svelte';
  let {
    session,
    server,
    importer,
  }: { session: Conversation; server: Services['server']; importer: ModelImport } = $props();
  const picker = new ModelPicker();
  const setup = $derived(session.setup);
  const busy = $derived(
    session.phase === 'checking' || session.phase === 'connecting' || !!session.operation,
  );
  const rows = $derived(setup ? picker.visible(setup) : []);
  const selected = $derived(picker.selected(rows, setup));
</script>

<div class="connection">
  <header>
    <div>
      <strong>{setup?.selected ?? 'Choose a local reasoning model'}</strong>
      <p>
        {setup?.provider === 'ollama' ? 'Ollama' : 'Hermes Local'} · {setup?.selected
          ? 'Saved connection'
          : 'Default'}　 /　 {setup?.launcher ? 'Hermes installed' : 'Setup required'}
      </p>
    </div>
    <ButtonAtom disabled={busy || !!importer.pending} onclick={() => session.connect()}
      >{busy
        ? 'Connecting…'
        : session.retrySeconds
          ? 'Retry now'
          : setup?.selected
            ? 'Refresh and reconnect'
            : 'Refresh'}</ButtonAtom
    >
  </header>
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
      <p>
        Install Hermes for Windows or set HERMES_HOME to the directory containing bin\hermes.exe, then
        refresh.
      </p>
    {/if}
    <div class="services">
      <LocalServiceMolecule {server} {setup} disabled={busy} refresh={() => session.connect()} />
      <details open={setup.provider === 'ollama' || (!!selected && !selected.file)}>
        <summary>Ollama · {setup.online ? 'Online on 11434' : 'Optional'}</summary>
        <ServerMolecule
          {server}
          online={setup.online}
          owns={server.owns}
          stop={server.stop}
          disabled={busy || !!importer.pending}
          refresh={() => void session.connect()}
        />
      </details>
    </div>
    {#if setup.selected && !session.modelAvailable}<p>
        Start the saved service or choose another available model after reconnecting.
      </p>{/if}
    <div class="layout">
      <ModelLibraryMolecule {setup} {selected} {picker} {rows} />
      <div class="review">
        {#if selected}
          {#key selected}
            {#key session.snapshot?.session}
              <ModelReviewMolecule model={selected} {setup} {session} {server} {importer} {busy} />
            {/key}
          {/key}
        {/if}
        {#if importer.pending}<p role="status">
            Registering {importer.pending}… This can take several minutes.
          </p>
        {:else if importer.notice}<p role="status">{importer.notice}</p>
        {:else if importer.error}<p role="alert">{importer.error}</p>{/if}
        <ConnectionDetailsMolecule {setup} session={session.snapshot?.session} />
      </div>
    </div>
  {/if}
</div>

<style>
  .connection {
    overflow-wrap: anywhere;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 18px;
    border: 1px solid #ffffff19;
    border-radius: 16px;
    background: #ffffff06;
  }
  header :global(button) {
    flex-shrink: 0;
  }
  header p {
    margin: 5px 0 0;
    font-size: 12px;
  }
  strong {
    font-size: 16px;
    font-weight: 550;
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
    margin-top: 18px;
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
  @media (max-height: 700px) {
    .review {
      position: static;
    }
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
