<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import AttachmentMolecule from './attachments/AttachmentMolecule.svelte';
  import { formatAttachments, readAttachment, type StagedFile } from './attachments/attachments';
  import CommandsMolecule from './suggestions/CommandsMolecule.svelte';
  import { commandMatches, parseCommand, type Command } from './suggestions/commands';

  let {
    draft = $bindable(),
    disabled,
    onSubmit,
    assistant = 'Atrium',
    commands = [],
    onCommand,
    accepted,
  }: {
    draft: string;
    disabled: boolean;
    onSubmit: (text: string) => void;
    assistant?: string;
    commands?: Command[];
    onCommand?: (name: string, args: string) => boolean | undefined;
    accepted?: string;
  } = $props();
  let files: StagedFile[] = $state([]);
  let nextId = 0;
  let pending = $state(0);
  let error = $state('');
  let active = $state(0);
  let dismissed = $state('');
  let submittedIds: number[] | undefined = $state();
  let atSubmission = $state<string>();
  let matches = $derived(dismissed === draft ? [] : commandMatches(draft, commands));
  const unavailable = $derived(disabled && !(onCommand && draft.startsWith('/')));

  $effect(() => {
    if (submittedIds && (accepted === undefined ? !draft : accepted !== atSubmission)) {
      files = files.filter((file) => !submittedIds?.includes(file.id));
      submittedIds = undefined;
    }
  });

  async function stage(list: FileList | File[]) {
    const selected = Array.from(list);
    if (files.length + pending + selected.length > 8) {
      files = [...files, { id: nextId++, name: 'Selection', error: 'Select up to eight files.' }];
      return;
    }
    pending += selected.length;
    const results = await Promise.all(selected.map((file) => readAttachment(file, nextId++)));
    files = [...files, ...results];
    pending -= selected.length;
  }
  function choose(command: Command) {
    draft = '/' + command.name + ' ';
    error = '';
    active = 0;
  }
  function submit() {
    if (unavailable || !draft.trim() || pending || files.some((file) => file.error)) return;
    const parsed = parseCommand(draft, commands);
    if (draft.startsWith('/')) {
      if (!parsed?.command || !onCommand) {
        error = 'Unknown command';
        return;
      }
      if (files.length) {
        error = 'Remove staged files before running a command';
        return;
      }
      if (onCommand(parsed.command.name, parsed.args) === false) {
        error = 'This local command accepts no arguments.';
        return;
      }
      draft = '';
      error = '';
      return;
    }
    error = '';
    const text = files.length ? draft + '\n\n' + formatAttachments(files) : draft;
    if (new TextEncoder().encode(text).length > 65536) {
      error = 'Reduce the draft and files to 64 KiB in total.';
      return;
    }
    atSubmission = accepted;
    submittedIds = files.map((file) => file.id);
    try {
      onSubmit(text);
    } catch {
      submittedIds = undefined;
      error = 'Message could not be sent';
    }
  }
  function handleKeydown(event: KeyboardEvent) {
    if (event.isComposing || event.keyCode === 229) return;
    if (matches.length && event.key === 'Escape') {
      event.preventDefault();
      dismissed = draft;
      return;
    }
    if (matches.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
    } else if (
      matches.length &&
      (event.key === 'Tab' ||
        (event.key === 'Enter' && !event.shiftKey && !parseCommand(draft, commands)?.command))
    ) {
      event.preventDefault();
      choose(matches[active % matches.length]);
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }
</script>

<form
  class="composer"
  onsubmit={(event) => {
    event.preventDefault();
    submit();
  }}
  ondragover={(event) => event.preventDefault()}
  ondrop={(event) => {
    event.preventDefault();
    if (event.dataTransfer?.files.length) void stage(event.dataTransfer.files);
  }}
>
  <div class="content">
    {#if matches.length}<CommandsMolecule commands={matches} {active} onChoose={choose} />{/if}
    {#if files.length}<AttachmentMolecule
        {files}
        onRemove={(id) => (files = files.filter((file) => file.id !== id))}
      />{/if}
    {#if pending}<p role="status">Reading files…</p>{/if}
    {#if error}<p role="alert">{error}</p>{/if}
    <textarea
      aria-label="Message"
      placeholder={'Ask ' + assistant}
      rows="1"
      bind:value={draft}
      onkeydown={handleKeydown}
      onpaste={(event) => {
        if (event.clipboardData?.files.length) {
          event.preventDefault();
          void stage(event.clipboardData.files);
        }
      }}
    ></textarea>
    <label class="attach" title="Attach text files"
      ><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
        ><path d="M12 5v14M5 12h14" /></svg
      ><input
        aria-label="Attach text files"
        type="file"
        multiple
        onchange={(event) => {
          if (event.currentTarget.files) void stage(event.currentTarget.files);
          event.currentTarget.value = '';
        }}
      /></label
    >
  </div>
  <ButtonAtom
    type="submit"
    disabled={unavailable || !draft.trim() || pending > 0 || files.some((file) => file.error)}
    aria-label="Send message"
    class="send"
  >
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"
      ><path
        d="M12 19V5M6 11l6-6 6 6"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      /></svg
    >
  </ButtonAtom>
</form>

<style>
  .composer {
    position: relative;
    display: flex;
    align-items: end;
    gap: 12px;
    width: 100%;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: 24px;
    background: color-mix(in srgb, var(--panel) 90%, transparent);
  }
  .content {
    padding-left: 38px;
    text-align: left;
    flex: 1;
    min-width: 0;
  }
  .attach {
    position: absolute;
    display: grid;
    place-items: center;
    left: 10px;
    bottom: 8px;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: #ffffff0b;
    overflow: hidden;
    color: var(--muted);
    font-size: 0.8em;
  }
  .attach input {
    position: absolute;
    inset: 0;
    width: 100%;
    opacity: 0;
    cursor: pointer;
  }
  .attach:focus-within {
    outline: 2px solid var(--focus);
  }
  p {
    margin: 4px;
  }
  textarea {
    width: 100%;
    flex: 1;
    min-width: 0;
    min-height: 36px;
    max-height: 160px;
    padding: 8px 4px 7px 12px;
    border: 0;
    outline: none;
    resize: none;
    overflow-y: auto;
    field-sizing: content;
    background: transparent;
    color: var(--pearl);
    font: inherit;
    line-height: 21px;
  }
  textarea::placeholder {
    color: var(--muted);
  }
  .composer:focus-within {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }
  .composer :global(.send) {
    display: grid;
    flex: 0 0 36px;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 8px;
    border: 0;
    border-radius: 50%;
    background: var(--pearl);
    color: var(--canvas);
  }
  svg {
    width: 20px;
    height: 20px;
  }
</style>
