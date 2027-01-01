<script lang="ts">
  import { onDestroy } from 'svelte';
  import { ButtonAtom } from '../../ui/button';
  import type { Voice } from '../../voice';
  import type { ConnectorReport, Services } from '../../native';

  let {
    profile,
    request,
    clean,
    voice,
  }: { voice?: Voice; profile: string; request: Services['connector']; clean: boolean } = $props();
  let report = $state<ConnectorReport>();
  let issue = $state('');
  let busy = $state(false);
  let generation = 0;
  let timer: ReturnType<typeof setTimeout>;
  const day = $derived(report?.today);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const stamp = (time: number) => new Date(time).toLocaleString();
  const clock = (time: number) =>
    new Date(time).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short',
    });
  const conflicts = $derived.by(() => {
    const rows = day?.events ?? [];
    return rows.flatMap((first, index) =>
      rows
        .slice(index + 1)
        .filter((second) => first.busy && second.busy && first.start < second.end && second.start < first.end)
        .map((second) => [first.title, second.title]),
    );
  });

  let narrated = false;
  $effect(() => {
    if (!voice?.speaking) narrated = false;
  });
  function narrate() {
    if (
      !voice ||
      !conflicts.length ||
      !voice.canSpeak ||
      voice.pending ||
      voice.recording ||
      voice.transcribing ||
      !voice.speech.selectedVoice
    )
      return;
    if (voice.speaking) {
      voice.stop();
      return;
    }
    narrated = true;
    const pair = conflicts[0];
    voice.read(`${pair[0]} overlaps ${pair[1]}. Consider moving one block in Calendar.`);
  }

  function clear(message = '') {
    if (narrated && voice?.speaking) voice.stop();
    narrated = false;
    generation++;
    clearTimeout(timer);
    issue = message;
    report = undefined;
    busy = false;
  }
  onDestroy(() => clear());

  async function inspect(read: boolean) {
    if (busy) return;
    const previous = report;
    clear();
    const turn = generation;
    busy = true;
    try {
      const current = read ? previous : await request(profile, { action: 'inspect' });
      if (turn !== generation) return;
      if (
        current?.grant !== 'calendar.readonly' ||
        !current.revision ||
        current.checked + 60000 <= Date.now()
      )
        throw Error();
      const { revision, account } = current;
      if (read && !account) throw Error();
      const next = await request(
        profile,
        read && account ? { action: 'today', revision, account } : { action: 'connect', revision },
      );
      if (turn !== generation) return;
      const until = Math.min(next.checked + 60000, next.expiry ?? 0, next.today?.end ?? Infinity);
      if (
        !next.account ||
        next.revision !== revision ||
        next.grant !== 'calendar.readonly' ||
        (read && (account !== next.account || !next.today)) ||
        until <= Date.now()
      )
        throw Error();
      report = next;
      timer = setTimeout(
        () => clear('Calendar snapshot expired. Check the account again.'),
        until - Date.now(),
      );
    } catch {
      if (turn === generation) clear('Calendar unavailable. Check this profile’s grant and connection.');
    } finally {
      if (turn === generation) busy = false;
    }
  }
</script>

<article aria-label="Calendar">
  <h4>Today · {zone}</h4>
  {#if issue}<p role="alert">{issue}</p>{/if}
  {#if busy}
    <p role="status">Checking calendar…</p>
  {:else if report}
    <p>Google Calendar · <bdi>{report.account}</bdi> · checked {stamp(report.checked)}</p>
    {#if day}
      <p>{stamp(day.start)} to {stamp(day.end)} (exclusive) · events.list</p>
      {#if day.partial}<p role="alert">Partial day. More events and conflicts may exist.</p>{/if}
      {#if !clean}
        <ul>
          {#each day.events as event}
            <li>
              {event.all_day ? 'All day' : clock(event.start) + ' – ' + clock(event.end)}
              · <bdi>{event.title}</bdi>{event.busy ? '' : ' · Free'}
            </li>
          {:else}<li>No blocks returned in this interval.</li>{/each}
        </ul>
      {/if}
      <p role="status">
        {conflicts.length}
        {conflicts.length === 1 ? 'conflict' : 'conflicts'} in these blocks
      </p>
      {#each conflicts.slice(0, 5) as pair}
        <p><bdi>{pair[0]}</bdi> overlaps <bdi>{pair[1]}</bdi>.</p>
      {/each}
      {#if conflicts.length}
        <p>Consider moving one block in Calendar. No meetings have changed.</p>
        {#if voice && !voice.preferences.silent}<ButtonAtom
            disabled={!voice.canSpeak ||
              voice.recording ||
              voice.pending ||
              voice.transcribing ||
              !voice.speech.selectedVoice}
            onclick={narrate}>{voice.speaking ? 'Stop playback' : 'Read first conflict aloud'}</ButtonAtom
          >{/if}
      {/if}
    {:else}
      <p>
        Read up to 32 blocks for this local day, including titles and times. The snapshot clears within a
        minute.
      </p>
    {/if}
    <ButtonAtom onclick={() => inspect(true)}>Read today</ButtonAtom>
    <ButtonAtom onclick={() => clear()}>Clear calendar</ButtonAtom>
  {:else}
    <p>
      {issue ? '' : 'Calendar unavailable until connected.'} In Hermes, authorize only calendar.readonly for this
      profile. Check the primary calendar ID with Google before reading events.
    </p>
    <ButtonAtom onclick={() => inspect(false)}>Check calendar account</ButtonAtom>
  {/if}
</article>
