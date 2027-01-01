<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  let { children, type = 'button', ...attributes }: HTMLButtonAttributes & { children?: Snippet } = $props();
</script>

<button {type} {...attributes}>
  {@render children?.()}
</button>
