<script lang="ts">
  import type { Services } from '../native';
  import { BudgetAtom } from '../live';
  import type { Conversation } from '../runtime';
  import UsageRetentionMolecule from './UsageRetentionMolecule.svelte';
  import ReliabilityMolecule from './ReliabilityMolecule.svelte';
  import { ActivityMolecule } from '../memory';

  let {
    broker,
    session,
    profile = 'Current profile',
  }: { broker?: Services['limits']['rehearse']; session: Conversation; profile?: string } = $props();
  const usage = $derived(session.snapshot?.usage ?? session.setup?.usage);
  const parts = $derived(usage?.attribution);
  const context = $derived(session.snapshot?.context);
  const used = $derived(context?.tokens);
  const limit = $derived(context?.limit && context.limit > 0 ? context.limit : null);
  const remaining = $derived(used != null && limit ? Math.max(0, limit - used) : null);
  const activity = $derived(usage?.settled && !session.operation ? session.activity() : null);
</script>

<section aria-label="Conversation usage across providers">
  <h3>{profile} <span>· All saved conversations</span></h3>
  <BudgetAtom {broker} />
  {#if usage}
    <dl>
      {#each [['Settled turns', usage.settled], ['Reported tokens', usage.tokens], ['Input tokens', usage.input], ['Output tokens', usage.output]] as [label, value]}
        <div>
          <dt>{label}</dt>
          <dd>{value?.toLocaleString() ?? 'Unknown'}</dd>
        </div>
      {/each}
    </dl>
    <div class="details">
      {#if usage.settled}
        <article>
          <h4>Token reporting</h4>
          <p>
            {usage.covered.toLocaleString()} of {usage.settled.toLocaleString()} turns reported both input and output
            tokens.
          </p>
          <progress aria-label="Token reporting coverage" value={usage.covered} max={usage.settled}
          ></progress>
          <small>Totals exclude incomplete reports.</small>
          {#if parts}
            <p>
              Project workers · {parts.worker?.toLocaleString() ?? 'Unknown'} tokens<br />
              Voice · {parts.voice?.toLocaleString() ?? 'Unknown'} tokens
            </p>
            <small>
              {parts.covered} of {parts.receipts} additional receipts reported both counters. The total counts each
              receipt once. Model rows show the original turn receipts.
            </small>
          {/if}
        </article>
      {:else}
        <article>
          <h4>No usage recorded</h4>
          <p>Complete a turn with Hermes to see daily activity and reported token counts.</p>
        </article>
      {/if}
      {#if context || usage.settled}
        <article>
          <h4>Current context</h4>
          {#if used != null && limit}
            <p>
              {used.toLocaleString()} of {limit.toLocaleString()} tokens · {remaining?.toLocaleString()} remaining
            </p>
            <progress aria-label="Context window used" value={used} max={limit}></progress>
            {#if used > limit}<small>Reported usage exceeds the context limit.</small>{/if}
          {:else}
            <p>
              {used?.toLocaleString() ?? 'Unknown'} tokens used · {limit?.toLocaleString() ?? 'Unknown'} limit
            </p>
          {/if}
          <small>{context?.source || 'Source unknown'}</small>
        </article>
      {:else if session.setup}<article>
          <h4>Local library</h4>
          <p>
            {session.setup.catalog.filter((item) => item.file).length} Hermes downloads · {session.setup
              .models.length} live Ollama tags
          </p>
          <small>{session.setup.selected ?? 'No reasoning model selected'}</small>
        </article>
      {/if}
    </div>
    {#if usage.settled}
      {#if activity}
        {#await activity}
          <p role="status">Loading retained activity…</p>
        {:then report}
          <ReliabilityMolecule rows={report.routes} clear={(filter) => session.clearUsage(filter)} />
          <ActivityMolecule days={report.days} />
        {:catch}
          <p role="status">
            Daily activity unavailable. Reopen Statistics after the current operation finishes.
          </p>
        {/await}
      {:else}
        <p role="status">Daily activity will refresh after the current operation finishes.</p>
      {/if}
    {/if}
    <UsageRetentionMolecule {session} settled={usage.settled} />
  {:else}
    <p>Usage data is unavailable. Check your connection and local storage.</p>
  {/if}
</section>

<style>
  section {
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
    line-height: 1.5;
  }
  h3,
  h4 {
    margin: 0;
    font-size: 16px;
  }
  span,
  p,
  dt,
  small {
    color: var(--muted);
    font-weight: normal;
  }
  p {
    margin: 6px 0;
  }
  dl,
  .details {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
    gap: 14px;
    margin: 14px 0;
  }
  .details {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr));
  }
  dl div,
  article {
    padding: clamp(14px, 2vw, 24px);
    border-radius: 14px;
    border: 1px solid var(--line);
    background: linear-gradient(130deg, #ffffff0d, #ffffff04);
  }
  dd {
    font-size: clamp(24px, 3vw, 36px);
    font-weight: 600;
    letter-spacing: -0.035em;
    margin: 4px 0 0;
  }
  progress {
    width: 100%;
    display: block;
    margin: 14px 0 8px;
    height: 9px;
    accent-color: var(--pearl);
  }
</style>
