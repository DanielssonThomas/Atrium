<script lang="ts">
  import { ButtonAtom } from '../ui/button';

  let {
    recovery,
    disabled,
    onResolve,
  }: {
    recovery: string | null;
    disabled: boolean;
    onResolve: (recovery: string) => Promise<void>;
  } = $props();
  let reviewed = $state<string | null>(null);
  let pending = $state(false);
  let generation = 0;

  $effect(() => {
    // Any new recovery or disabled state requires a fresh review.
    void recovery;
    void disabled;
    reviewed = null;
    pending = false;
    generation += 1;
  });

  function cancel() {
    reviewed = null;
  }
  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && reviewed !== null) {
      event.preventDefault();
      cancel();
    }
  }
  async function resolve() {
    const token = recovery;
    if (disabled || pending || token === null || reviewed !== token) return;
    const current = generation;
    pending = true;
    try {
      await onResolve(token);
    } catch {
      // The owner presents the failure; another attempt must start with a review.
    } finally {
      if (current === generation) {
        pending = false;
        reviewed = null;
      }
    }
  }
</script>

{#if recovery === null}
  <p>
    The last submission is unconfirmed. Sending is locked to prevent a duplicate. Check the original session
    in Hermes, then reconnect to check its status.
  </p>
{:else}
  <div>
    <p>
      Hermes has explicitly marked the last turn as unknown. Its effects may have occurred. Review the
      original session in Hermes before continuing.
    </p>
    {#if reviewed === recovery}
      <p>Acknowledging won't rerun or undo the turn and can let queued work resume.</p>
      <ButtonAtom disabled={disabled || pending} onkeydown={onKeydown} onclick={resolve}
        >Acknowledge and continue</ButtonAtom
      >
      <ButtonAtom disabled={pending} onkeydown={onKeydown} onclick={cancel}>Cancel</ButtonAtom>
    {:else}
      <ButtonAtom
        disabled={disabled || pending}
        onclick={() => {
          reviewed = recovery;
        }}>Review turn</ButtonAtom
      >
    {/if}
  </div>
{/if}
