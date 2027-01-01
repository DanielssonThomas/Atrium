<script lang="ts">
  import type { Mutation } from './contract';
  import type { Placed } from './layout';
  import type { Narration } from './narration.svelte';
  import MediaAtom from './MediaAtom.svelte';
  import ContentAtom from './ContentAtom.svelte';
  import type { Pages } from './pages.svelte';
  import ChartAtom from '../statistics/ChartAtom.svelte';
  import BrowserAtom from './BrowserAtom.svelte';
  let {
    card,
    manual,
    expanded,
    narration,
    hidden,
    pages,
    full,
  }: {
    narration: Narration;
    hidden: boolean;
    card: Placed;
    manual: (m: Mutation) => void;
    expanded: boolean;
    pages: Pages;
    full: boolean;
  } = $props();
  const pinned = $derived(narration.pins.has(card.id));
  const anchored = $derived(card.content.kind === 'browser');
  function move(dx: number, dy: number, resize: boolean) {
    const { x, y, width, height } = card.base ?? card.box;
    const offset = (v: number) => Math.max(0, Math.round(v));
    manual({
      action: 'place',
      id: card.id,
      bounds: resize
        ? { x, y, width: Math.max(216, width + dx), height: Math.max(110, height + dy) }
        : { x: offset(x + dx), y: offset(y + dy), width, height },
    });
  }
  function keyboard(event: KeyboardEvent) {
    if (anchored) return;
    const direction = { ArrowUp: [0, -16], ArrowDown: [0, 16], ArrowLeft: [-16, 0], ArrowRight: [16, 0] };
    const delta = direction[event.key as keyof typeof direction];
    if (!delta) return;
    event.preventDefault();
    move(delta[0], delta[1], event.shiftKey);
  }
  function drag(e: PointerEvent) {
    if (!anchored && e.button === 0 && e.currentTarget instanceof HTMLElement)
      e.currentTarget.setPointerCapture(e.pointerId);
  }
  function adjust(e: PointerEvent, resize = false) {
    if (e.currentTarget instanceof HTMLElement && e.currentTarget.hasPointerCapture(e.pointerId))
      move(e.movementX, e.movementY, resize);
  }
</script>

<article
  data-surface={card.id}
  data-reference={narration.reference?.id === card.id ? true : undefined}
  data-narrated={narration.cue?.id === card.id ? true : undefined}
  data-pinned={pinned ? true : undefined}
  data-version={card.contentVersion}
  hidden={card.minimized}
  aria-label={card.content.title}
  tabindex="-1"
  style:left={`${card.box.x}px`}
  style:top={`${card.box.y}px`}
  style:width={`${card.box.width}px`}
  style:height={`${card.box.height}px`}
>
  <header>
    <button
      type="button"
      class="title"
      title={anchored ? 'Expand or restore anchor' : 'Bring forward · arrows move · Shift + arrows resize'}
      onpointerdown={drag}
      onpointermove={(e) => adjust(e)}
      onkeydown={keyboard}
      onclick={() => manual({ action: expanded ? 'restore' : 'focus', id: card.id })}
      >{card.content.title}</button
    >
    {#if anchored}
      <button type="button" onclick={() => manual({ action: full ? 'restore' : 'full', id: card.id })}
        >{full ? 'Back' : 'Full'}</button
      >
    {/if}
    <button
      type="button"
      aria-label={pinned ? 'Unpin card' : 'Pin card'}
      aria-pressed={pinned}
      onclick={() => narration.toggle(card.id)}>{pinned ? 'Unpin' : 'Pin'}</button
    >
    <button type="button" aria-label="Minimize" onclick={() => manual({ action: 'minimize', id: card.id })}
      >−</button
    >
    <button type="button" aria-label="Close card" onclick={() => manual({ action: 'close', id: card.id })}
      >×</button
    >
  </header>
  {#if card.plot}
    <ChartAtom data={card.plot} />
  {:else if anchored}
    <BrowserAtom {card} {pages} />
  {:else if card.content.kind !== 'note'}
    {#key card.content}<MediaAtom
        content={card.content}
        visible={!card.minimized && !hidden}
        interrupt={() => narration.stop()}
      />{/key}
  {:else}
    <ContentAtom content={card.content} />
  {/if}
  {#if !anchored}
    <button
      type="button"
      class="resize"
      title="Drag to resize or press Shift + arrows"
      aria-label="Resize card"
      onpointerdown={drag}
      onpointermove={(e) => adjust(e, true)}
      onkeydown={keyboard}
      onclick={(e) => {
        if (!e.detail) move(16, 16, true);
      }}>◢</button
    >
  {/if}
</article>

<style>
  article {
    position: fixed;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 16px;
    background: var(--panel);
    box-shadow: 0 12px 38px #0005;
    pointer-events: auto;
  }
  article:not([hidden]) {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
  }
  article[data-narrated] {
    z-index: 2;
    border-color: var(--focus);
    box-shadow: inset 0 0 0 2px var(--focus);
  }
  article[data-reference] {
    outline: 2px solid var(--focus);
    outline-offset: -3px;
  }
  article[data-pinned] {
    z-index: 3;
  }
  article:focus-within {
    border-color: var(--focus);
  }
  header {
    display: flex;
    padding: 5px;
    border-bottom: 1px solid var(--line);
  }
  button {
    border: none;
    touch-action: none;
  }
  button:hover {
    background: #ffffff17;
  }
  .title {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: left;
    cursor: grab;
  }
  .resize {
    position: absolute;
    bottom: 0;
    right: 0;
    height: 24px;
    color: var(--muted);
    cursor: nwse-resize;
  }
</style>
