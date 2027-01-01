<script lang="ts">
  import { onDestroy } from 'svelte';
  import { ButtonAtom } from '../../ui/button';
  import { parseProject } from './project';
  let { clean, revision = $bindable() }: { clean: boolean; revision?: string } = $props();
  let current = $state<ReturnType<typeof parseProject>>();
  let loading = $state(false);
  let loaded = $state('');
  let issue = $state('');
  let serial = 0;
  let input: HTMLInputElement;
  function clear() {
    serial++;
    current = undefined;
    revision = undefined;
    issue = '';
    loading = false;
  }
  onDestroy(() => {
    serial++;
  });
  async function load() {
    const file = input.files?.[0];
    input.value = '';
    clear();
    if (!file) return;
    loading = true;
    const turn = serial;
    try {
      if (file.size > 131072) throw Error();
      const project = parseProject(await file.text());
      if (serial !== turn) return;
      current = project;
      revision = project.revision;
      loaded = new Date().toLocaleString();
    } catch {
      if (serial === turn) issue = 'Project unavailable. Check the export, revision match and 128 KiB limit.';
    } finally {
      if (serial === turn) loading = false;
    }
  }
</script>

<article aria-label="Project review">
  <h4>Project</h4>
  <label
    >Open authorized GitHub review JSON
    <input type="file" accept=".json,application/json" bind:this={input} onchange={load} />
  </label>
  {#if loading}<p role="status">Reading local export…</p>
  {:else if issue}<p role="alert">{issue}</p>
  {:else if current}
    <section aria-label="Document">
      <p>GitHub snapshot · opened {loaded} · verify freshness in the repository</p>
      <strong><bdi>{current.repo} #{current.pr.number} · {current.pr.title}</bdi></strong>
      <p>{current.pr.state} · updated {current.pr.updated}</p>
      <p>Head · {current.revision}</p>
      {#if !clean}
        {#each current.issues as item}
          <p><bdi>{item.repo} #{item.number} · {item.title}</bdi> · {item.state} · {item.updated}</p>
        {:else}<p>No linked issues in this export.</p>{/each}
        {#if current.issueCount > current.issues.length}<p>
            Showing {current.issues.length} of {current.issueCount} linked issues.
          </p>{/if}
      {/if}
    </section>
    <section aria-label="Check comparison">
      <strong>Checks at this revision</strong>
      {#each current.runs as run}
        {#if !clean || run.result !== 'SUCCESS'}
          <p role={run.completed && run.result !== 'SUCCESS' ? 'alert' : undefined}>
            <bdi>{run.name}</bdi> · {run.result} · {run.at ?? 'Time unavailable'}
          </p>
        {/if}
      {:else}<p role="alert">GitHub check results unavailable.</p>{/each}
      {#if current.checkCount > current.runs.length}<p role="alert">
          Partial check coverage · {current.runs.length} of {current.checkCount} contexts.
        </p>{/if}
      <p>Screenshot, asset and playable sample unavailable in this GitHub export.</p>
    </section>
    <ButtonAtom onclick={clear}>Clear project</ButtonAtom>
  {:else}
    <p>
      Use the Activity review query in docs/plan.md. This local snapshot clears when you leave Activity. No
      project actions run.
    </p>
  {/if}
</article>

<style>
  input {
    display: block;
    max-width: 100%;
    margin-top: 8px;
    color: var(--text);
  }
  input::file-selector-button {
    color: inherit;
    background: var(--panel);
    border: 1px solid var(--line);
    padding: 9px 14px;
    border-radius: 20px;
    cursor: pointer;
  }
  section {
    max-height: 224px;
    overflow: auto;
  }
  strong {
    color: var(--text);
  }
</style>
