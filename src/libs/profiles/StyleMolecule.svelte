<script lang="ts">
  import type { Style } from './identity';
  let { value = $bindable() }: { value: Style } = $props();
</script>

<label
  >Style guidance
  <textarea rows="3" maxlength="2000" placeholder="How should replies sound?" bind:value={value.guidance}
  ></textarea>
</label>
<div>
  <label>Pearl <input type="color" bind:value={value.pearl} /></label>
  <label>Silver <input type="color" bind:value={value.silver} /></label>
</div>
<label
  >Finish
  <select bind:value={value.finish}>
    <option value="satin">Satin</option>
    <option value="matte">Matte</option>
    <option value="polished">Polished</option>
  </select>
</label>

<style>
  textarea {
    width: 100%;
    margin-top: 6px;
    resize: vertical;
    font: inherit;
    border-radius: var(--radius);
    padding: var(--space);
    border: 1px solid var(--line);
    background: var(--canvas);
    color: var(--pearl);
  }
  div,
  div label {
    display: flex;
    align-items: center;
    gap: var(--space);
  }
  div {
    justify-content: space-between;
  }
  input {
    width: 36px;
    border: none;
    background: none;
    cursor: pointer;
  }
</style>
