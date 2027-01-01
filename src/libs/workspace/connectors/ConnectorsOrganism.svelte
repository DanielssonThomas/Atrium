<script lang="ts">
  import { onDestroy } from 'svelte';
  import { ButtonAtom } from '../../ui/button';
  import type { ConnectorAction, ConnectorReport, Services } from '../../native';

  let { profile, name, request }: { profile: string; name: string; request: Services['connector'] } =
    $props();
  let report = $state<ConnectorReport | null>(null);
  let pending = $state(false);
  let notice = $state('');
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const local = (ms: number) => new Date(ms).toLocaleString();
  const mail = $derived(report?.grant === 'gmail.readonly');
  function authorize(action: 'connect' | 'read') {
    if (!report?.revision || report.checked + 60000 <= Date.now()) {
      clear('Observation expired. Inspect again.');
      return;
    }
    const { account, revision } = report;
    if (action === 'connect') void check({ action, revision });
    else if (account) void check({ action, revision, account });
  }
  function clear(message = '') {
    generation++;
    clearTimeout(timer);
    pending = false;
    report = null;
    notice = message;
  }
  onDestroy(() => clear());

  async function check(action: ConnectorAction) {
    clear();
    const turn = generation;
    pending = true;
    try {
      const current = await request(profile, action);
      if (turn !== generation) return;
      const until = Math.min(current.checked + 60000, current.revision ? (current.expiry ?? 0) : Infinity);
      if (until <= Date.now()) throw new Error();
      report = current;
      timer = setTimeout(() => clear('Observation expired. Inspect again.'), until - Date.now());
    } catch {
      if (turn === generation)
        clear('Access unavailable. Check this profile’s sign-in, scope and network, then inspect again.');
    } finally {
      if (turn === generation) pending = false;
    }
  }
</script>

<h2>Connectors · {name}</h2>
<p>
  Inspect the local Google Workspace skill and its grant. No sign-in or network request runs on inspection.
</p>
<ButtonAtom disabled={pending} onclick={() => check({ action: 'inspect' })}>Inspect this profile</ButtonAtom>
<p>
  With an existing Hermes sign-in, request account labels and status from the Nous portal. No guest will be
  created.
</p>
<ButtonAtom disabled={pending} onclick={() => check({ action: 'hosted' })}>Check hosted accounts</ButtonAtom>
<div role="status">{pending ? 'Checking…' : notice}</div>

{#if report}
  <p>Checked {local(report.checked)} · clears after one minute or on leaving this tab.</p>
  {#if report.hosted}
    <h3>Hosted accounts</h3>
    <p>Scopes, expiry and tools unknown. Reads unavailable without verified read-only access.</p>
    <ul>
      {#each report.hosted as row}
        <li><bdi>{row.connector} · {row.label}</bdi> — {row.status}</li>
      {:else}
        <li>No accounts reported. Connect through Hermes and check again.</li>
      {/each}
    </ul>
  {:else}
    <h3>Google Workspace · {report.skill ? 'Skill installed' : 'Skill unavailable'}</h3>
    <p>
      Local scope · {report.grant ?? 'No grant'} · Expires {report.expiry ? local(report.expiry) : 'unknown'}
    </p>
    {#if report.revision}
      {#if report.grant === 'calendar.readonly'}
        <p>Open Activity → Check calendar account to review today’s events.</p>
      {:else if report.account}
        <p>Verified with Google · <bdi>{report.account}</bdi></p>
        <p>
          Request {mail ? 'message and thread totals' : 'the most recently modified file name and time'} from this
          account.
        </p>
        <ButtonAtom onclick={() => authorize('read')}>Approve read</ButtonAtom>
        {#if report.card}
          <article aria-label="Source evidence">
            <strong>{mail ? 'Gmail · Profile totals' : 'Drive · Latest file'}</strong>
            <p><bdi>{report.card}</bdi></p>
            <small
              >Source · Google {mail ? 'Gmail users.getProfile' : 'Drive files.list'} ·
              <bdi>{report.account}</bdi>
              · {local(report.checked)}</small
            >
          </article>
        {/if}
      {:else}
        <p>Connect once to check the account address with Google for this profile.</p>
      {/if}
      {#if report.grant !== 'calendar.readonly'}
        <ButtonAtom onclick={() => authorize('connect')}
          >{report.account ? 'Reconnect' : 'Connect'}</ButtonAtom
        >
      {/if}
    {:else}
      <p>Read unavailable. A missing, expired, broader or unrecognized grant cannot be used.</p>
    {/if}
  {/if}
{/if}
{#if report || pending}
  <ButtonAtom onclick={() => clear('Disconnected locally. Provider grants remain unchanged.')}
    >Disconnect locally</ButtonAtom
  >
{/if}
<details>
  <summary>Connect or revoke in Hermes</summary>
  <p>
    Open this assistant’s isolated Hermes profile. In Connectors, manage hosted accounts. For the Google
    Workspace skill, use its setup flow in your browser and grant only read-only Gmail, Drive or Calendar access. If
    only broader permissions are offered, cancel. Return here and inspect again.
  </p>
  <p>
    To revoke remote access, remove the connection in Hermes or in your Google account’s third-party
    connections. Check again here. Disconnecting locally clears this review only.
  </p>
</details>

<style>
  article {
    padding: 16px;
    margin: 14px 0;
    border: 1px solid var(--line);
    border-radius: 12px;
  }
  details,
  [role='status'] {
    margin-top: 16px;
  }
  article,
  li,
  bdi {
    overflow-wrap: anywhere;
  }
</style>
