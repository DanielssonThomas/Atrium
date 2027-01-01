<script lang="ts">
  import { playback } from './playback';
  import type { Scene } from './scene';
  import type { Services } from '../native';
  let props: Scene & Pick<Services, 'watchVisibility'> = $props();
  let canvas = $state<HTMLCanvasElement>();
  let ring: HTMLElement;
  let player = $state.raw<ReturnType<typeof playback>>();

  $effect(() => {
    if (!canvas) return;
    const view = playback(canvas, ring, props.art, props.watchVisibility);
    player = view;
    return view.dispose;
  });
  $effect(() => {
    const { state, compact, size, pearl, silver, level, bass, bands, finish } = props;
    player?.update({ state, compact, size, pearl, silver, level, bass, bands, finish });
  });
</script>

<div
  aria-hidden="true"
  style:--trim={props.silver}
  style:--diameter={props.compact ? '94%' : `${props.size * 0.97}%`}
>
  {#key props.art}
    <canvas data-art={props.art?.id} bind:this={canvas}></canvas>
  {/key}
  <span bind:this={ring}></span>
</div>

<style>
  div {
    position: relative;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  canvas,
  span {
    position: absolute;
    inset: 0;
    margin: auto;
    width: 100%;
    height: 100%;
  }
  span {
    width: var(--diameter);
    height: var(--diameter);
    box-sizing: border-box;
    border-radius: 50%;
    opacity: 0;
    background: conic-gradient(
      transparent,
      var(--trim) 20%,
      #fff 23%,
      var(--trim) 26%,
      transparent 55%,
      var(--trim) 76%,
      transparent
    );
    mask: radial-gradient(
      closest-side,
      transparent calc(100% - 2px),
      black calc(100% - 1.5px),
      black calc(100% - 0.5px),
      transparent
    );
    transition:
      width 230ms ease,
      height 230ms ease;
    animation: turn 2.4s linear infinite;
  }
  span:not(.visible) {
    animation-play-state: paused;
  }
  @keyframes turn {
    to {
      transform: rotate(1turn);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    span {
      transition: none;
      animation: none;
    }
  }
</style>
