<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import type { Conversation } from '../runtime';
  import type { LocalModel, Services } from '../native';
  import type { ModelImport } from './model-import.svelte';
  import TurnReviewMolecule from './TurnReviewMolecule.svelte';
  import ServerMolecule from './ServerMolecule.svelte';
  import ModelLibraryMolecule from './ModelLibraryMolecule.svelte';
  import ModelReviewMolecule from './ModelReviewMolecule.svelte';
  let {
    session,
    server,
    importer,
  }: { session: Conversation; server: Services['server']; importer: ModelImport } = $props();
  let choice = $state('');
  const setup = $derived(session.setup);
  const busy = $derived(
    session.phase === 'checking' || session.phase === 'connecting' || !!session.operation,
  );
  const key = (model: LocalModel) => model.file ?? model.name;
  const selected = $derived(
    setup?.catalog.find((m) => key(m) === choice) ??
      setup?.catalog.find((m) => m.name === setup?.selected) ??
      setup?.catalog[0],
  );
</script>

<div class="connection">
  <header>
    <div>
      <strong>{setup?.selected ?? 'Choose a local reasoning model'}</strong>
      <p>
        Hermes · {setup?.launcher ? 'Installed' : 'Setup required'}　 /　 Ollama · {setup?.online
          ? 'Online'
          : 'Offline'}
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
        ? 'Retrying in ' + session.retrySeconds + ' s.'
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
    {#if !setup.online}<ServerMolecule {server} disabled={busy} refresh={() => void session.connect()} />
    {:else if setup.selected && !session.modelAvailable}<p>
        Restore the selected model in Ollama or choose another model after reconnecting.
      </p>{/if}
    <div class="layout">
      <ModelLibraryMolecule {setup} {selected} choose={(model) => (choice = key(model))} />
      <div class="review">
        {#if selected}
          {#key selected}
            <ModelReviewMolecule model={selected} {setup} {session} {server} {importer} {busy} />
          {/key}
        {/if}
        {#if importer.pending}<p role="status">
            Registering {importer.pending}… This can take several minutes.
          </p>
        {:else if importer.notice}<p role="status">{importer.notice}</p>
        {:else if importer.error}<p role="alert">{importer.error}</p>{/if}
        <footer>
          <p>
            Hermes requires at least {setup.min_context.toLocaleString('en-US')} tokens. Atrium checks the selected
            model before connecting.
          </p>
          <details>
            <summary>Connection details</summary>
            <p>Closing Atrium leaves accepted work with Hermes.</p>
            {#if setup.launcher}<code>{setup.launcher}</code>{/if}
            {#if setup.selected}<p>
                {setup.automatic
                  ? 'Start an absent gateway automatically'
                  : 'Attach to a running gateway only'}
              </p>{/if}
            {#if session.snapshot}<code>Session · {session.snapshot.session}</code>{/if}
          </details>
        </footer>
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
    padding: 14px 18px;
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
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1.42fr) minmax(270px, 1fr);
    align-items: start;
    gap: clamp(16px, 3vw, 40px);
    margin-top: 24px;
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
  footer {
    border-top: 1px solid #ffffff20;
    margin-top: 20px;
    font-size: 13px;
  }
  summary {
    cursor: pointer;
  }
  code {
    font-size: 12px;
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
