<script lang="ts">
  let {
    text,
    id,
    expanded,
    sticky = $bindable(true),
  }: { text: string; id: string; expanded: boolean; sticky: boolean } = $props();
  let region = $state<HTMLElement>();
  export function jump() {
    if (region) {
      region.scrollTop = region.scrollHeight;
      region.focus({ preventScroll: true });
    }
  }
  $effect(() => {
    if (expanded && sticky && text && region) region.scrollTop = region.scrollHeight;
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scroll for the opened reading region) -->
<section
  class={{ expanded }}
  bind:this={region}
  {id}
  tabindex={expanded ? 0 : undefined}
  aria-label="Reply text"
  onscroll={() => {
    if (expanded && region) sticky = region.scrollHeight - region.scrollTop - region.clientHeight < 4;
  }}
>
  {text}
</section>

<style>
  section {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    line-height: 1.45;
    user-select: text;
    overscroll-behavior: contain;
    margin-top: 8px;
  }
  section:not(.expanded) {
    display: -webkit-box;
    line-clamp: 2;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  section.expanded {
    overflow: auto;
    min-height: 44px;
  }
</style>
