<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import type { ModelConnection } from './model-connection.svelte';
  import type { Conversation } from '../runtime';
  let {
    session,
    connected,
    connection,
    disabled,
    toggleCloud,
    filtered,
  }: {
    session: Conversation;
    connected: boolean;
    connection: ModelConnection;
    toggleCloud: () => void;
    filtered: boolean;
    disabled: boolean;
  } = $props();
  const setup = $derived(session.setup);
  const launcher = $derived(setup?.launcher ?? null);
  const states: Record<string, string> = {
    checking: 'Checking Hermes…',
    missing: 'Install Hermes for Windows to connect.',
    custom: 'Custom routes are unsupported. Choose the standard ChatGPT endpoint in Hermes.',
    unavailable: 'Could not verify access. Check Hermes or refresh.',
    signin: 'Use your subscription through Hermes.',
    denied: 'Access denied. Review your workspace permissions in Hermes.',
  };
</script>

<header>
  <div>
    <strong>{setup?.selected ?? 'Choose a model'}</strong>
    <p>
      {setup?.provider === 'chatgpt' ? 'ChatGPT' : setup?.provider === 'ollama' ? 'Ollama' : 'Hermes Local'} ·
      {setup?.selected
        ? connected
          ? session.active
            ? 'Running'
            : 'Connected'
          : 'Saved connection'
        : 'Default'} · {setup?.launcher ? 'Hermes installed' : 'Setup required'}
    </p>
  </div>
  <div class="cloud">
    <span
      ><strong>ChatGPT</strong> · {connection.cloud.state === 'ready'
        ? `${connection.cloud.models.length} models via Hermes`
        : states[connection.cloud.state]}</span
    >
    {#if connection.cloud.state === 'ready'}
      <ButtonAtom aria-pressed={filtered} onclick={toggleCloud}
        >{filtered ? 'Show all' : 'View ChatGPT'}</ButtonAtom
      >
    {:else if connection.cloud.state === 'signin'}
      <ButtonAtom disabled={disabled || connection.signingIn} onclick={() => connection.signIn(launcher)}>
        {connection.signingIn ? 'Finish in your browser…' : 'Sign in with ChatGPT'}
      </ButtonAtom>
    {/if}
  </div>
  <ButtonAtom
    {disabled}
    onclick={() => {
      void connection.inspect(launcher);
      connection.inspectLoaded();
      void session.connect();
    }}
    >{disabled
      ? 'Connecting…'
      : session.retrySeconds
        ? 'Retry now'
        : setup?.selected
          ? 'Refresh and reconnect'
          : 'Refresh'}</ButtonAtom
  >
</header>

<style>
  header {
    flex-wrap: wrap;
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
  header > div > strong {
    font-size: 16px;
    font-weight: 550;
  }
  .cloud {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    font-size: 13px;
    color: var(--muted);
  }
  .cloud strong {
    font-weight: 550;
    color: var(--pearl);
  }
</style>
