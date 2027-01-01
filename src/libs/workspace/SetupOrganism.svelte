<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import type { Conversation } from '../runtime';
  import TurnReviewMolecule from './TurnReviewMolecule.svelte';
  import type { Services } from '../native';
  import ServerMolecule from './ServerMolecule.svelte';
  let { session, server }: { session: Conversation; server: Services['server'] } = $props();
  let model = $state('');
  let automatic = $state(true);
  const setup = $derived(session.setup);
  const busy = $derived(
    session.phase === 'checking' || session.phase === 'connecting' || !!session.operation,
  );
</script>

<h3>Local conversation</h3>
<p>
  Atrium uses a separate Hermes home for your messages. Closing the window leaves accepted work with Hermes.
</p>
{#if session.phase === 'offline'}
  {#if session.retrySeconds}
    <p>Disconnected. Retrying in {session.retrySeconds} s.</p>
  {:else}
    <p>Automatic retries paused. Resolve the connection issue below, then try again.</p>
  {/if}
  {#if session.active}<p>
      The last turn was in progress. Reconnecting checks its status without sending it again.
    </p>{/if}
{/if}
{#if setup?.launcher}
  <small>Hermes launcher</small>
  <code>{setup.launcher}</code>
{:else if setup}
  <p>
    Install Hermes for Windows or set HERMES_HOME to the directory containing bin\hermes.exe, then refresh.
  </p>
{/if}
{#if setup && !setup.online}
  <ServerMolecule {server} disabled={busy} refresh={() => void session.connect()} />
{/if}
{#if setup?.selected}
  <h3>{setup.selected}</h3>
  {#if !session.modelAvailable && setup.online}<p>
      Restore this model in Ollama, then reconnect to send a message.
    </p>{/if}
  <p>{setup.automatic ? 'Start an absent gateway automatically' : 'Attach to a running gateway only'}</p>
  {#if session.snapshot}<small>Session</small><code>{session.snapshot.session}</code>{/if}
{:else if setup?.models.length}
  <label
    >Ollama model
    <select bind:value={model}>
      <option value="">Choose a local model</option>
      {#each setup.models as name}<option value={name}>{name}</option>{/each}
    </select>
  </label>
  <label><input type="checkbox" bind:checked={automatic} /> Start the gateway if absent</label>
  <p>
    Hermes requires a context window of at least 64,000 tokens. Atrium checks the selected model before
    connecting.
  </p>
  <p>
    Connect runs the launcher above and saves this model choice locally. Hermes may download runtime
    dependencies and create files in Atrium’s data folder. It will not start at login.
  </p>
  <ButtonAtom
    class="primary"
    disabled={busy || !model || !setup.launcher}
    onclick={() => session.configure(model, automatic)}>Connect Hermes</ButtonAtom
  >
{:else if setup?.online}
  <p>No compatible local models found. Install a local text model in Ollama, then refresh.</p>
{/if}
{#if session.issue}<p role="alert">{session.issue}</p>{/if}
{#if session.snapshot?.uncertain}
  <TurnReviewMolecule
    recovery={session.snapshot.recovery}
    disabled={busy || session.phase !== 'ready'}
    onResolve={(key) => session.resolve(key)}
  />
{/if}
<ButtonAtom disabled={busy} onclick={() => session.connect()}
  >{busy
    ? 'Connecting…'
    : session.retrySeconds
      ? 'Retry now'
      : setup?.selected
        ? 'Reconnect'
        : 'Refresh'}</ButtonAtom
>

<style>
  code {
    display: block;
    overflow-wrap: anywhere;
    line-height: 1.55;
    padding: 12px;
    background: #0003;
    border-radius: 12px;
    margin: 6px 0 16px;
  }
  small {
    color: var(--muted);
  }
  label {
    display: block;
    margin: 20px 0;
  }
  select {
    width: 100%;
    margin-top: 8px;
  }
  input {
    accent-color: var(--pearl);
  }
  [role='alert'] {
    color: var(--warning);
  }
</style>
