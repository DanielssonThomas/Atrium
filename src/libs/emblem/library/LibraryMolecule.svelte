<script lang="ts">
  import { ButtonAtom } from '../../ui/button';
  import { resolveFinish, type Finish, type Material } from './package';
  import type { Library } from './library.svelte';
  import type { EmblemState } from '../motion';
  let {
    library,
    finish,
    preview,
  }: { library: Library; finish: Finish; preview: (state: EmblemState) => void } = $props();
  let rights = $state(false);
  let file = $state<File>();
  let credit = $state('');
  let material = $state<Material>('fixed');
  let fallback = $state(false);
  const draft = $derived(library.draft);
  const active = $derived(library.active);
  const png = $derived(file?.name.toLowerCase().endsWith('.png'));
  function choose(e: Event & { currentTarget: HTMLInputElement }) {
    library.cancel();
    rights = false;
    file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
  }
  async function prepare() {
    if (!file || !rights) return;
    const source = file;
    file = undefined;
    rights = false;
    fallback = false;
    await library.import(source, credit, material);
    if (library.draft) preview('listening');
  }
  function exportFile(text: string) {
    const link = document.createElement('a');
    link.download = 'emblem.json';
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    try {
      link.click();
    } finally {
      URL.revokeObjectURL(link.href);
    }
  }
  function map(node: HTMLCanvasElement, source: HTMLCanvasElement) {
    node.width = source.width;
    node.height = source.height;
    node.getContext('2d')?.drawImage(source, 0, 0);
  }
</script>

<section aria-label="Emblem library">
  <h3>Emblem library</h3>
  <p>Active · {active?.name ?? 'Built-in lotus'} {active ? `· ${active.id.slice(0, 12)}` : ''}</p>
  <p>
    Use a static PNG up to 2048 px or an Atrium emblem JSON. <a
      href="/skills/author-emblem/SKILL.md"
      download="SKILL.md">Authoring skill</a
    >
  </p>
  <label>Choose artwork <input type="file" accept=".png,.json" onchange={choose} /></label>
  {#if file}
    <p>{file.name}</p>
    {#if png}
      <label>Credit <input maxlength="80" bind:value={credit} /></label>
      <label
        >Material
        <select bind:value={material}>
          <option value="fixed">Fixed · keep source colors</option>
          <option value="profile">Profile face, rim and finish</option>
          <option value="satin">Profile colors · satin only</option>
        </select>
      </label>
    {/if}
    <label><input type="checkbox" bind:checked={rights} /> I have permission to use this artwork.</label>
    <ButtonAtom disabled={!rights || (png && !credit.trim())} onclick={prepare}>Prepare preview</ButtonAtom>
  {/if}
  {#if library.pending}<p role="status">Preparing artwork…</p>{/if}
  {#if library.error}<p role="alert">{library.error}</p>{/if}
  {#if draft}
    {#key draft.id}
      <article>
        <strong>{draft.name} · v{draft.version}</strong>
        <p>{draft.credit} · {draft.width} × {draft.height} · {draft.pieces.length} pieces</p>
        <canvas aria-label="Piece boundaries" {@attach (node) => map(node, draft.map)}></canvas>
        <p>
          Each color marks a cut. Check protected details and both sizes. All five motion states inherit
          Atrium transitions.
        </p>
        <ButtonAtom onclick={() => preview('listening')}>Assembled</ButtonAtom>
        <ButtonAtom onclick={() => preview('idle')}>Exploded</ButtonAtom>
        <p>Finish · {resolveFinish(draft.material, finish) ?? 'Fixed artwork'}</p>
        {#if draft.material === 'satin'}
          <label
            ><input type="checkbox" bind:checked={fallback} /> Use satin when a profile or mode requests another
            finish.</label
          >
        {/if}
        <p>SHA-256 <code>{draft.id}</code></p>
        <ButtonAtom onclick={() => exportFile(draft.text)}>Export package</ButtonAtom>
        <ButtonAtom
          disabled={draft.material === 'satin' && !fallback}
          onclick={() => library.approve(draft.id, fallback)}>Approve and activate</ButtonAtom
        >
        <ButtonAtom onclick={() => library.cancel()}>Decline</ButtonAtom>
      </article>
    {/key}
  {/if}
  {#if library.shelf.active}
    <ButtonAtom onclick={() => library.switchBack('')}>Restore lotus</ButtonAtom>
  {/if}
  {#if library.shelf.previous}
    <ButtonAtom onclick={() => library.switchBack(library.shelf.previous)}
      >Revert · {library.shelf.previous.slice(0, 12)}</ButtonAtom
    >
  {/if}
  {#each library.shelf.ids as id}
    {#if id !== library.shelf.active}
      <div>
        <ButtonAtom
          onclick={() => {
            file = undefined;
            fallback = false;
            void library.load(id);
          }}>Review · {id.slice(0, 12)}</ButtonAtom
        >
        {#if library.shelf.previous !== id}<ButtonAtom onclick={() => library.remove(id)}>Remove</ButtonAtom
          >{/if}
      </div>
    {/if}
  {/each}
</section>

<style>
  section {
    margin-top: 24px;
    border-top: 1px solid #ffffff20;
    overflow-wrap: anywhere;
  }
  article {
    background: #ffffff08;
    padding: 12px;
    border-radius: 12px;
    margin: 12px 0;
  }
  canvas {
    width: 100%;
    height: 100px;
    object-fit: contain;
  }
  p,
  label,
  code {
    font-size: 12px;
    color: var(--muted);
    line-height: 1.55;
  }
  label,
  input[type='file'],
  select {
    display: block;
    margin: 10px 0;
    max-width: 100%;
  }
  a {
    color: var(--text);
  }
  input,
  select {
    color-scheme: dark;
  }
</style>
