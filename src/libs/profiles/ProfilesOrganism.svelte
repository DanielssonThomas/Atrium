<script lang="ts">
  import PackageInputMolecule from './PackageInputMolecule.svelte';
  import { ButtonAtom } from '../ui/button';
  import { defaults, preview, style, type Identity, type Mode } from './identity';
  import type { Profiles } from './profiles.svelte';
  import SelectionMolecule from './SelectionMolecule.svelte';
  import StyleMolecule from './StyleMolecule.svelte';
  import IdentityPreviewMolecule from './IdentityPreviewMolecule.svelte';

  import type { Services } from '../native';
  import MigrationMolecule from './migration/MigrationMolecule.svelte';
  let {
    profiles,
    migrate,
    model,
    appearance,
  }: { profiles: Profiles; migrate?: Services['migrate']; model?: string; appearance?: () => void } =
    $props();
  let selected = $state('');
  let page = $state<'new' | 'import' | 'edit' | 'list' | 'migrate'>('list');
  function blank(): Omit<Identity, 'modes'> & { modes: Mode[] } {
    return { schema: 1, version: 1, name: '', modes: [], guidance: '', ...defaults };
  }
  let draft = $state(blank());
  let json = $state('');
  let candidate = $state.raw<Identity>();
  let message = $state('');
  let reading = $state(false);
  let revision = 0;
  async function reviewFile(file: File) {
    const request = ++revision;
    reading = true;
    error = '';
    try {
      if (file.size > 65536) throw Error('Choose a JSON file of up to 64 KiB.');
      const source = await file.text();
      if (request === revision) candidate = preview(source);
    } catch (e) {
      if (request === revision) error = e instanceof Error ? e.message : 'Could not open this profile.';
    } finally {
      if (request === revision) reading = false;
    }
  }
  let error = $state('');

  function attempt(action?: () => void) {
    error = '';
    message = '';
    try {
      action?.();
    } catch (reason) {
      error = reason instanceof Error ? reason.message : 'Could not save this profile.';
    }
  }

  function close() {
    revision++;
    reading = false;
    page = 'list';
    candidate = undefined;
    draft = blank();
    json = '';
    error = '';
    message = '';
  }

  function begin(edit: boolean) {
    close();
    page = edit ? 'edit' : 'new';
    if (edit) Object.assign(draft, style(profiles.mode ?? profiles.current));
  }

  function install() {
    if (!candidate) return;
    const id = profiles.install(candidate);
    close();
    selected = id;
    message = 'Installed locally. Choose Activate to switch assistants.';
  }
</script>

<section>
  {#if profiles.problem}
    <p role="alert">{profiles.problem}</p>
  {:else if page === 'migrate'}
    <MigrationMolecule {profiles} {migrate} {close} />
  {:else if page === 'list'}
    <SelectionMolecule {profiles} {model} bind:selected {attempt} edit={() => begin(true)} />
    <div>
      {#if appearance}<ButtonAtom onclick={appearance}>Emblem size</ButtonAtom>{/if}
      <ButtonAtom onclick={() => begin(false)}>New profile</ButtonAtom>
      <ButtonAtom
        onclick={() => {
          close();
          page = 'migrate';
        }}>Migrate notebook</ButtonAtom
      >
      <ButtonAtom
        onclick={() => {
          close();
          page = 'import';
        }}>Import JSON</ButtonAtom
      >
    </div>
  {:else}
    {#if candidate}
      <IdentityPreviewMolecule {candidate} install={() => attempt(install)} />
    {:else}
      {#if page !== 'edit'}<p>
          Use a nickname and style preferences only. Leave out personal details, secrets and file locations.
        </p>{/if}
      {#if page === 'import'}
        <PackageInputMolecule {reading} {reviewFile} bind:json />
      {:else}
        {#if page === 'new'}
          <label>Profile name <input maxlength="48" bind:value={draft.name} /></label>
        {:else}
          <h3>{profiles.mode?.name ?? profiles.current.name}</h3>
        {/if}
        <StyleMolecule bind:value={draft} />
        {#if page === 'new'}
          {#each draft.modes as mode, index (mode.id)}
            <label>Mode {index + 1} <input maxlength="48" bind:value={mode.name} /></label>
            <StyleMolecule bind:value={draft.modes[index]} />
            <ButtonAtom onclick={() => draft.modes.splice(index, 1)}>Remove mode</ButtonAtom>
          {/each}
          <ButtonAtom
            disabled={draft.modes.length >= 12}
            onclick={() => draft.modes.push({ name: '', id: `mode-${crypto.randomUUID()}`, ...style(draft) })}
            >Add mode</ButtonAtom
          >
        {/if}
      {/if}
      {#if page === 'edit'}
        <ButtonAtom
          class="primary"
          onclick={() =>
            attempt(() => {
              profiles.apply(style(draft));
              close();
            })}>Apply</ButtonAtom
        >
        <ButtonAtom
          onclick={() =>
            attempt(() => {
              profiles.apply(null);
              close();
            })}>Reset style</ButtonAtom
        >
      {:else}
        <ButtonAtom
          class="primary"
          disabled={reading}
          onclick={() => attempt(() => (candidate = preview(page === 'new' ? JSON.stringify(draft) : json)))}
          >Preview</ButtonAtom
        >
      {/if}
    {/if}
    <ButtonAtom onclick={close}>Cancel</ButtonAtom>
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
  {#if message}<p role="status">{message}</p>{/if}
</section>

<style>
  section {
    overflow-wrap: anywhere;
  }
  h3 {
    margin-top: 0;
  }
  label {
    display: grid;
    gap: 6px;
    margin: 12px 0;
  }
  input {
    width: 100%;
    min-width: 0;
    font: inherit;
    padding: var(--space);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    color: inherit;
    background: var(--canvas);
    resize: vertical;
  }
  div {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 16px;
  }

  [role='alert'] {
    color: var(--warning);
  }
</style>
