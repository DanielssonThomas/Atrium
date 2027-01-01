<script lang="ts">
  import { flushSync, onMount, untrack } from 'svelte';
  import type { Services } from '../../native';
  import { chartPin } from '../statistics/pin.svelte';
  import type { Voice } from '../../voice';
  import { Receipt } from './receipt.svelte';
  import { Narration } from './narration.svelte';
  import ToolbarMolecule from './ToolbarMolecule.svelte';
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
    voice,
  }: { voice?: Voice; profile: string; client: Services['workspace']; hidden: boolean; context: string } =
    $props();
  const pin = chartPin();
  let stage: HTMLElement;
  let attached = $state(false);
  let granted = $state(false);
  let timer: ReturnType<typeof setTimeout>;
  let scene = $state.raw<Scene>({ cards: [] });
  let safe = $state.raw({ x: 0, y: 0, width: 0, height: 0 });
  const receipt = new Receipt();
  let scope = '';
  const observe = () => (hidden ? null : pages.measure(measure(stage, scene, active, narration.pins)));
  const narration: Narration = new Narration(() => ({ voice, scene, stage, hidden, measure: observe }));
  const active = $derived(narration.cue?.base === scene ? narration.cue.id : undefined);
  const cards = $derived(layout(scene, safe, active, narration.pins));
  const chart = $derived(cards.find((c) => c.plot && !c.minimized));
  const pages = new Pages(() => ({ stage, cards, hidden }));
  const broker = untrack(
    () =>
      new Broker(profile, {
        measure: observe,
        present: (next, focus) => {
          if (next !== scene) narration.changed(next);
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
    receipt.clear();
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
    void context;
    void hidden;
    untrack(() => narration.stop());
    if (granted && context !== scope) stop();
  });
  $effect(() => {
    if (attached) {
      void hidden;
      void safe;
      void active;
      untrack(() => void pages.sync());
    }
  });
  onMount(() => {
    const updates = new MutationObserver(() => narration.refresh());
    updates.observe(stage, { subtree: true, attributeFilter: ['data-media', 'data-status'] });
    if (pin) pin.put = (data) => broker.plot(data);
    let unwatch: (() => void) | undefined;
    let disposed = false;
    let disconnect: (() => void) | undefined;
    const resize = new ResizeObserver(() => {
      if (!hidden) safe = rect(stage);
      narration.refresh();
    });
    resize.observe(stage);
    void client
      ?.connect(
        profile,
        tools,
        (name, args) => {
          if (disposed || scope !== context) return { status: 'denied' };
          const pending = pages.sync();
          const dispatch = () => broker.call(name, args);
          const result = pending
            ? pending.then((ok) =>
                ok && !disposed && scope === context ? dispatch() : { status: 'unknown' },
              )
            : dispatch();
          if (name === 'workspace.apply' && granted) receipt.observe(result);
          return result;
        },
        () => {
          stop();
          pages.clear();
          narration.stop();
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
      narration.stop();
      stop();
      updates.disconnect();
      resize.disconnect();
      unwatch?.();
      pages.clear();
      disconnect?.();
    };
  });
</script>

<svelte:document
  onvisibilitychange={() => {
    if (document.hidden) narration.stop();
    if (attached && !document.hidden && !hidden) broker.restore();
  }}
/>
<div class="surface-layer" bind:this={stage} {hidden}>
  {#each cards as card (card.id)}
    <SurfaceMolecule
      {card}
      {pages}
      {narration}
      {hidden}
      full={scene.full === card.id}
      expanded={card.id === scene.expanded}
      manual={(m) => broker.manual(m)}
    />
  {/each}
</div>
{#if !hidden && (attached || cards.length)}
  <ToolbarMolecule
    {scene}
    {broker}
    {voice}
    {attached}
    {granted}
    notice={receipt.notice}
    chartId={chart?.id}
    {narration}
    {allow}
    {stop}
  />
{/if}

<style>
  .surface-layer {
    position: absolute;
    inset: 126px 24px 190px;
    pointer-events: none;
    z-index: 1;
  }
</style>
