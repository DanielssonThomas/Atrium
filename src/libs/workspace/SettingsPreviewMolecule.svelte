<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Appearance } from './appearance.svelte';
  let { look, sample, children }: { look: Appearance; sample: Snippet; children: Snippet } = $props();
</script>

<div class="layout">
  <figure>
    <div class="frame"><div class={{ compact: look.compact }}>{@render sample()}</div></div>
    <figcaption>Preview · {look.preview === 'visualizer' ? 'Audio visualizer' : look.preview}</figcaption>
  </figure>
  <div class="preferences">{@render children()}</div>
</div>

<style>
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(300px, 0.95fr);
    gap: clamp(18px, 3vw, 38px);
    align-items: start;
  }
  figure,
  .preferences {
    margin: 0;
    border-radius: 20px;
    background: #ffffff06;
    border: 1px solid #ffffff19;
    padding: clamp(18px, 2vw, 30px);
  }
  figure {
    position: sticky;
    top: 10px;
    display: grid;
    place-items: center;
    height: min(62vh, 550px);
    grid-template-rows: minmax(0, 1fr) auto;
    color: var(--muted);
    gap: 12px;
  }
  .frame {
    height: 100%;
    width: 100%;
    container-type: size;
    display: grid;
    place-items: center;
  }
  .frame > div {
    width: min(100cqw, 100cqh);
    aspect-ratio: 1;
  }
  .frame .compact {
    height: var(--corner);
    width: var(--corner);
    place-self: start;
  }
  .preferences :global(h3:first-child) {
    margin-top: 0;
  }
</style>
