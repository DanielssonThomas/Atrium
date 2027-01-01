<script lang="ts">
  import { ButtonAtom } from '../../ui/button';
  import type { Voice } from '../../voice';
  import type { Conversation } from '../../runtime';
  import type { Services } from '../../native';
  import DayMolecule from './DayMolecule.svelte';
  import ProjectMolecule from './ProjectMolecule.svelte';
  import BoardMolecule from './BoardMolecule.svelte';
  import GovernanceMolecule from './GovernanceMolecule.svelte';

  let {
    profile,
    name,
    services,
    session,
    voice,
  }: {
    profile: string;
    name: string;
    voice?: Voice;
    session?: Pick<Conversation, 'snapshot'>;
    services: Pick<Services, 'kanban' | 'governance' | 'connector'>;
  } = $props();
  const decisions = $derived(session?.snapshot?.decisions);
  let clean = $state(false);
  let inspected = $state(false);
  let revision = $state<string>();
</script>

<section aria-label="Day and project review">
  <header>
    <h3>Review · {name}</h3>
    <ButtonAtom aria-pressed={clean} onclick={() => (clean = !clean)}>Clean view</ButtonAtom>
  </header>
  {#if decisions}<p role="status">Review {decisions} pending conversation decisions in Hermes.</p>{/if}
  {#key profile}
    <div class="grid">
      <DayMolecule {voice} {profile} request={services.connector} {clean} />
      <ProjectMolecule {clean} bind:revision />
    </div>
    <div class="grid">
      <BoardMolecule {profile} {name} {services} {clean} {revision} bind:inspected />
      {#if inspected}
        <GovernanceMolecule {profile} request={services.governance} activity />
      {/if}
    </div>
  {/key}
</section>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 395px), 1fr));
    gap: 18px;
  }
  .grid > :global(article) {
    padding: 20px;
    border: 1px solid var(--line);
    border-radius: 16px;
    background: #ffffff06;
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--muted);
    line-height: 1.55;
  }
  .grid > :global(article h4) {
    margin: 0 0 8px;
    color: var(--text);
    font-size: 16px;
  }
  .grid :global([role='alert']) {
    color: var(--warning);
  }
</style>
