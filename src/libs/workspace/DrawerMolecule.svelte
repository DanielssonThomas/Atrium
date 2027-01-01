<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  let { title, close, children }: { title: string; close: () => void; children: Snippet } = $props();
</script>

<aside aria-label={title}>
  <header>
    <h2>{title}</h2>
    <ButtonAtom aria-label="Close panel" onclick={close}>×</ButtonAtom>
  </header>
  {@render children()}
</aside>

<style>
  aside {
    position: absolute;
    inset: 78px 16px 16px auto;
    width: calc(var(--side) - 16px);
    background: #232429ed;
    border: 1px solid #ffffff19;
    border-radius: 24px;
    padding: 22px;
    overflow: auto;
    scrollbar-width: thin;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 500;
    letter-spacing: -0.03em;
  }
  aside :global(h3) {
    font-size: 15px;
    margin-top: 24px;
    font-weight: 600;
  }
  aside :global(p) {
    line-height: 1.55;
    color: var(--muted);
    font-size: 14px;
  }
  aside :global(button) {
    border-radius: 18px;
    font-size: 13px;
    cursor: pointer;
  }
  header :global(button) {
    font-size: 20px;
    width: 36px;
  }
</style>
