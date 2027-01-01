<script lang="ts">
  import { ButtonAtom } from '../ui/button';

  let {
    draft = $bindable(),
    disabled,
    onSubmit,
  }: { draft: string; disabled: boolean; onSubmit: (text: string) => void } = $props();

  function submit() {
    if (!disabled && draft.trim()) onSubmit(draft);
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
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
>
  <textarea
    aria-label="Message"
    placeholder="Ask Atrium"
    rows="1"
    bind:value={draft}
    onkeydown={handleKeydown}
  ></textarea>
  <ButtonAtom type="submit" disabled={disabled || !draft.trim()} aria-label="Send message" class="send">
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
      <path
        d="M12 19V5M6 11l6-6 6 6"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </ButtonAtom>
</form>

<style>
  .composer {
    display: flex;
    align-items: end;
    gap: 12px;
    width: 100%;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: 24px;
    background: color-mix(in srgb, var(--panel) 90%, transparent);
  }
  textarea {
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
