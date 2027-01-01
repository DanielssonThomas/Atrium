<script lang="ts">
  import { LabTemplate } from '../../libs/lab';
  import type { Desktop } from '../../libs/native';

  let { desktop }: { desktop: Desktop } = $props();
</script>

<LabTemplate {desktop} />
