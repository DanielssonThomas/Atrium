<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { ButtonAtom } from '../ui/button';

  let { title, close, children }: { title: string; close: () => void; children: Snippet } = $props();
  let heading: HTMLHeadingElement;
  onMount(() => {
    const before = document.activeElement;
    heading.focus({ preventScroll: true });
    return () => {
      if (
        before instanceof HTMLElement &&
        before.isConnected &&
        (!document.activeElement?.closest('nav') || document.activeElement === before)
      )
        before.focus({ preventScroll: true });
    };
  });
</script>

<section data-page={title} aria-labelledby="page-title">
  <div class="content">
    <header>
      <h1 id="page-title" bind:this={heading} tabindex="-1">{title}</h1>
      <ButtonAtom aria-label="Close {title}" title="Close · Esc" onclick={close}>×</ButtonAtom>
    </header>
    {@render children()}
  </div>
</section>

<style>
  section {
    position: absolute;
    inset: max(76px, calc(16px + var(--corner))) 0 0;
    overflow: auto;
    scrollbar-width: thin;
    overscroll-behavior: contain;
  }
  .content {
    max-width: 1280px;
    width: calc(100% - clamp(48px, 10vw, 144px));
    margin: 0 auto;
    padding: 10px 0 56px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;
  }
  h1 {
    font-size: clamp(26px, 3vw, 34px);
    font-weight: 500;
    letter-spacing: -0.04em;
    margin: 0;
    outline: none;
  }
  section :global(button) {
    cursor: pointer;
    border-radius: 20px;
    font-size: 13px;
  }
  section :global(button:disabled) {
    cursor: default;
  }
  header :global(button) {
    width: 36px;
    padding: 0;
    font-size: 20px;
  }
</style>
