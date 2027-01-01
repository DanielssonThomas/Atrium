<script lang="ts">
  let {
    reading,
    reviewFile,
    json = $bindable(),
  }: { reading: boolean; reviewFile: (file: File) => Promise<void>; json: string } = $props();
</script>

<label
  >Open a local package
  <input
    type="file"
    accept=".json,application/json"
    disabled={reading}
    onchange={(e) => {
      const file = e.currentTarget.files?.[0];
      if (file) void reviewFile(file);
      e.currentTarget.value = '';
    }}
  />
</label>
<label
  >Or paste a presentation package
  <textarea rows="8" maxlength="65536" bind:value={json} placeholder="Paste schema 1 JSON"></textarea>
</label>

<style>
  label {
    display: grid;
    gap: 6px;
    margin: 12px 0;
  }
  input,
  textarea {
    width: 100%;
    min-width: 0;
    font: inherit;
    padding: var(--space);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    color: inherit;
    background: var(--canvas);
    resize: vertical;
  }
</style>
