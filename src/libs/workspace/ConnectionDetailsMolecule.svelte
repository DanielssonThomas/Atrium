<script lang="ts">
  import type { Setup } from '../native';
  let { setup, session }: { setup: Setup; session?: string } = $props();
</script>

<footer>
  <p>
    Hermes requires at least {setup.min_context.toLocaleString('en-US')} tokens. Atrium checks the selected model
    before connecting.
  </p>
  <details>
    <summary>Connection details</summary>
    <p>Closing Atrium leaves accepted work with Hermes.</p>
    {#if setup.launcher}<code>{setup.launcher}</code>{/if}
    {#if setup.selected}<p>
        {setup.automatic ? 'Start an absent gateway automatically' : 'Attach to a running gateway only'}
      </p>{/if}
    {#if session}<code>Session · {session}</code>{/if}
  </details>
</footer>

<style>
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
</style>
