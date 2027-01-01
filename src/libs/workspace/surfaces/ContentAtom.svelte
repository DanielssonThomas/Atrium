<script lang="ts">
  import type { Content } from './contract';
  let { content }: { content: Content } = $props();
</script>

<div>
  <small>Assistant card · {content.source}</small>
  <p>{content.body}</p>
</div>

<style>
  div {
    padding: 8px 14px;
    overflow: auto;
    overflow-wrap: anywhere;
  }
  small {
    color: var(--muted);
  }
  p {
    white-space: pre-wrap;
    line-height: 1.55;
    margin: 6px 0;
  }
</style>
