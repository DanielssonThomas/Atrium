<script lang="ts">
  import type { Rect } from '../native';
  let {
    card,
    overlap,
    slide = $bindable(),
  }: { card: Rect | null; overlap: boolean; slide: number } = $props();
</script>

<section
  hidden={!card}
  style:left={`${card?.x}px`}
  style:top={`${card?.y}px`}
  style:width={`${card?.width}px`}
  style:height={`${card?.height}px`}
>
  <strong>Local card</strong>
  <input aria-label="Local text" placeholder="Type here" />
  <label
    >Cross edge
    <input type="range" min="0" max="1" step=".01" bind:value={slide} disabled={!overlap} />
  </label>
</section>

<style>
  section {
    position: fixed;
    z-index: 10;
    padding: var(--space);
    background: var(--pearl);
    color: var(--canvas);
    border-radius: var(--radius);
    box-shadow: 0 10px 24px #0005;
    overflow: auto;
    color-scheme: light;
  }
  strong,
  label {
    display: block;
    font-weight: 600;
    margin: var(--space) 0;
  }
  input {
    width: 100%;
    padding: 6px;
    accent-color: var(--panel);
  }
</style>
