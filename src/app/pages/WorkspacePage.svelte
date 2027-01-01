<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Runtime } from '../../libs/native';
  import { Conversation } from '../../libs/runtime';
  import { WorkspaceTemplate } from '../../libs/workspace';
  let { runtime }: { runtime: Runtime } = $props();
  const session = new Conversation(untrack(() => runtime));
  onMount(() => {
    const resume = () => {
      if (session.phase === 'offline') void session.connect();
    };
    window.addEventListener('online', resume);
    window.addEventListener('focus', resume);
    void session.connect();
    return () => {
      session.dispose();
      window.removeEventListener('online', resume);
      window.removeEventListener('focus', resume);
    };
  });
</script>

<WorkspaceTemplate {session} />
