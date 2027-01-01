<script lang="ts">
  import type { Conversation } from '../runtime';
  import { ButtonAtom } from '../ui/button';
  import { ActivityMolecule } from '../memory';

  let { session, profile = 'Current profile' }: { session: Conversation; profile?: string } = $props();
  const usage = $derived(session.snapshot?.usage ?? session.setup?.usage);
  const context = $derived(session.snapshot?.context);
  const used = $derived(context?.tokens);
  const limit = $derived(context?.limit && context.limit > 0 ? context.limit : null);
  const remaining = $derived(used != null && limit ? Math.max(0, limit - used) : null);
  const activity = $derived(usage?.settled && !session.operation ? session.activity() : null);
  let confirming = $state(false);
  let clearing = $state(false);
  let status = $state('');

  async function clear() {
    clearing = true;
    try {
      await session.clearUsage();
      status = 'Local usage cleared.';
    } catch (e) {
      status = String(e);
    } finally {
      confirming = clearing = false;
    }
  }
</script>

<section aria-label="Local conversation usage">
  <h3>{profile} <span>· Local conversation</span></h3>
  {#if usage}
    {#if usage.settled}
      <dl>
        {#each [['Settled turns', usage.settled], ['Reported tokens', usage.tokens], ['Input tokens', usage.input], ['Output tokens', usage.output]] as [label, value]}
          <div>
            <dt>{label}</dt>
            <dd>{value?.toLocaleString() ?? 'Unknown'}</dd>
          </div>
        {/each}
      </dl>
    {/if}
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
      {/if}
    </div>
    {#if usage.settled}
      {#if activity}
        {#await activity}
          <p role="status">Loading retained activity…</p>
        {:then days}
          <ActivityMolecule {days} />
        {:catch}
          <p role="status">
            Daily activity unavailable. Reopen Statistics after the current operation finishes.
          </p>
        {/await}
      {:else}
        <p role="status">Daily activity will refresh after the current operation finishes.</p>
      {/if}
    {/if}
    <footer>
      <div>
        <h4>Stored on this PC</h4>
        <p>
          Usage is stored separately from operation IDs, message hashes and outcomes. Hermes keeps the
          conversation in Atrium’s separate home.
        </p>
      </div>
      {#if confirming}
        <p>
          Remove this profile’s local usage totals and daily activity? This cannot be undone. Your
          conversation and pending work will be kept.
        </p>
        <ButtonAtom disabled={clearing} onclick={() => (confirming = false)}>Keep totals</ButtonAtom>
        <ButtonAtom disabled={clearing || !!session.operation} onclick={clear}>Remove totals</ButtonAtom>
      {:else if usage.settled}
        <ButtonAtom
          disabled={!!session.operation}
          onclick={() => {
            confirming = true;
            status = '';
          }}>Clear usage…</ButtonAtom
        >
      {/if}
    </footer>
    <div role="status">{status}</div>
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
  footer {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
    padding: 22px 0;
    margin-top: 20px;
    border-top: 1px solid var(--line);
  }
  footer div {
    flex: 1 1 65%;
  }
  footer p {
    max-width: 76ch;
    font-size: 13px;
  }
</style>
