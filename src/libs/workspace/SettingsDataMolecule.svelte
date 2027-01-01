<script lang="ts">
  import { ButtonAtom } from '../ui/button';

  let { toggle }: { toggle: (page: 'Memory' | 'Statistics') => void } = $props();
</script>

<section>
  <div>
    <h3>Memory</h3>
    <p>Review saved information and clear local counts.</p>
  </div>
  <ButtonAtom onclick={() => toggle('Memory')}>Open Memory</ButtonAtom>
</section>
<section>
  <div>
    <h3>Statistics</h3>
    <p>Review usage, export results or clear local statistics.</p>
  </div>
  <ButtonAtom onclick={() => toggle('Statistics')}>Open Statistics</ButtonAtom>
</section>

<style>
  section {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space);
    flex-wrap: wrap;
  }
  section + section {
    border-top: 1px solid var(--line);
    padding-top: 20px;
    margin-top: 20px;
  }
  h3 {
    margin: 0;
  }
  p {
    margin: 6px 0 0;
  }
</style>
