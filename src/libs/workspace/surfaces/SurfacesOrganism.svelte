<script lang="ts">
  import { flushSync, onMount, untrack } from 'svelte';
  import type { Services } from '../../native';
  import { chartPin } from '../statistics/pin.svelte';
  import ShareAtom from './ShareAtom.svelte';
  import { Pages } from './pages.svelte';
  import { Broker } from './broker';
  import { loadView, saveView } from './recovery';
  import { tools } from './contract';
  import { layout, type Scene } from './layout';
  import { measure, rect } from './measure';
  import SurfaceMolecule from './SurfaceMolecule.svelte';
  let {
    profile,
    client,
    hidden,
    context,
  }: { profile: string; client: Services['workspace']; hidden: boolean; context: string } = $props();
  const pin = chartPin();
  let stage: HTMLElement;
  let attached = $state(false);
  let granted = $state(false);
  let dismissed = $state(false);
  let timer: ReturnType<typeof setTimeout>;
  let scene = $state.raw<Scene>({ cards: [] });
  let safe = $state.raw({ x: 0, y: 0, width: 0, height: 0 });
  let scope = '';
  const cards = $derived(layout(scene, safe));
  const chart = $derived(cards.find((c) => c.plot && !c.minimized));
  const pages = new Pages(() => ({ stage, cards, hidden }));
  const broker = untrack(
    () =>
      new Broker(profile, {
        measure: () => (hidden ? null : pages.measure(measure(stage, scene))),
        present: (next, focus) => {
          flushSync(() => {
            scene = next;
            if (!hidden) safe = rect(stage);
          });
          if (attached) saveView(profile, next);
          if (focus)
            stage.querySelector<HTMLElement>(`[data-surface="${focus}"]`)?.focus({ preventScroll: true });
          return pages.sync(focus);
        },
      }),
  );
  function stop() {
    clearTimeout(timer);
    broker.revoke();
    granted = false;
  }
  function allow() {
    stop();
    scope = context;
    broker.authorize();
    granted = true;
    timer = setTimeout(stop, 120000);
  }
  $effect(() => {
    if (granted && context !== scope) stop();
  });
  $effect(() => {
    if (attached) {
      void hidden;
      void safe;
      untrack(() => void pages.sync());
    }
  });
  onMount(() => {
    if (pin) pin.put = (data) => broker.plot(data);
    let unwatch: (() => void) | undefined;
    let disposed = false;
    let disconnect: (() => void) | undefined;
    const resize = new ResizeObserver(() => {
      if (!hidden) safe = rect(stage);
    });
    resize.observe(stage);
    void client
      ?.connect(
        profile,
        tools,
        (name, args) => {
          if (disposed || scope !== context) return { status: 'denied' };
          const pending = pages.sync();
          if (!pending) return broker.call(name, args);
          return pending.then((ok) =>
            ok && !disposed && scope === context ? broker.call(name, args) : { status: 'unknown' },
          );
        },
        () => {
          stop();
          pages.clear();
          attached = false;
        },
      )
      .then((off) => {
        if (!off) return;
        if (disposed) return off();
        disconnect = off;
        pages.layout = off.layout;
        void off
          .watch?.(() => void pages.sync())
          .then((stop) => {
            if (disposed) stop();
            else unwatch = stop;
          })
          .catch(() => {});
        attached = true;
        const saved = loadView(profile);
        if (saved) broker.restore(saved);
      })
      .catch(() => {});
    return () => {
      if (pin) pin.put = undefined;
      disposed = true;
      stop();
      resize.disconnect();
      unwatch?.();
      pages.clear();
      disconnect?.();
    };
  });
</script>

<svelte:document
  onvisibilitychange={() => {
    if (attached && !document.hidden && !hidden) broker.restore();
  }}
/>
<div class="surface-layer" bind:this={stage} {hidden}>
  {#each cards as card (card.id)}
    <SurfaceMolecule
      {card}
      {pages}
      full={scene.full === card.id}
      expanded={card.id === scene.expanded}
      manual={(m) => broker.manual(m)}
    />
  {/each}
</div>
{#if !hidden && (attached || cards.some((c) => c.minimized))}
  <aside aria-label="Local workspace tools">
    {#if granted}
      <span>Layout access active</span>
      {#if chart}
        {#key chart.id}<ShareAtom id={chart.id} share={(id) => broker.share(id)} />{/key}
      {/if}
      <button type="button" onclick={stop}>Revoke</button>
    {:else if attached && !dismissed}
      <span
        >Only allow a local client you started. It can read positions and display untrusted cards for two
        minutes.</span
      >
      <button type="button" onclick={allow}>Allow layout tools</button>
      <button type="button" onclick={() => (dismissed = true)}>Dismiss</button>
    {/if}
    {#each scene.cards.filter((c) => c.minimized) as item (item.id)}
      <button type="button" onclick={() => broker.manual({ action: 'restore', id: item.id })}
        >Restore {item.content.title}</button
      >
    {/each}
  </aside>
{/if}

<style>
  .surface-layer {
    position: absolute;
    inset: 126px 24px 190px;
    pointer-events: none;
    z-index: 1;
  }
  aside {
    position: absolute;
    inset: 68px 24px auto;
    display: flex;
    align-items: center;
    gap: 10px;
    overflow: auto;
    z-index: 1;
    max-height: 56px;
    font-size: 13px;
  }
  span {
    max-width: 510px;
    color: var(--pearl);
  }
  button {
    white-space: nowrap;
    max-width: 240px;
    overflow: hidden;
    text-overflow: ellipsis;
    flex: none;
  }
</style>
