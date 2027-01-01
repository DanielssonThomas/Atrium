<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Runtime } from '../../libs/native';
  import { Conversation } from '../../libs/runtime';
  import { WorkspaceTemplate } from '../../libs/workspace';
  let { runtime }: { runtime: Runtime } = $props();
  const session = new Conversation(untrack(() => runtime));
  onMount(() => {
    void session.connect();
    return () => session.dispose();
  });
</script>

<svelte:window ononline={() => session.wake()} onfocus={() => session.wake()} />
<svelte:document
  onvisibilitychange={() => {
    if (!document.hidden) session.wake();
  }}
/>
<WorkspaceTemplate {session} />
