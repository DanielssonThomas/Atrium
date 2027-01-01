<script lang="ts">
  import { ButtonAtom } from '../ui/button';

  let {
    install,
    refresh,
    disabled,
  }: { install: () => Promise<void>; refresh: () => Promise<void>; disabled: boolean } = $props();
  let review = $state(false);
  let pending = $state(false);
  let issue = $state('');

  async function consent() {
    if (!review || pending || disabled) return;
    pending = true;
    issue = '';
    try {
      await install();
      await refresh();
    } catch (error) {
      issue = String(error);
    } finally {
      pending = false;
    }
  }
</script>

<section aria-label="Hermes installation">
  {#if pending}
    <p role="status">Verifying the installer and setting up Hermes. This may take several minutes.</p>
  {:else if review}
    <p>
      Download the verified Windows installer from NousResearch on GitHub. It installs Hermes and its
      dependencies in your local app data and adds Hermes to your user PATH. This requires an internet
      connection and disk space for Git, Python and Hermes. Models and account sign-in are separate.
    </p>
    <ButtonAtom {disabled} onclick={consent}>Install Hermes</ButtonAtom>
    <ButtonAtom onclick={() => (review = false)}>Cancel</ButtonAtom>
  {:else}
    <p>Hermes for Windows is missing. Refresh to check again or review the installation.</p>
    <ButtonAtom {disabled} onclick={() => (review = true)}>Review Hermes installation</ButtonAtom>
  {/if}
  {#if issue}<p role="alert">{issue}</p>{/if}
</section>
